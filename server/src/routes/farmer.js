import express from 'express';
import { analyzeCropQuery, matchGovernmentSchemes } from '../ai.js';
import { db } from '../db.js';
import { authenticate, requireRoles } from '../security.js';

const router = express.Router();
router.use(authenticate, requireRoles('farmer'));

router.get('/dashboard', (req, res) => {
  const profile = db.prepare(`
    SELECT fp.*, u.name, u.email, u.phone,
           h.name as hub_name, h.lat as hub_lat, h.lng as hub_lng, h.avg_pack_sec,
           s.name as supervisor_name, s.phone as supervisor_phone, s.email as supervisor_email
    FROM farmer_profiles fp
    JOIN users u ON u.id = fp.user_id
    LEFT JOIN agri_hubs h ON h.id = fp.nearest_hub_id
    LEFT JOIN users s ON s.id = fp.assigned_supervisor_id
    WHERE fp.user_id = ?
  `).get(req.user.sub);

  const products = db.prepare(`
    SELECT p.*, h.name as hub_name
    FROM products p
    LEFT JOIN agri_hubs h ON h.id = p.hub_id
    WHERE p.stock_qty > 0
    ORDER BY p.id ASC
  `).all();

  const orders = db.prepare(`
    SELECT o.*, r.name as rider_name, r.phone as rider_phone,
           rp.vehicle_number as rider_vehicle, rp.current_lat as rider_lat, rp.current_lng as rider_lng,
           h.name as hub_name, h.lat as hub_lat, h.lng as hub_lng
    FROM supply_orders o
    LEFT JOIN users r ON r.id = o.rider_id
    LEFT JOIN rider_profiles rp ON rp.user_id = o.rider_id
    LEFT JOIN agri_hubs h ON h.id = o.hub_id
    WHERE o.farmer_id = ?
    ORDER BY o.id DESC
  `).all(req.user.sub);

  const allSchemes = db.prepare('SELECT * FROM govt_schemes WHERE is_active = 1 ORDER BY id ASC').all();
  const matchedSchemes = matchGovernmentSchemes(profile, allSchemes);

  const applications = db.prepare(`
    SELECT sa.*, gs.code as scheme_code, gs.name as scheme_name, gs.benefit_summary,
           s.name as supervisor_name, s.phone as supervisor_phone
    FROM scheme_applications sa
    JOIN govt_schemes gs ON gs.id = sa.scheme_id
    LEFT JOIN users s ON s.id = sa.supervisor_id
    WHERE sa.farmer_id = ?
    ORDER BY sa.id DESC
  `).all(req.user.sub).map((a) => ({
    ...a,
    docsChecklist: JSON.parse(a.docs_checklist_json || '[]'),
  }));

  const messages = profile?.assigned_supervisor_id
    ? db.prepare(`
        SELECT * FROM support_messages
        WHERE farmer_id = ? AND supervisor_id = ?
        ORDER BY id ASC
      `).all(req.user.sub, profile.assigned_supervisor_id)
    : [];

  res.json({ profile, products, orders, matchedSchemes, applications, messages });
});

router.patch('/profile', (req, res) => {
  const { land_acres, primary_crop, irrigation_type, annual_income, village, state } = req.body || {};
  const cur = db.prepare('SELECT * FROM farmer_profiles WHERE user_id = ?').get(req.user.sub);
  if (!cur) return res.status(404).json({ error: 'Profile not found' });

  db.prepare(`
    UPDATE farmer_profiles
    SET land_acres = ?, primary_crop = ?, irrigation_type = ?, annual_income = ?, village = ?, state = ?
    WHERE user_id = ?
  `).run(
    Number(land_acres ?? cur.land_acres),
    (primary_crop ?? cur.primary_crop).trim(),
    (irrigation_type ?? cur.irrigation_type).trim(),
    Number(annual_income ?? cur.annual_income),
    (village ?? cur.village).trim(),
    (state ?? cur.state).trim(),
    req.user.sub
  );
  res.json({ updated: true });
});

router.post('/ai/advisor', (req, res) => {
  const { query } = req.body || {};
  if (!query || !query.trim()) {
    return res.status(400).json({ error: 'Describe your crop symptom, soil issue, or input need.' });
  }
  const profile = db.prepare('SELECT * FROM farmer_profiles WHERE user_id = ?').get(req.user.sub);
  const products = db.prepare('SELECT * FROM products WHERE stock_qty > 0').all();
  const analysis = analyzeCropQuery(query, profile, products);

  db.prepare(`
    INSERT INTO ai_queries_log (farmer_id, query_text, diagnosis_title, confidence)
    VALUES (?, ?, ?, ?)
  `).run(req.user.sub, query.trim(), analysis.diagnosisTitle, analysis.confidence);

  res.json({ analysis });
});

router.post('/orders', (req, res) => {
  const { items, deliveryAddress, aiRecommended } = req.body || {};
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Add at least one agricultural supply item to your 10-minute cart.' });
  }

  const profile = db.prepare('SELECT * FROM farmer_profiles WHERE user_id = ?').get(req.user.sub);
  const enrichedItems = [];
  let subtotal = 0;

  for (const it of items) {
    const prod = db.prepare('SELECT * FROM products WHERE id = ?').get(Number(it.productId));
    const qty = Math.max(1, Number(it.qty) || 1);
    if (!prod || prod.stock_qty < qty) {
      return res.status(400).json({ error: `Insufficient micro-hub stock for ${prod?.name || 'item'}.` });
    }
    subtotal += prod.price * qty;
    enrichedItems.push({ id: prod.id, sku: prod.sku, name: prod.name, qty, price: prod.price });
  }

  // Deduct micro-hub inventory immediately
  for (const it of enrichedItems) {
    db.prepare('UPDATE products SET stock_qty = stock_qty - ? WHERE id = ?').run(it.qty, it.id);
  }

  const deliveryFee = subtotal >= 1000 ? 0 : 29;
  const totalAmount = Math.round(subtotal + deliveryFee);
  const orderCode = `AD-${Math.floor(1000 + Math.random() * 9000)}`;
  const otp = String(Math.floor(1000 + Math.random() * 9000));
  const slaDeadlineTs = Date.now() + 10 * 60 * 1000;
  const summary = enrichedItems.map((i) => `${i.qty}× ${i.name.split(' ').slice(0, 3).join(' ')}`).join(', ');

  const info = db.prepare(`
    INSERT INTO supply_orders (
      order_code, farmer_id, hub_id, items_json, items_summary,
      subtotal, delivery_fee, total_amount, farm_lat, farm_lng, delivery_address,
      status, delivery_otp, sla_target_min, sla_deadline_ts, ai_recommended
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'placed', ?, 10, ?, ?)
  `).run(
    orderCode, req.user.sub, profile?.nearest_hub_id || 1,
    JSON.stringify(enrichedItems), summary,
    subtotal, deliveryFee, totalAmount,
    profile?.farm_lat || 18.35, profile?.farm_lng || 79.15,
    (deliveryAddress || `${profile?.village || 'Farm'}, ${profile?.district || ''}`).trim(),
    otp, slaDeadlineTs, aiRecommended ? 1 : 0
  );

  const order = db.prepare('SELECT * FROM supply_orders WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ order });
});

router.post('/schemes/apply', (req, res) => {
  const { schemeId } = req.body || {};
  const scheme = db.prepare('SELECT * FROM govt_schemes WHERE id = ? AND is_active = 1').get(Number(schemeId));
  if (!scheme) return res.status(404).json({ error: 'Scheme not found.' });

  const existing = db.prepare(`
    SELECT id FROM scheme_applications
    WHERE farmer_id = ? AND scheme_id = ? AND status NOT IN ('rejected')
  `).get(req.user.sub, scheme.id);
  if (existing) return res.status(409).json({ error: 'You already have an active guided application for this scheme.' });

  const profile = db.prepare('SELECT * FROM farmer_profiles WHERE user_id = ?').get(req.user.sub);
  const [matched] = matchGovernmentSchemes(profile, [scheme]);
  const docs = JSON.parse(scheme.required_docs_json || '[]').map((docName) => ({
    name: docName,
    uploaded: docName.toLowerCase().includes('aadhaar'),
    verified: false,
  }));

  const appCode = `SCH-${Math.floor(2000 + Math.random() * 7999)}`;
  const info = db.prepare(`
    INSERT INTO scheme_applications (
      app_code, farmer_id, supervisor_id, scheme_id, status, ai_match_score, docs_checklist_json, supervisor_notes, estimated_subsidy_inr
    ) VALUES (?, ?, ?, ?, 'docs_pending', ?, ?, ?, ?)
  `).run(
    appCode, req.user.sub, profile?.assigned_supervisor_id || null, scheme.id,
    matched.matchScore, JSON.stringify(docs),
    `AI matched ${matched.matchScore}% — assigned to your Personal Supervisor for guided filing.`,
    scheme.max_benefit_inr
  );

  if (profile?.assigned_supervisor_id) {
    db.prepare(`
      INSERT INTO support_messages (farmer_id, supervisor_id, sender_id, sender_name, sender_role, message)
      VALUES (?, ?, ?, ?, 'farmer', ?)
    `).run(
      req.user.sub, profile.assigned_supervisor_id, req.user.sub, req.user.name,
      `Started guided application ${appCode} for ${scheme.name} (AI Match: ${matched.matchScore}%). Please help verify my documents!`
    );
  }

  const application = db.prepare('SELECT * FROM scheme_applications WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ application });
});

router.patch('/schemes/applications/:id/doc', (req, res) => {
  const { docName, uploaded } = req.body || {};
  const app = db.prepare('SELECT * FROM scheme_applications WHERE id = ? AND farmer_id = ?').get(Number(req.params.id), req.user.sub);
  if (!app) return res.status(404).json({ error: 'Application not found.' });

  const docs = JSON.parse(app.docs_checklist_json || '[]').map((d) =>
    d.name === docName ? { ...d, uploaded: Boolean(uploaded) } : d
  );
  const allUploaded = docs.every((d) => d.uploaded);
  const nextStatus = allUploaded && app.status === 'docs_pending' ? 'in_review' : app.status;

  db.prepare(`
    UPDATE scheme_applications
    SET docs_checklist_json = ?, status = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(JSON.stringify(docs), nextStatus, app.id);

  res.json({ updated: true, status: nextStatus });
});

router.post('/messages', (req, res) => {
  const { message } = req.body || {};
  if (!message || !message.trim()) return res.status(400).json({ error: 'Message cannot be empty.' });
  const profile = db.prepare('SELECT assigned_supervisor_id FROM farmer_profiles WHERE user_id = ?').get(req.user.sub);
  if (!profile?.assigned_supervisor_id) {
    return res.status(400).json({ error: 'No Personal Supervisor assigned yet.' });
  }
  db.prepare(`
    INSERT INTO support_messages (farmer_id, supervisor_id, sender_id, sender_name, sender_role, message)
    VALUES (?, ?, ?, ?, 'farmer', ?)
  `).run(req.user.sub, profile.assigned_supervisor_id, req.user.sub, req.user.name, message.trim());

  res.status(201).json({ sent: true });
});

export default router;
