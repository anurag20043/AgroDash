import express from 'express';
import { db } from '../db.js';
import { authenticate, requireRoles } from '../security.js';

const router = express.Router();
router.use(authenticate, requireRoles('rider'));

router.get('/dashboard', (req, res) => {
  const profile = db.prepare(`
    SELECT rp.*, u.name, u.email, u.phone, h.name as hub_name, h.lat as hub_lat, h.lng as hub_lng
    FROM rider_profiles rp
    JOIN users u ON u.id = rp.user_id
    LEFT JOIN agri_hubs h ON h.id = rp.hub_id
    WHERE rp.user_id = ?
  `).get(req.user.sub);

  const myOrders = db.prepare(`
    SELECT o.*, f.name as farmer_name, f.phone as farmer_phone, h.name as hub_name
    FROM supply_orders o
    JOIN users f ON f.id = o.farmer_id
    LEFT JOIN agri_hubs h ON h.id = o.hub_id
    WHERE o.rider_id = ?
    ORDER BY CASE WHEN o.status IN ('packing','out_for_delivery','arrived') THEN 0 ELSE 1 END, o.id DESC
  `).all(req.user.sub);

  const openQueue = db.prepare(`
    SELECT o.*, f.name as farmer_name, f.phone as farmer_phone, h.name as hub_name
    FROM supply_orders o
    JOIN users f ON f.id = o.farmer_id
    LEFT JOIN agri_hubs h ON h.id = o.hub_id
    WHERE o.status = 'placed' AND o.rider_id IS NULL
    ORDER BY o.sla_deadline_ts ASC
  `).all();

  res.json({ profile, myOrders, openQueue });
});

router.patch('/status', (req, res) => {
  const { isOnline } = req.body || {};
  db.prepare('UPDATE rider_profiles SET is_online = ? WHERE user_id = ?').run(isOnline ? 1 : 0, req.user.sub);
  res.json({ isOnline: Boolean(isOnline) });
});

router.post('/orders/:id/claim', (req, res) => {
  const rp = db.prepare('SELECT * FROM rider_profiles WHERE user_id = ?').get(req.user.sub);
  if (!rp?.is_online) return res.status(400).json({ error: 'Go Online first to accept 10-minute delivery orders.' });

  const ord = db.prepare('SELECT * FROM supply_orders WHERE id = ?').get(Number(req.params.id));
  if (!ord || ord.status !== 'placed' || ord.rider_id !== null) {
    return res.status(409).json({ error: 'Order already claimed by another rider.' });
  }

  db.prepare(`UPDATE supply_orders SET rider_id = ?, status = 'packing', updated_at = datetime('now') WHERE id = ?`)
    .run(req.user.sub, ord.id);
  res.json({ claimed: true });
});

router.post('/orders/:id/advance', (req, res) => {
  const { status, otp } = req.body || {};
  const validNext = {
    packing: 'out_for_delivery',
    out_for_delivery: 'arrived',
    arrived: 'delivered',
  };
  const ord = db.prepare('SELECT * FROM supply_orders WHERE id = ? AND rider_id = ?').get(Number(req.params.id), req.user.sub);
  if (!ord) return res.status(404).json({ error: 'Assigned order not found.' });
  if (validNext[ord.status] !== status) {
    return res.status(400).json({ error: `Cannot transition from ${ord.status} to ${status}.` });
  }

  const rp = db.prepare('SELECT * FROM rider_profiles WHERE user_id = ?').get(req.user.sub);

  if (status === 'out_for_delivery') {
    const midLat = (rp.current_lat + ord.farm_lat) / 2;
    const midLng = (rp.current_lng + ord.farm_lng) / 2;
    db.prepare('UPDATE rider_profiles SET current_lat = ?, current_lng = ? WHERE user_id = ?').run(midLat, midLng, req.user.sub);
  } else if (status === 'arrived') {
    db.prepare('UPDATE rider_profiles SET current_lat = ?, current_lng = ? WHERE user_id = ?').run(ord.farm_lat, ord.farm_lng, req.user.sub);
  } else if (status === 'delivered') {
    if (!otp || String(otp).trim() !== String(ord.delivery_otp)) {
      return res.status(400).json({ error: 'Invalid 4-digit Farmer Delivery OTP.' });
    }
    const elapsedSec = Math.max(60, Math.round((Date.now() - (ord.sla_deadline_ts - 10 * 60 * 1000)) / 1000));
    const metSla = Date.now() <= ord.sla_deadline_ts ? 1 : 0;
    const payout = metSla ? 65 : 45; // ₹20 10-minute on-time SLA bonus!

    db.prepare(`
      UPDATE supply_orders
      SET status = 'delivered', delivered_in_sec = ?, met_10min_sla = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(elapsedSec, metSla, ord.id);

    db.prepare(`
      UPDATE rider_profiles
      SET total_deliveries = total_deliveries + 1,
          on_time_deliveries = on_time_deliveries + ?,
          earnings_total = earnings_total + ?
      WHERE user_id = ?
    `).run(metSla, payout, req.user.sub);

    return res.json({ delivered: true, metSla: Boolean(metSla), payout });
  }

  db.prepare(`UPDATE supply_orders SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(status, ord.id);
  res.json({ updated: true, status });
});

export default router;
