import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { hashPassword } from './security.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dataDir = path.resolve(__dirname, '..', 'data');
fs.mkdirSync(dataDir, { recursive: true });

export const DB_PATH = process.env.AGRODASH_DB_PATH || path.join(dataDir, 'agrodash.db');
export const db = new DatabaseSync(DB_PATH, { timeout: 10000 });

function execWithRetry(sql, maxRetries = 10) {
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      db.exec(sql);
      return;
    } catch (err) {
      if (String(err.message).includes('locked') && attempt < maxRetries - 1) {
        const until = Date.now() + 80 + attempt * 40;
        while (Date.now() < until) { /* sync backoff */ }
        continue;
      }
      throw err;
    }
  }
}

execWithRetry('PRAGMA busy_timeout = 10000;');
execWithRetry('PRAGMA journal_mode = WAL;');
execWithRetry('PRAGMA foreign_keys = ON;');

export function initDatabase() {
  execWithRetry(`
    CREATE TABLE IF NOT EXISTS system_state (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('farmer', 'supervisor', 'rider', 'org_admin', 'org_ops')),
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'pending_approval', 'suspended')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS agri_hubs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      district TEXT NOT NULL,
      state TEXT NOT NULL,
      address TEXT NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      is_open INTEGER NOT NULL DEFAULT 1,
      avg_pack_sec INTEGER NOT NULL DEFAULT 110
    );

    CREATE TABLE IF NOT EXISTS farmer_profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      village TEXT NOT NULL,
      district TEXT NOT NULL,
      state TEXT NOT NULL,
      land_acres REAL NOT NULL DEFAULT 3.0,
      primary_crop TEXT NOT NULL DEFAULT 'Cotton & Paddy',
      irrigation_type TEXT NOT NULL DEFAULT 'Rainfed',
      annual_income REAL NOT NULL DEFAULT 180000,
      category TEXT NOT NULL DEFAULT 'Small & Marginal',
      farm_lat REAL NOT NULL DEFAULT 18.0,
      farm_lng REAL NOT NULL DEFAULT 79.5,
      nearest_hub_id INTEGER REFERENCES agri_hubs(id) ON DELETE SET NULL,
      assigned_supervisor_id INTEGER REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS rider_profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      vehicle_number TEXT NOT NULL,
      vehicle_type TEXT NOT NULL DEFAULT 'EV Agri Cargo Trike',
      hub_id INTEGER REFERENCES agri_hubs(id) ON DELETE SET NULL,
      is_online INTEGER NOT NULL DEFAULT 1,
      current_lat REAL NOT NULL DEFAULT 18.0,
      current_lng REAL NOT NULL DEFAULT 79.5,
      total_deliveries INTEGER NOT NULL DEFAULT 0,
      on_time_deliveries INTEGER NOT NULL DEFAULT 0,
      earnings_total REAL NOT NULL DEFAULT 0,
      rating REAL NOT NULL DEFAULT 4.9,
      verified INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sku TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      category TEXT NOT NULL CHECK(category IN ('fertilizer', 'pesticide', 'seeds', 'irrigation', 'micronutrient')),
      unit_label TEXT NOT NULL,
      price REAL NOT NULL,
      stock_qty INTEGER NOT NULL DEFAULT 50,
      description TEXT NOT NULL,
      hub_id INTEGER REFERENCES agri_hubs(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS supply_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_code TEXT NOT NULL UNIQUE,
      farmer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      rider_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      hub_id INTEGER REFERENCES agri_hubs(id) ON DELETE SET NULL,
      items_json TEXT NOT NULL,
      items_summary TEXT NOT NULL,
      subtotal REAL NOT NULL,
      delivery_fee REAL NOT NULL DEFAULT 29,
      total_amount REAL NOT NULL,
      farm_lat REAL NOT NULL,
      farm_lng REAL NOT NULL,
      delivery_address TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'placed' CHECK(status IN ('placed', 'packing', 'out_for_delivery', 'arrived', 'delivered', 'cancelled')),
      delivery_otp TEXT NOT NULL,
      sla_target_min INTEGER NOT NULL DEFAULT 10,
      sla_deadline_ts INTEGER NOT NULL,
      delivered_in_sec INTEGER,
      met_10min_sla INTEGER,
      ai_recommended INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS govt_schemes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      ministry TEXT NOT NULL,
      benefit_summary TEXT NOT NULL,
      max_benefit_inr REAL NOT NULL,
      min_acres REAL NOT NULL DEFAULT 0,
      max_acres REAL NOT NULL DEFAULT 50,
      max_annual_income REAL NOT NULL DEFAULT 800000,
      required_docs_json TEXT NOT NULL,
      description TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS scheme_applications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      app_code TEXT NOT NULL UNIQUE,
      farmer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      supervisor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      scheme_id INTEGER NOT NULL REFERENCES govt_schemes(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'docs_pending' CHECK(status IN ('docs_pending', 'in_review', 'docs_verified', 'submitted_portal', 'approved', 'rejected')),
      ai_match_score INTEGER NOT NULL DEFAULT 92,
      docs_checklist_json TEXT NOT NULL,
      supervisor_notes TEXT NOT NULL DEFAULT '',
      estimated_subsidy_inr REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS support_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      farmer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      supervisor_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      sender_name TEXT NOT NULL,
      sender_role TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ai_queries_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      farmer_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      query_text TEXT NOT NULL,
      diagnosis_title TEXT NOT NULL,
      confidence INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_id INTEGER,
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      target TEXT NOT NULL,
      details TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  seedIfEmpty();
}

export function bumpLiveVersion(reason = 'change') {
  try {
    const val = `${Date.now()}:${reason}`;
    db.prepare(`
      INSERT INTO system_state (key, value, updated_at)
      VALUES ('live_version', ?, datetime('now'))
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
    `).run(val);
  } catch { /* ignore */ }
}

export function getLiveVersion() {
  try {
    const row = db.prepare(`SELECT value FROM system_state WHERE key = 'live_version'`).get();
    return row?.value || '0:init';
  } catch {
    return '0:init';
  }
}

export function tickLiveTelemetry() {
  try {
    const activeDeliveries = db.prepare(`
      SELECT o.id, o.rider_id, o.farm_lat, o.farm_lng, rp.current_lat, rp.current_lng
      FROM supply_orders o
      JOIN rider_profiles rp ON rp.user_id = o.rider_id
      WHERE o.status = 'out_for_delivery' AND o.rider_id IS NOT NULL
    `).all();

    let moved = false;
    for (const row of activeDeliveries) {
      const dLat = row.farm_lat - row.current_lat;
      const dLng = row.farm_lng - row.current_lng;
      const dist = Math.hypot(dLat, dLng);
      if (dist > 0.015) {
        const nextLat = Math.round((row.current_lat + dLat * 0.1) * 10000) / 10000;
        const nextLng = Math.round((row.current_lng + dLng * 0.1) * 10000) / 10000;
        db.prepare('UPDATE rider_profiles SET current_lat = ?, current_lng = ? WHERE user_id = ?')
          .run(nextLat, nextLng, row.rider_id);
        moved = true;
      }
    }
    if (moved) bumpLiveVersion('rider_gps_tick');
  } catch { /* ignore */ }
}

export function logAudit(user, action, target, details = '') {
  db.prepare(`
    INSERT INTO audit_logs (actor_id, actor_name, actor_role, action, target, details)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(user?.sub || null, user?.name || 'System', user?.role || 'system', action, target, details);
}

export function resetToDemoSeed(actor = null) {
  db.exec('BEGIN IMMEDIATE');
  try {
    db.exec(`
      DELETE FROM support_messages;
      DELETE FROM scheme_applications;
      DELETE FROM supply_orders;
      DELETE FROM ai_queries_log;
      DELETE FROM products;
      DELETE FROM govt_schemes;
      DELETE FROM farmer_profiles;
      DELETE FROM rider_profiles;
      DELETE FROM agri_hubs;
      DELETE FROM audit_logs;
      DELETE FROM users;
    `);
    insertTwoDemoEntities();
    if (actor) {
      db.prepare(`
        INSERT INTO audit_logs (actor_id, actor_name, actor_role, action, target, details)
        VALUES (?, ?, ?, 'DEMO_RESET', 'Database', 'Reset AgroDash to clean 2-record live demo baseline')
      `).run(actor.sub, actor.name, actor.role);
    }
    db.exec('COMMIT');
    bumpLiveVersion('demo_reset');
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch { /* ignore */ }
    throw err;
  }
}

function insertTwoDemoEntities() {
  const insertUser = db.prepare(`
    INSERT INTO users (name, email, phone, password_hash, role, status)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const demoPass = hashPassword('Agro@123');
  const adminPass = hashPassword('Admin@123');

  // 2 Organisation Staff (Super Admin + Ops Lead)
  const adminId = insertUser.run('Kavita Reddy', 'admin@agrodash.org', '+91-98110-10001', adminPass, 'org_admin', 'active').lastInsertRowid;
  insertUser.run('Manoj Kulkarni', 'ops@agrodash.org', '+91-98110-10002', adminPass, 'org_ops', 'active');

  // 2 Personal Agri-Supervisors (Scheme & Crop Support Guides)
  const sup1 = insertUser.run('Dr. Sneha Patil', 'supervisor@agrodash.app', '+91-98220-20001', demoPass, 'supervisor', 'active').lastInsertRowid;
  const sup2 = insertUser.run('Raghavendra Rao', 'raghav.sup@agrodash.app', '+91-98220-20002', demoPass, 'supervisor', 'active').lastInsertRowid;

  // 2 Rural Agri Micro-Hubs (10-Minute Dark Stores)
  const insertHub = db.prepare(`
    INSERT INTO agri_hubs (name, district, state, address, lat, lng, is_open, avg_pack_sec)
    VALUES (?, ?, ?, ?, ?, ?, 1, ?)
  `);
  const hub1 = insertHub.run('Warangal Agri Micro-Hub #01', 'Warangal', 'Telangana', 'Mandi Crossroad, Sector 4', 18.02, 79.56, 95).lastInsertRowid;
  const hub2 = insertHub.run('Nashik Valley Micro-Hub #02', 'Nashik', 'Maharashtra', 'Pimpalgaon Agri Park Gate 2', 19.88, 74.12, 105).lastInsertRowid;

  // 2 10-Min Rapid Delivery Riders
  const rid1 = insertUser.run('Ravi Kumar', 'rider@agrodash.app', '+91-98330-30001', demoPass, 'rider', 'active').lastInsertRowid;
  const rid2 = insertUser.run('Mahesh Goud', 'mahesh.rider@agrodash.app', '+91-98330-30002', demoPass, 'rider', 'active').lastInsertRowid;

  const insertRider = db.prepare(`
    INSERT INTO rider_profiles (user_id, vehicle_number, vehicle_type, hub_id, is_online, current_lat, current_lng, total_deliveries, on_time_deliveries, earnings_total, rating, verified)
    VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, 1)
  `);
  insertRider.run(rid1, 'TS-09-AD-1001', 'EV Agri Cargo Trike', hub1, 18.08, 79.48, 18, 17, 6480, 4.9);
  insertRider.run(rid2, 'MH-12-AD-2002', 'Rapid Supply E-Scooter', hub2, 19.86, 74.16, 14, 14, 5120, 4.8);

  // 2 Farmers with full farm profiles & assigned Personal Supervisors
  const frm1 = insertUser.run('Ramesh Naidu', 'farmer@agrodash.app', '+91-98440-40001', demoPass, 'farmer', 'active').lastInsertRowid;
  const frm2 = insertUser.run('Lakshmi Devi', 'lakshmi@agrodash.app', '+91-98440-40002', demoPass, 'farmer', 'active').lastInsertRowid;

  const insertFarmer = db.prepare(`
    INSERT INTO farmer_profiles (user_id, village, district, state, land_acres, primary_crop, irrigation_type, annual_income, category, farm_lat, farm_lng, nearest_hub_id, assigned_supervisor_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertFarmer.run(frm1, 'Hasanparthy', 'Warangal', 'Telangana', 4.5, 'Cotton & Paddy', 'Rainfed', 185000, 'Small & Marginal', 18.35, 79.15, hub1, sup1);
  insertFarmer.run(frm2, 'Lasalgaon', 'Nashik', 'Maharashtra', 2.8, 'Onion & Groundnut', 'Borewell + Drip', 142000, 'Small & Marginal', 19.55, 74.55, hub2, sup2);

  // Agri-Supply Rapid Catalog (10-Min Delivery Ready)
  const insertProduct = db.prepare(`
    INSERT INTO products (sku, name, category, unit_label, price, stock_qty, description, hub_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertProduct.run('AG-UREA-01', 'IFFCO Nano Urea Liquid Fertilizer', 'fertilizer', '500 ml Bottle (1 Acre)', 240, 85, 'Rapid-absorption liquid nitrogen foliar spray for yellowing leaves & fast tillering.', hub1);
  insertProduct.run('AG-NPK-02', 'NPK 19:19:19 Water Soluble Feed', 'fertilizer', '1 kg Pack', 185, 110, 'Balanced nitrogen-phosphorus-potassium booster for vigorous flowering & root recovery.', hub1);
  insertProduct.run('AG-NEEM-03', 'Cold-Pressed Neem Oil 1500 PPM', 'pesticide', '1 Liter Can', 320, 64, 'Organic broad-spectrum bio-pesticide & fungicide safe for pollinators.', hub1);
  insertProduct.run('AG-PEST-04', 'Emamectin Benzoate 5% SG Control', 'pesticide', '100g Pouch', 290, 52, 'Fast-action targeted bollworm & caterpillar knockdown for cotton and vegetables.', hub2);
  insertProduct.run('AG-DRIP-05', 'Portable Drip Irrigation Repair Kit', 'irrigation', '50m Lateral + 30 Drippers', 650, 38, 'Instant leak repair & micro-drip lateral extension kit for water-stressed plots.', hub2);
  insertProduct.run('AG-MICRO-06', 'Zinc & Boron Soil Micronutrient Mix', 'micronutrient', '1 kg Chelated Pack', 260, 74, 'Corrects hidden soil micronutrient deficiencies and prevents flower drop.', hub1);
  insertProduct.run('AG-SEED-07', 'Climate-Resilient Hybrid Seed Pack', 'seeds', '2 kg Certified Bag', 540, 46, 'High-germination drought-tolerant certified hybrid seeds.', hub2);

  // Government Agricultural Schemes Catalog
  const insertScheme = db.prepare(`
    INSERT INTO govt_schemes (code, name, ministry, benefit_summary, max_benefit_inr, min_acres, max_acres, max_annual_income, required_docs_json, description)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const sc1 = insertScheme.run(
    'PM-KISAN', 'PM-KISAN Samman Nidhi', 'Ministry of Agriculture & Farmers Welfare',
    '₹6,000/year Direct Benefit Transfer in 3 installments', 6000, 0.1, 25, 600000,
    JSON.stringify(['Aadhaar Card', 'Land Record (Patta / 7-12)', 'Aadhaar-Seeded Bank Passbook']),
    'Direct income support for landholding farmer families to fund seasonal seed and fertilizer purchases.'
  ).lastInsertRowid;
  const sc2 = insertScheme.run(
    'PMFBY', 'Pradhan Mantri Fasal Bima Yojana', 'Ministry of Agriculture & Farmers Welfare',
    'Up to ₹75,000/acre crop loss insurance at 1.5–2% farmer premium', 75000, 0.2, 50, 900000,
    JSON.stringify(['Aadhaar Card', 'Land Record (Patta / 7-12)', 'Crop Sowing Certificate', 'Bank Account Details']),
    'Comprehensive yield-loss protection against unseasonal rainfall, drought, pest outbreaks, and post-harvest calamities.'
  ).lastInsertRowid;
  const sc3 = insertScheme.run(
    'PM-KUSUM', 'PM-KUSUM Solar Water Pump Subsidy', 'Ministry of New & Renewable Energy',
    'Up to 60% capital subsidy (up to ₹1,80,000) on off-grid solar pumps', 180000, 0.5, 25, 800000,
    JSON.stringify(['Aadhaar Card', 'Land Record (Patta / 7-12)', 'Borewell / Water Source Proof', 'Bank Passbook']),
    'Subsidized standalone solar-powered irrigation pumps eliminating diesel bills for rainfed & borewell farms.'
  ).lastInsertRowid;
  insertScheme.run(
    'KCC', 'Kisan Credit Card (KCC)', 'NABARD / Dept. of Financial Services',
    'Up to ₹3,00,000 short-term crop credit at 4% effective interest', 300000, 0.25, 50, 1000000,
    JSON.stringify(['Aadhaar Card', 'PAN Card', 'Land Record (Patta / 7-12)', 'Passport Photo']),
    'Flexible revolving credit line for rapid seasonal inputs, equipment rental, and post-harvest storage.'
  );
  insertScheme.run(
    'SHC', 'Soil Health Card Scheme', 'Dept. of Agriculture & Cooperation',
    'Free lab soil nutrient testing + custom fertilizer dosage card', 5000, 0.1, 100, 1500000,
    JSON.stringify(['Aadhaar Card', 'Plot Survey Number']),
    'Provides crop-wise soil nutrient diagnostics (N, P, K, pH, Zinc) every 2 years to cut fertilizer waste.'
  );
  insertScheme.run(
    'PKVY', 'Paramparagat Krishi Vikas Yojana (Organic)', 'Ministry of Agriculture & Farmers Welfare',
    '₹31,500/hectare financial assistance for organic inputs & certification', 31500, 0.5, 15, 700000,
    JSON.stringify(['Aadhaar Card', 'Land Record (Patta / 7-12)', 'Cluster Group Consent']),
    'Promotes chemical-free organic farming with direct input subsidies and PGS organic market branding.'
  );

  // 2 Live 10-Minute Delivery Orders (with live 10-minute SLA countdown timestamps!)
  const nowMs = Date.now();
  const insertOrder = db.prepare(`
    INSERT INTO supply_orders (
      order_code, farmer_id, rider_id, hub_id, items_json, items_summary,
      subtotal, delivery_fee, total_amount, farm_lat, farm_lng, delivery_address,
      status, delivery_otp, sla_target_min, sla_deadline_ts, ai_recommended
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 10, ?, ?)
  `);

  // Order 1: Live Out for Delivery (6.5 mins remaining on 10-min SLA clock, Rider 1 moving live!)
  insertOrder.run(
    'AD-1001', frm1, rid1, hub1,
    JSON.stringify([{ sku: 'AG-UREA-01', name: 'IFFCO Nano Urea Liquid Fertilizer', qty: 2, price: 240 }, { sku: 'AG-MICRO-06', name: 'Zinc & Boron Soil Micronutrient Mix', qty: 1, price: 260 }]),
    '2× IFFCO Nano Urea, 1× Zinc & Boron Mix',
    740, 29, 769, 18.35, 79.15, 'Plot 14, Hasanparthy Cotton Field, Warangal',
    'out_for_delivery', '5412', nowMs + 6.5 * 60 * 1000, 1
  );

  // Order 2: Freshly Placed 10-Min Order waiting in dispatch queue (9.5 mins remaining!)
  insertOrder.run(
    'AD-1002', frm2, null, hub2,
    JSON.stringify([{ sku: 'AG-DRIP-05', name: 'Portable Drip Irrigation Repair Kit', qty: 1, price: 650 }, { sku: 'AG-NEEM-03', name: 'Cold-Pressed Neem Oil 1500 PPM', qty: 1, price: 320 }]),
    '1× Drip Irrigation Repair Kit, 1× Neem Oil 1500 PPM',
    970, 29, 999, 19.55, 74.55, 'Survey 88, Lasalgaon Onion Farm, Nashik',
    'placed', '8391', nowMs + 9.5 * 60 * 1000, 1
  );

  // 2 Live Guided Government Scheme Applications (1 per demo farmer/supervisor pair)
  const insertApp = db.prepare(`
    INSERT INTO scheme_applications (
      app_code, farmer_id, supervisor_id, scheme_id, status, ai_match_score, docs_checklist_json, supervisor_notes, estimated_subsidy_inr
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertApp.run(
    'SCH-2001', frm1, sup1, sc3, 'in_review', 98,
    JSON.stringify([
      { name: 'Aadhaar Card', uploaded: true, verified: true },
      { name: 'Land Record (Patta / 7-12)', uploaded: true, verified: true },
      { name: 'Borewell / Water Source Proof', uploaded: true, verified: false },
      { name: 'Bank Passbook', uploaded: true, verified: false },
    ]),
    'AI matched 98% for PM-KUSUM Solar Pump (60% subsidy). Reviewing borewell certificate before portal filing.',
    145000
  );
  insertApp.run(
    'SCH-2002', frm2, sup2, sc2, 'docs_pending', 95,
    JSON.stringify([
      { name: 'Aadhaar Card', uploaded: true, verified: true },
      { name: 'Land Record (Patta / 7-12)', uploaded: true, verified: false },
      { name: 'Crop Sowing Certificate', uploaded: false, verified: false },
      { name: 'Bank Account Details', uploaded: true, verified: false },
    ]),
    'Awaiting Crop Sowing Certificate upload from Lakshmi Devi to submit PMFBY coverage.',
    62000
  );

  // 2 Live Guided Support Messages (1 conversation per demo pair)
  const insertMsg = db.prepare(`
    INSERT INTO support_messages (farmer_id, supervisor_id, sender_id, sender_name, sender_role, message)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  insertMsg.run(frm1, sup1, sup1, 'Dr. Sneha Patil', 'supervisor', 'Namaste Ramesh ji! Your PM-KUSUM Solar Pump eligibility is 98%. I verified your Aadhaar & Patta — verifying your borewell proof next.');
  insertMsg.run(frm2, sup2, sup2, 'Raghavendra Rao', 'supervisor', 'Namaste Lakshmi ji! Please mark your Crop Sowing Certificate ready so I can submit your PMFBY insurance today.');

  // 2 Initial AI Advisor Log entries & Audit Logs
  db.prepare(`INSERT INTO ai_queries_log (farmer_id, query_text, diagnosis_title, confidence) VALUES (?, ?, ?, ?)`).run(
    frm1, 'Cotton leaves turning yellow near bottom stem', 'Nitrogen & Micronutrient Deficiency Detected', 94
  );
  db.prepare(`INSERT INTO ai_queries_log (farmer_id, query_text, diagnosis_title, confidence) VALUES (?, ?, ?, ?)`).run(
    frm2, 'Drip lateral leaking and soil getting dry quickly', 'Moisture Stress & Irrigation Efficiency Advisory', 93
  );

  db.prepare(`INSERT INTO audit_logs (actor_id, actor_name, actor_role, action, target, details) VALUES (?, ?, ?, ?, ?, ?)`).run(
    adminId, 'Kavita Reddy', 'org_admin', 'SYSTEM_LIVE', 'Cloud Cluster', 'Initialized AgroDash live 10-min delivery & AI scheme platform with 2 demo records per role'
  );
  db.prepare(`INSERT INTO audit_logs (actor_id, actor_name, actor_role, action, target, details) VALUES (?, ?, ?, ?, ?, ?)`).run(
    adminId, 'Kavita Reddy', 'org_admin', 'SUPERVISOR_ASSIGNED', 'SCH-2001', 'Connected Ramesh Naidu with Personal Supervisor Dr. Sneha Patil'
  );

  db.prepare(`
    INSERT INTO system_state (key, value, updated_at)
    VALUES ('live_version', ?, datetime('now'))
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
  `).run(`${Date.now()}:seed`);
}

function seedIfEmpty() {
  for (let attempt = 0; attempt < 10; attempt++) {
    try {
      db.exec('BEGIN IMMEDIATE');
      const existing = db.prepare('SELECT COUNT(*) as cnt FROM users').get();
      if (existing.cnt > 0) {
        db.exec('COMMIT');
        return;
      }
      break;
    } catch (err) {
      try { db.exec('ROLLBACK'); } catch { /* ignore */ }
      if (String(err.message).includes('locked') && attempt < 9) {
        const until = Date.now() + 100 + attempt * 50;
        while (Date.now() < until) { /* backoff */ }
        continue;
      }
      throw err;
    }
  }
  try {
    insertTwoDemoEntities();
    db.exec('COMMIT');
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch { /* ignore */ }
    if (!String(err.message).includes('UNIQUE')) throw err;
  }
}
