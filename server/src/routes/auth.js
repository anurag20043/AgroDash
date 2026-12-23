import express from 'express';
import { db, logAudit } from '../db.js';
import { authenticate, hashPassword, signToken, verifyPassword } from '../security.js';

const router = express.Router();

const PORTAL_ROLES = {
  farmer: ['farmer'],
  supervisor: ['supervisor'],
  rider: ['rider'],
  org: ['org_admin', 'org_ops'],
};

function enrichUser(userId) {
  const user = db.prepare('SELECT id, name, email, phone, role, status, created_at FROM users WHERE id = ?').get(userId);
  if (!user) return null;
  const out = { ...user };
  if (user.role === 'farmer') {
    out.farmerProfile = db.prepare(`
      SELECT fp.*, h.name as hub_name, s.name as supervisor_name, s.phone as supervisor_phone, s.email as supervisor_email
      FROM farmer_profiles fp
      LEFT JOIN agri_hubs h ON h.id = fp.nearest_hub_id
      LEFT JOIN users s ON s.id = fp.assigned_supervisor_id
      WHERE fp.user_id = ?
    `).get(user.id);
  } else if (user.role === 'rider') {
    out.riderProfile = db.prepare(`
      SELECT rp.*, h.name as hub_name
      FROM rider_profiles rp
      LEFT JOIN agri_hubs h ON h.id = rp.hub_id
      WHERE rp.user_id = ?
    `).get(user.id);
  }
  return out;
}

router.post('/login', (req, res) => {
  const { email, password, portal } = req.body || {};
  if (!email || !password || !portal) {
    return res.status(400).json({ error: 'Email, password, and portal identifier are required.' });
  }
  const allowed = PORTAL_ROLES[portal];
  if (!allowed) return res.status(400).json({ error: 'Invalid portal specified.' });

  const user = db.prepare('SELECT * FROM users WHERE LOWER(email) = LOWER(?)').get(email.trim());
  if (!user || !verifyPassword(password, user.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }
  if (!allowed.includes(user.role)) {
    const labels = {
      farmer: 'Farmer Portal',
      supervisor: 'Personal Agri-Supervisor Portal',
      rider: '10-Min Delivery Rider Portal',
      org: 'AgroDash Organisation Command Portal',
    };
    return res.status(403).json({
      error: `Role mismatch: Your account (${user.role}) cannot access the ${labels[portal]}. Please sign in through your dedicated role portal.`,
    });
  }
  if (user.status === 'suspended') {
    return res.status(403).json({ error: 'Account suspended by AgroDash Organisation administration.' });
  }
  if (user.status === 'pending_approval') {
    return res.status(403).json({ error: 'Your account awaits approval in the AgroDash Organisation Portal.' });
  }

  const token = signToken({ sub: user.id, role: user.role, email: user.email, name: user.name });
  logAudit({ sub: user.id, name: user.name, role: user.role }, 'USER_LOGIN', portal, `Signed into ${portal} portal`);
  res.json({ token, user: enrichUser(user.id) });
});

router.post('/register', (req, res) => {
  const { name, email, phone, password, role, village, district, state, landAcres, primaryCrop, irrigationType, annualIncome, vehicleNumber } = req.body || {};
  if (!name || !email || !phone || !password || !role) {
    return res.status(400).json({ error: 'Name, email, phone, password, and role are required.' });
  }
  if (!['farmer', 'supervisor', 'rider'].includes(role)) {
    return res.status(403).json({ error: 'Organisation staff accounts cannot be self-registered.' });
  }
  if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters.' });

  const exists = db.prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?)').get(email.trim());
  if (exists) return res.status(409).json({ error: 'An account with this email already exists.' });

  const status = role === 'farmer' ? 'active' : 'pending_approval';
  const info = db.prepare(`
    INSERT INTO users (name, email, phone, password_hash, role, status)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(name.trim(), email.trim().toLowerCase(), phone.trim(), hashPassword(password), role, status);

  const userId = Number(info.lastInsertRowid);

  if (role === 'farmer') {
    const hub = db.prepare('SELECT id, lat, lng FROM agri_hubs LIMIT 1').get();
    const sup = db.prepare("SELECT id FROM users WHERE role = 'supervisor' AND status = 'active' ORDER BY id ASC LIMIT 1").get();
    db.prepare(`
      INSERT INTO farmer_profiles (user_id, village, district, state, land_acres, primary_crop, irrigation_type, annual_income, farm_lat, farm_lng, nearest_hub_id, assigned_supervisor_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      userId,
      (village || 'Greenfield Village').trim(),
      (district || 'Warangal').trim(),
      (state || 'Telangana').trim(),
      Number(landAcres) || 3.0,
      (primaryCrop || 'Cotton & Paddy').trim(),
      (irrigationType || 'Rainfed').trim(),
      Number(annualIncome) || 180000,
      (hub?.lat || 18.0) + 0.25,
      (hub?.lng || 79.5) - 0.25,
      hub?.id || null,
      sup?.id || null
    );
  } else if (role === 'rider') {
    const hub = db.prepare('SELECT id, lat, lng FROM agri_hubs LIMIT 1').get();
    db.prepare(`
      INSERT INTO rider_profiles (user_id, vehicle_number, hub_id, is_online, current_lat, current_lng, verified)
      VALUES (?, ?, ?, 0, ?, ?, 0)
    `).run(userId, (vehicleNumber || `AD-EV-${Math.floor(1000 + Math.random() * 9000)}`).trim(), hub?.id || null, hub?.lat || 18.0, hub?.lng || 79.5);
  }

  logAudit({ sub: userId, name: name.trim(), role }, 'USER_REGISTERED', role, `Status: ${status}`);

  if (status === 'pending_approval') {
    return res.status(201).json({
      pendingApproval: true,
      message: 'Registration received! Your account awaits verification in the AgroDash Organisation Portal.',
    });
  }

  const token = signToken({ sub: userId, role, email: email.trim().toLowerCase(), name: name.trim() });
  res.status(201).json({ token, user: enrichUser(userId) });
});

router.get('/me', authenticate, (req, res) => {
  const user = enrichUser(req.user.sub);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json({ user });
});

export default router;
