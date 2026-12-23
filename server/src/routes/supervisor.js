import express from 'express';
import { matchGovernmentSchemes } from '../ai.js';
import { db } from '../db.js';
import { authenticate, requireRoles } from '../security.js';

const router = express.Router();
router.use(authenticate, requireRoles('supervisor'));

router.get('/dashboard', (req, res) => {
  const farmers = db.prepare(`
    SELECT u.id, u.name, u.email, u.phone, fp.*
    FROM farmer_profiles fp
    JOIN users u ON u.id = fp.user_id
    WHERE fp.assigned_supervisor_id = ?
    ORDER BY u.id ASC
  `).all(req.user.sub);

  const schemes = db.prepare('SELECT * FROM govt_schemes WHERE is_active = 1').all();
  const farmersWithMatches = farmers.map((f) => ({
    ...f,
    topSchemes: matchGovernmentSchemes(f, schemes).slice(0, 3),
  }));

  const applications = db.prepare(`
    SELECT sa.*, u.name as farmer_name, u.phone as farmer_phone,
           fp.village, fp.district, fp.state, fp.land_acres, fp.primary_crop,
           gs.code as scheme_code, gs.name as scheme_name, gs.benefit_summary
    FROM scheme_applications sa
    JOIN users u ON u.id = sa.farmer_id
    JOIN farmer_profiles fp ON fp.user_id = sa.farmer_id
    JOIN govt_schemes gs ON gs.id = sa.scheme_id
    WHERE sa.supervisor_id = ?
    ORDER BY sa.id DESC
  `).all(req.user.sub).map((a) => ({
    ...a,
    docsChecklist: JSON.parse(a.docs_checklist_json || '[]'),
  }));

  const messages = db.prepare(`
    SELECT * FROM support_messages
    WHERE supervisor_id = ?
    ORDER BY id ASC
  `).all(req.user.sub);

  res.json({ farmers: farmersWithMatches, applications, messages });
});

router.patch('/applications/:id', (req, res) => {
  const { status, supervisorNotes, docsChecklist } = req.body || {};
  const app = db.prepare('SELECT * FROM scheme_applications WHERE id = ? AND supervisor_id = ?').get(Number(req.params.id), req.user.sub);
  if (!app) return res.status(404).json({ error: 'Assigned scheme application not found.' });

  const allowed = ['docs_pending', 'in_review', 'docs_verified', 'submitted_portal', 'approved', 'rejected'];
  const nextStatus = status && allowed.includes(status) ? status : app.status;
  const nextDocs = Array.isArray(docsChecklist) ? JSON.stringify(docsChecklist) : app.docs_checklist_json;
  const nextNotes = supervisorNotes !== undefined ? String(supervisorNotes).trim() : app.supervisor_notes;

  db.prepare(`
    UPDATE scheme_applications
    SET status = ?, docs_checklist_json = ?, supervisor_notes = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(nextStatus, nextDocs, nextNotes, app.id);

  if (status && status !== app.status) {
    db.prepare(`
      INSERT INTO support_messages (farmer_id, supervisor_id, sender_id, sender_name, sender_role, message)
      VALUES (?, ?, ?, ?, 'supervisor', ?)
    `).run(
      app.farmer_id, req.user.sub, req.user.sub, req.user.name,
      `Application ${app.app_code} updated to ${nextStatus.replace('_', ' ').toUpperCase()}${nextNotes ? ` — ${nextNotes}` : ''}`
    );
  }

  res.json({ updated: true, status: nextStatus });
});

router.post('/messages', (req, res) => {
  const { farmerId, message } = req.body || {};
  if (!farmerId || !message || !message.trim()) {
    return res.status(400).json({ error: 'Farmer ID and message text are required.' });
  }
  const fp = db.prepare('SELECT id FROM farmer_profiles WHERE user_id = ? AND assigned_supervisor_id = ?').get(Number(farmerId), req.user.sub);
  if (!fp) return res.status(403).json({ error: 'Farmer is not assigned to you.' });

  db.prepare(`
    INSERT INTO support_messages (farmer_id, supervisor_id, sender_id, sender_name, sender_role, message)
    VALUES (?, ?, ?, ?, 'supervisor', ?)
  `).run(Number(farmerId), req.user.sub, req.user.sub, req.user.name, message.trim());

  res.status(201).json({ sent: true });
});

export default router;
