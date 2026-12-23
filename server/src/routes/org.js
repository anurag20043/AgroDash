import express from 'express';
import { db, logAudit, resetToDemoSeed } from '../db.js';
import { authenticate, hashPassword, requireRoles } from '../security.js';

const router = express.Router();
router.use(authenticate, requireRoles('org_admin', 'org_ops'));

const LB_URL = process.env.AGRODASH_LB_URL || 'http://127.0.0.1:5000';
const LB_ADMIN_KEY = process.env.AGRODASH_LB_ADMIN_KEY || 'agrodash-cloud-gw-key-2026';

router.get('/overview', (req, res) => {
  const orderStats = db.prepare(`
    SELECT
      COUNT(*) as total_orders,
      SUM(CASE WHEN status = 'delivered' THEN total_amount ELSE 0 END) as delivered_revenue,
      SUM(CASE WHEN status IN ('placed','packing','out_for_delivery','arrived') THEN 1 ELSE 0 END) as active_orders,
      SUM(CASE WHEN status = 'delivered' THEN 1 ELSE 0 END) as delivered_count,
      SUM(CASE WHEN status = 'delivered' AND met_10min_sla = 1 THEN 1 ELSE 0 END) as sla_met_count
    FROM supply_orders
  `).get();

  const schemeStats = db.prepare(`
    SELECT
      COUNT(*) as total_apps,
      SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) as approved_apps,
      SUM(CASE WHEN status IN ('docs_pending','in_review','docs_verified','submitted_portal') THEN 1 ELSE 0 END) as active_apps,
      SUM(CASE WHEN status != 'rejected' THEN estimated_subsidy_inr ELSE 0 END) as total_subsidy_pipeline
    FROM scheme_applications
  `).get();

  const aiCount = db.prepare('SELECT COUNT(*) as cnt FROM ai_queries_log').get().cnt;
  const hubs = db.prepare('SELECT * FROM agri_hubs ORDER BY id ASC').all();
  const riders = db.prepare(`
    SELECT u.id, u.name, u.phone, u.status, rp.*, h.name as hub_name
    FROM rider_profiles rp
    JOIN users u ON u.id = rp.user_id
    LEFT JOIN agri_hubs h ON h.id = rp.hub_id
    ORDER BY rp.is_online DESC, u.id ASC
  `).all();

  const activeOrders = db.prepare(`
    SELECT o.*, f.name as farmer_name, f.phone as farmer_phone, r.name as rider_name, h.name as hub_name
    FROM supply_orders o
    JOIN users f ON f.id = o.farmer_id
    LEFT JOIN users r ON r.id = o.rider_id
    LEFT JOIN agri_hubs h ON h.id = o.hub_id
    WHERE o.status IN ('placed','packing','out_for_delivery','arrived')
    ORDER BY o.sla_deadline_ts ASC
  `).all();

  const lowStockProducts = db.prepare('SELECT * FROM products WHERE stock_qty < 25 ORDER BY stock_qty ASC').all();

  const slaRate = orderStats.delivered_count > 0
    ? Math.round((orderStats.sla_met_count / orderStats.delivered_count) * 100)
    : 100;

  res.json({
    kpis: {
      ...orderStats,
      sla_rate_pct: slaRate,
      ...schemeStats,
      ai_queries_total: aiCount,
      online_riders: riders.filter((r) => r.is_online).length,
      total_riders: riders.length,
      open_hubs: hubs.filter((h) => h.is_open).length,
      total_hubs: hubs.length,
    },
    hubs,
    riders,
    activeOrders,
    lowStockProducts,
  });
});

router.get('/orders', (req, res) => {
  const { status } = req.query;
  let sql = `
    SELECT o.*, f.name as farmer_name, f.phone as farmer_phone, r.name as rider_name, h.name as hub_name
    FROM supply_orders o
    JOIN users f ON f.id = o.farmer_id
    LEFT JOIN users r ON r.id = o.rider_id
    LEFT JOIN agri_hubs h ON h.id = o.hub_id
  `;
  const params = [];
  if (status && status !== 'all') {
    sql += ' WHERE o.status = ?';
    params.push(status);
  }
  sql += ' ORDER BY o.id DESC';
  res.json({ orders: db.prepare(sql).all(...params) });
});

router.post('/orders/:id/assign', (req, res) => {
  const { riderId } = req.body || {};
  const ord = db.prepare('SELECT * FROM supply_orders WHERE id = ?').get(Number(req.params.id));
  if (!ord) return res.status(404).json({ error: 'Order not found.' });

  const rider = db.prepare("SELECT id, name FROM users WHERE id = ? AND role = 'rider' AND status = 'active'").get(Number(riderId));
  if (!rider) return res.status(400).json({ error: 'Select an active delivery rider.' });

  const nextStatus = ord.status === 'placed' ? 'packing' : ord.status;
  db.prepare(`UPDATE supply_orders SET rider_id = ?, status = ?, updated_at = datetime('now') WHERE id = ?`)
    .run(rider.id, nextStatus, ord.id);
  logAudit(req.user, 'RIDER_DISPATCHED', ord.order_code, `Assigned 10-min rider ${rider.name}`);
  res.json({ assigned: true });
});

router.get('/schemes', (req, res) => {
  const schemes = db.prepare('SELECT * FROM govt_schemes ORDER BY id ASC').all();
  const applications = db.prepare(`
    SELECT sa.*, f.name as farmer_name, f.phone as farmer_phone,
           s.name as supervisor_name, gs.code as scheme_code, gs.name as scheme_name
    FROM scheme_applications sa
    JOIN users f ON f.id = sa.farmer_id
    LEFT JOIN users s ON s.id = sa.supervisor_id
    JOIN govt_schemes gs ON gs.id = sa.scheme_id
    ORDER BY sa.id DESC
  `).all();
  const supervisors = db.prepare("SELECT id, name, email, phone FROM users WHERE role = 'supervisor' AND status = 'active'").all();
  res.json({ schemes, applications, supervisors });
});

router.post('/schemes', requireRoles('org_admin'), (req, res) => {
  const { code, name, ministry, benefit_summary, max_benefit_inr, min_acres, max_acres, max_annual_income, requiredDocs, description } = req.body || {};
  if (!code || !name || !ministry || !benefit_summary) {
    return res.status(400).json({ error: 'Code, name, ministry, and benefit summary are required.' });
  }
  const docsArray = Array.isArray(requiredDocs)
    ? requiredDocs
    : String(requiredDocs || 'Aadhaar Card, Land Record').split(',').map((s) => s.trim()).filter(Boolean);

  const info = db.prepare(`
    INSERT INTO govt_schemes (code, name, ministry, benefit_summary, max_benefit_inr, min_acres, max_acres, max_annual_income, required_docs_json, description)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    code.trim().toUpperCase(), name.trim(), ministry.trim(), benefit_summary.trim(),
    Number(max_benefit_inr) || 25000, Number(min_acres) || 0, Number(max_acres) || 50,
    Number(max_annual_income) || 800000, JSON.stringify(docsArray), (description || benefit_summary).trim()
  );
  logAudit(req.user, 'SCHEME_CREATED', code.trim().toUpperCase(), `Published ${name.trim()} to AI eligibility engine`);
  res.status(201).json({ id: info.lastInsertRowid });
});

router.patch('/schemes/applications/:id/supervisor', (req, res) => {
  const { supervisorId } = req.body || {};
  const app = db.prepare('SELECT * FROM scheme_applications WHERE id = ?').get(Number(req.params.id));
  if (!app) return res.status(404).json({ error: 'Application not found.' });
  const sup = db.prepare("SELECT id, name FROM users WHERE id = ? AND role = 'supervisor'").get(Number(supervisorId));
  if (!sup) return res.status(400).json({ error: 'Valid supervisor required.' });

  db.prepare(`UPDATE scheme_applications SET supervisor_id = ?, updated_at = datetime('now') WHERE id = ?`).run(sup.id, app.id);
  db.prepare(`UPDATE farmer_profiles SET assigned_supervisor_id = ? WHERE user_id = ?`).run(sup.id, app.farmer_id);
  logAudit(req.user, 'SUPERVISOR_REASSIGNED', app.app_code, `Assigned Personal Supervisor ${sup.name}`);
  res.json({ updated: true });
});

router.get('/inventory', (req, res) => {
  const products = db.prepare(`
    SELECT p.*, h.name as hub_name
    FROM products p LEFT JOIN agri_hubs h ON h.id = p.hub_id
    ORDER BY p.id ASC
  `).all();
  const hubs = db.prepare('SELECT * FROM agri_hubs ORDER BY id ASC').all();
  res.json({ products, hubs });
});

router.patch('/inventory/:id', (req, res) => {
  const { stock_qty, price } = req.body || {};
  const p = db.prepare('SELECT * FROM products WHERE id = ?').get(Number(req.params.id));
  if (!p) return res.status(404).json({ error: 'Product not found.' });
  db.prepare('UPDATE products SET stock_qty = ?, price = ? WHERE id = ?').run(
    stock_qty !== undefined ? Math.max(0, Number(stock_qty)) : p.stock_qty,
    price !== undefined ? Math.max(10, Number(price)) : p.price,
    p.id
  );
  logAudit(req.user, 'INVENTORY_UPDATED', p.sku, `Stock: ${stock_qty ?? p.stock_qty}, Price: ₹${price ?? p.price}`);
  res.json({ updated: true });
});

router.post('/inventory', requireRoles('org_admin'), (req, res) => {
  const { sku, name, category, unit_label, price, stock_qty, description, hub_id } = req.body || {};
  if (!sku || !name || !category || !price) {
    return res.status(400).json({ error: 'SKU, name, category, and price are required.' });
  }
  const info = db.prepare(`
    INSERT INTO products (sku, name, category, unit_label, price, stock_qty, description, hub_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    sku.trim().toUpperCase(), name.trim(), category, (unit_label || '1 Pack').trim(),
    Number(price), Number(stock_qty) || 40, (description || name).trim(), Number(hub_id) || 1
  );
  logAudit(req.user, 'PRODUCT_ADDED', sku.trim().toUpperCase(), `Added ${name.trim()} to 10-min micro-hub catalog`);
  res.status(201).json({ id: info.lastInsertRowid });
});

router.get('/users', (req, res) => {
  const users = db.prepare('SELECT id, name, email, phone, role, status, created_at FROM users ORDER BY id DESC').all();
  res.json({ users });
});

router.post('/users/staff', requireRoles('org_admin'), (req, res) => {
  const { name, email, phone, password, role } = req.body || {};
  if (!name || !email || !phone || !password || !['org_admin', 'org_ops'].includes(role)) {
    return res.status(400).json({ error: 'Valid name, email, phone, password, and org role required.' });
  }
  const exists = db.prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?)').get(email.trim());
  if (exists) return res.status(409).json({ error: 'Email already exists.' });
  db.prepare(`
    INSERT INTO users (name, email, phone, password_hash, role, status)
    VALUES (?, ?, ?, ?, ?, 'active')
  `).run(name.trim(), email.trim().toLowerCase(), phone.trim(), hashPassword(password), role);
  logAudit(req.user, 'ORG_STAFF_CREATED', email.trim().toLowerCase(), `Created ${role} account`);
  res.status(201).json({ created: true });
});

router.patch('/users/:id/status', requireRoles('org_admin'), (req, res) => {
  const { status } = req.body || {};
  const id = Number(req.params.id);
  if (id === req.user.sub) return res.status(400).json({ error: 'Cannot change your own status.' });
  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!u) return res.status(404).json({ error: 'User not found.' });
  db.prepare('UPDATE users SET status = ? WHERE id = ?').run(status, id);
  if (u.role === 'rider') {
    db.prepare('UPDATE rider_profiles SET verified = ? WHERE user_id = ?').run(status === 'active' ? 1 : 0, id);
  }
  logAudit(req.user, 'USER_STATUS_CHANGED', u.email, `${u.status} -> ${status}`);
  res.json({ updated: true });
});

router.get('/data-telemetry', async (req, res) => {
  const tables = ['users', 'farmer_profiles', 'rider_profiles', 'agri_hubs', 'products', 'supply_orders', 'govt_schemes', 'scheme_applications', 'support_messages', 'ai_queries_log', 'audit_logs'];
  const tableCounts = {};
  for (const t of tables) {
    tableCounts[t] = db.prepare(`SELECT COUNT(*) as c FROM ${t}`).get().c;
  }
  const recentAiQueries = db.prepare(`
    SELECT q.*, u.name as farmer_name
    FROM ai_queries_log q LEFT JOIN users u ON u.id = q.farmer_id
    ORDER BY q.id DESC LIMIT 12
  `).all();

  let gateway = null;
  try {
    const resp = await fetch(`${LB_URL}/gw/stats`, { headers: { 'x-gw-admin-key': LB_ADMIN_KEY } });
    gateway = await resp.json();
  } catch { /* ignore */ }

  res.json({ tableCounts, recentAiQueries, gateway });
});

router.post('/gw-config', requireRoles('org_admin'), async (req, res) => {
  try {
    const resp = await fetch(`${LB_URL}/gw/config`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-gw-admin-key': LB_ADMIN_KEY },
      body: JSON.stringify(req.body || {}),
    });
    const data = await resp.json();
    logAudit(req.user, 'CLOUD_GW_UPDATED', 'CloudGateway', `Updated strategy=${data.strategy}`);
    res.json(data);
  } catch (err) {
    res.status(503).json({ error: 'Cloud Gateway unreachable', details: err.message });
  }
});

router.get('/audit-logs', (req, res) => {
  res.json({ logs: db.prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 100').all() });
});

router.post('/reset-demo', requireRoles('org_admin'), (req, res) => {
  resetToDemoSeed(req.user);
  res.json({ reset: true });
});

export default router;
