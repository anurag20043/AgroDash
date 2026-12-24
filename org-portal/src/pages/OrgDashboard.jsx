import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle, BrainCircuit, CheckCircle2, Cloud, Database, ExternalLink, FileCheck2,
  FileText, LayoutDashboard, LogOut, Package, Plus, RefreshCw, RotateCcw, ShieldCheck, Timer, Users, Zap
} from 'lucide-react';
import { clearOrgSession, connectOrgLiveStream, getOrgSession, orgApi, subscribeOrgNode } from '../api';
import OrgSupplyMap from '../components/OrgSupplyMap';

const NAV = [
  { id: 'overview', label: 'Executive Overview', icon: LayoutDashboard },
  { id: 'dispatch', label: '10-Min Fulfillment Queue', icon: Timer },
  { id: 'schemes', label: 'Govt. Schemes & Supervisors', icon: FileCheck2 },
  { id: 'inventory', label: 'Micro-Hub Inventory', icon: Package },
  { id: 'users', label: 'Users & Org Staff', icon: Users },
  { id: 'cloud', label: 'Cloud, AI & Data Store', icon: Cloud },
  { id: 'audit', label: 'Audit Logs', icon: FileText },
];

export default function OrgDashboard() {
  const navigate = useNavigate();
  const session = getOrgSession();
  const isAdmin = session?.user?.role === 'org_admin';

  const [section, setSection] = useState('overview');
  const [nodeInfo, setNodeInfo] = useState({ node: null, strategy: null });
  const [liveState, setLiveState] = useState('live');
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const prevOrdersRef = useRef(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [overview, setOverview] = useState(null);
  const [orders, setOrders] = useState([]);
  const [schemeData, setSchemeData] = useState({ schemes: [], applications: [], supervisors: [] });
  const [invData, setInvData] = useState({ products: [], hubs: [] });
  const [users, setUsers] = useState([]);
  const [telemetry, setTelemetry] = useState(null);
  const [auditLogs, setAuditLogs] = useState([]);

  const [assignRider, setAssignRider] = useState({});
  const [assignSup, setAssignSup] = useState({});
  const [newScheme, setNewScheme] = useState({ code: '', name: '', ministry: '', benefit_summary: '', max_benefit_inr: 50000, requiredDocs: 'Aadhaar Card, Land Record (Patta)' });
  const [newProd, setNewProd] = useState({ sku: '', name: '', category: 'fertilizer', unit_label: '1 kg Pack', price: 250, stock_qty: 50, description: '', hub_id: 1 });
  const [newStaff, setNewStaff] = useState({ name: '', email: '', phone: '', password: '', role: 'org_ops' });
  const [bursting, setBursting] = useState(false);

  useEffect(() => subscribeOrgNode(setNodeInfo), []);

  const refreshAll = useCallback(async () => {
    try {
      const [ov, ord, sch, inv, usr, tel, aud] = await Promise.all([
        orgApi('/org/overview'),
        orgApi('/org/orders?status=all'),
        orgApi('/org/schemes'),
        orgApi('/org/inventory'),
        orgApi('/org/users'),
        orgApi('/org/data-telemetry'),
        orgApi('/org/audit-logs'),
      ]);
      setOverview(ov);
      setOrders(ord.orders || []);
      setSchemeData(sch);
      setInvData(inv);
      setUsers(usr.users || []);
      setTelemetry(tel);
      setAuditLogs(aud.logs || []);
      setLastSyncedAt(new Date().toLocaleTimeString());

      const cnt = ov?.kpis?.total_orders ?? 0;
      if (prevOrdersRef.current !== null && cnt > prevOrdersRef.current) {
        setNotice('LIVE ALERT: New 10-minute farmer supply order placed!');
      }
      prevOrdersRef.current = cnt;
    } catch (err) {
      if (err.message.includes('Authentication') || err.message.includes('expired')) navigate('/login');
      else setError(err.message);
    }
  }, [navigate]);

  useEffect(() => {
    if (!session?.token) { navigate('/login'); return; }
    refreshAll();
    const stop = connectOrgLiveStream(() => refreshAll(), setLiveState);
    const t = setInterval(async () => {
      try {
        const tel = await orgApi('/org/data-telemetry');
        setTelemetry(tel);
      } catch { /* ignore */ }
    }, 3000);
    return () => { stop(); clearInterval(t); };
  }, [session?.token, navigate, refreshAll]);

  const flash = (msg) => { setError(''); setNotice(msg); setTimeout(() => setNotice(''), 5000); };

  const handleAssignRider = async (orderId) => {
    const riderId = assignRider[orderId];
    if (!riderId) return;
    try {
      await orgApi(`/org/orders/${orderId}/assign`, { method: 'POST', body: { riderId: Number(riderId) } });
      flash('10-Min EV Rider dispatched!');
      refreshAll();
    } catch (err) { setError(err.message); }
  };

  const handleAssignSupervisor = async (appId) => {
    const supervisorId = assignSup[appId];
    if (!supervisorId) return;
    try {
      await orgApi(`/org/schemes/applications/${appId}/supervisor`, { method: 'PATCH', body: { supervisorId: Number(supervisorId) } });
      flash('Personal Supervisor reassigned!');
      refreshAll();
    } catch (err) { setError(err.message); }
  };

  const handleAddScheme = async (e) => {
    e.preventDefault();
    try {
      await orgApi('/org/schemes', { method: 'POST', body: newScheme });
      setNewScheme({ code: '', name: '', ministry: '', benefit_summary: '', max_benefit_inr: 50000, requiredDocs: 'Aadhaar Card, Land Record (Patta)' });
      flash('Government scheme published to live AI Eligibility Matcher!');
      refreshAll();
    } catch (err) { setError(err.message); }
  };

  const handleAddProduct = async (e) => {
    e.preventDefault();
    try {
      await orgApi('/org/inventory', { method: 'POST', body: newProd });
      setNewProd({ sku: '', name: '', category: 'fertilizer', unit_label: '1 kg Pack', price: 250, stock_qty: 50, description: '', hub_id: 1 });
      flash('New product added to 10-Min Micro-Hub Catalog!');
      refreshAll();
    } catch (err) { setError(err.message); }
  };

  const handleRestock = async (prod) => {
    await orgApi(`/org/inventory/${prod.id}`, { method: 'PATCH', body: { stock_qty: prod.stock_qty + 50 } });
    flash(`Restocked +50 units of ${prod.name}.`);
    refreshAll();
  };

  const handleCreateStaff = async (e) => {
    e.preventDefault();
    try {
      await orgApi('/org/users/staff', { method: 'POST', body: newStaff });
      setNewStaff({ name: '', email: '', phone: '', password: '', role: 'org_ops' });
      flash('New Organisation staff account provisioned!');
      refreshAll();
    } catch (err) { setError(err.message); }
  };

  const handleUserStatus = async (userId, status) => {
    await orgApi(`/org/users/${userId}/status`, { method: 'PATCH', body: { status } });
    flash(`User status updated to ${status}.`);
    refreshAll();
  };

  const handleGwConfig = async (payload) => {
    await orgApi('/org/gw-config', { method: 'POST', body: payload });
    flash('Cloud Gateway configuration updated live!');
    refreshAll();
  };

  const runBurst = async () => {
    setBursting(true);
    try {
      await Promise.all(Array.from({ length: 12 }, () => orgApi('/health')));
      await refreshAll();
      flash('Sent 12 concurrent requests across the AgroDash Cloud API cluster!');
    } finally { setBursting(false); }
  };

  const handleResetDemo = async () => {
    await orgApi('/org/reset-demo', { method: 'POST' });
    flash('Reset database to clean 2-record live demo baseline.');
    refreshAll();
  };

  const onlineRiders = (overview?.riders || []).filter((r) => r.status === 'active');

  return (
    <div className="org-layout">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <div className="brand-mark"><ShieldCheck size={20} /></div>
          <div>
            <div style={{ fontWeight: 800, fontSize: '1.05rem', lineHeight: 1.1 }}>AgroDash Command</div>
            <div style={{ fontSize: '0.71rem', color: '#86efac', fontWeight: 700 }}>ORGANISATION PORTAL</div>
          </div>
        </div>
        <nav style={{ flex: 1 }}>
          {NAV.map((n) => {
            const Icon = n.icon;
            return (
              <button key={n.id} className={`nav-item ${section === n.id ? 'active' : ''}`} onClick={() => setSection(n.id)}>
                <Icon size={17} /> <span>{n.label}</span>
              </button>
            );
          })}
        </nav>
        <div style={{ borderTop: '1px solid #1b3d2d', paddingTop: 12, marginTop: 10 }}>
          <div style={{ fontSize: '0.82rem', fontWeight: 700 }}>{session?.user?.name}</div>
          <div className="muted" style={{ fontSize: '0.73rem', marginBottom: 10 }}>
            {isAdmin ? 'Super Administrator' : 'Operations Lead'}
          </div>
          <a href={import.meta.env.PROD ? '/' : 'http://localhost:5185'} target={import.meta.env.PROD ? '_self' : '_blank'} rel="noreferrer" className="btn btn-outline btn-sm" style={{ width: '100%', marginBottom: 8, textDecoration: 'none' }}>
            <ExternalLink size={13} /> Open User App
          </a>
          <button className="btn btn-outline btn-sm" style={{ width: '100%', color: '#fca5a5', borderColor: 'rgba(239,68,68,0.35)' }} onClick={() => { clearOrgSession(); navigate('/login'); }}>
            <LogOut size={13} /> Sign Out
          </button>
        </div>
      </aside>

      <div className="org-main">
        <header className="org-topbar">
          <h2 style={{ fontSize: '1.08rem', fontWeight: 800 }}>{NAV.find((n) => n.id === section)?.label}</h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span className="node-pill">
              <span className="live-dot" style={{ background: liveState === 'live' ? '#22c55e' : '#f59e0b' }} />
              <strong>{liveState === 'live' ? 'LIVE STREAM' : 'SYNCING'}</strong>
              {nodeInfo.node && <span style={{ opacity: 0.85 }}>• {nodeInfo.node}</span>}
              {lastSyncedAt && <span style={{ opacity: 0.7 }}>• {lastSyncedAt}</span>}
            </span>
            {isAdmin && (
              <button className="btn btn-outline btn-sm" onClick={handleResetDemo}><RotateCcw size={13} /> Reset 2 Demo Records</button>
            )}
            <button className="btn btn-outline btn-sm" onClick={refreshAll}><RefreshCw size={14} /> Sync</button>
          </div>
        </header>

        <div className="org-content">
          {error && <div className="alert alert-err"><AlertTriangle size={17} /><span>{error}</span></div>}
          {notice && <div className="alert alert-ok"><CheckCircle2 size={17} /><span>{notice}</span></div>}

          {/* 1. OVERVIEW */}
          {section === 'overview' && overview && (
            <>
              <div className="grid-4" style={{ marginBottom: 18 }}>
                <div className="kpi-card">
                  <div className="kpi-label">10-Min SLA Rate</div>
                  <div className="kpi-val" style={{ color: '#86efac' }}>{overview.kpis.sla_rate_pct}%</div>
                  <div className="muted">{overview.kpis.active_orders} live 10-min orders active</div>
                </div>
                <div className="kpi-card">
                  <div className="kpi-label">Govt. Subsidy Pipeline</div>
                  <div className="kpi-val" style={{ color: '#ddd6fe' }}>₹{Math.round(overview.kpis.total_subsidy_pipeline || 0).toLocaleString()}</div>
                  <div className="muted">{overview.kpis.active_apps} guided apps • {overview.kpis.approved_apps} approved</div>
                </div>
                <div className="kpi-card">
                  <div className="kpi-label">Delivered Supply Revenue</div>
                  <div className="kpi-val" style={{ color: '#fcd34d' }}>₹{Math.round(overview.kpis.delivered_revenue || 0).toLocaleString()}</div>
                  <div className="muted">{overview.kpis.delivered_count} completed farm drops</div>
                </div>
                <div className="kpi-card">
                  <div className="kpi-label">AI Diagnoses &amp; Riders</div>
                  <div className="kpi-val" style={{ color: '#7dd3fc' }}>{overview.kpis.ai_queries_total} AI</div>
                  <div className="muted">{overview.kpis.online_riders}/{overview.kpis.total_riders} EV riders online • {overview.kpis.open_hubs} hubs</div>
                </div>
              </div>

              <div className="card">
                <div className="card-header">
                  <h3 className="card-title"><Timer size={17} color="#22c55e" /> Live 10-Minute Micro-Hub &amp; EV Fleet Map</h3>
                  <button className="btn btn-green btn-sm" onClick={() => setSection('dispatch')}>Open Fulfillment Queue</button>
                </div>
                <OrgSupplyMap hubs={overview.hubs} riders={overview.riders} activeOrders={overview.activeOrders} />
              </div>
            </>
          )}

          {/* 2. 10-MIN DISPATCH */}
          {section === 'dispatch' && (
            <div className="card">
              <div className="card-header"><h3 className="card-title"><Timer size={18} color="#22c55e" /> 10-Minute Rapid Supply Orders</h3></div>
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Order</th><th>Farmer &amp; Drop</th><th>Items &amp; Total</th><th>Status</th><th>Rider</th><th>Dispatch Action</th></tr></thead>
                  <tbody>
                    {orders.map((o) => (
                      <tr key={o.id}>
                        <td><strong>{o.order_code}</strong><div className="muted">OTP: {o.delivery_otp}</div></td>
                        <td><strong>{o.farmer_name}</strong><div className="muted">{o.delivery_address}</div></td>
                        <td>{o.items_summary}<div className="muted">₹{o.total_amount}</div></td>
                        <td><span className={`badge b-${o.status}`}>{o.status.replace(/_/g, ' ')}</span></td>
                        <td>{o.rider_name || <span style={{ color: '#fcd34d' }}>Unassigned</span>}</td>
                        <td>
                          {!['delivered', 'cancelled'].includes(o.status) ? (
                            <div style={{ display: 'flex', gap: 6 }}>
                              <select className="select" style={{ width: 155, padding: '5px 8px', fontSize: '0.78rem' }} value={assignRider[o.id] ?? (o.rider_id || '')} onChange={(e) => setAssignRider({ ...assignRider, [o.id]: e.target.value })}>
                                <option value="">Select Rider...</option>
                                {onlineRiders.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                              </select>
                              <button className="btn btn-green btn-sm" onClick={() => handleAssignRider(o.id)}>Dispatch</button>
                            </div>
                          ) : <span className="muted">Completed</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 3. GOVT SCHEMES & SUPERVISORS */}
          {section === 'schemes' && (
            <div className="grid-2">
              <div className="card">
                <div className="card-header"><h3 className="card-title"><FileCheck2 size={18} color="#a78bfa" /> Guided Farmer Scheme Applications</h3></div>
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>Case</th><th>Farmer &amp; Scheme</th><th>AI Match</th><th>Status</th><th>Personal Supervisor</th></tr></thead>
                    <tbody>
                      {schemeData.applications.map((a) => (
                        <tr key={a.id}>
                          <td><strong>{a.app_code}</strong></td>
                          <td><strong>{a.farmer_name}</strong><div className="muted">{a.scheme_code} — {a.scheme_name}</div></td>
                          <td><strong style={{ color: '#ddd6fe' }}>{a.ai_match_score}%</strong></td>
                          <td><span className={`badge b-${a.status}`}>{a.status.replace(/_/g, ' ')}</span></td>
                          <td>
                            <div style={{ display: 'flex', gap: 6 }}>
                              <select className="select" style={{ width: 150, padding: '4px 7px', fontSize: '0.76rem' }} value={assignSup[a.id] ?? (a.supervisor_id || '')} onChange={(e) => setAssignSup({ ...assignSup, [a.id]: e.target.value })}>
                                {schemeData.supervisors.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                              </select>
                              <button className="btn btn-violet btn-sm" onClick={() => handleAssignSupervisor(a.id)}>Assign</button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="card">
                <div className="card-header"><h3 className="card-title"><Plus size={18} /> Publish Govt. Scheme to AI Engine</h3></div>
                {!isAdmin ? <p className="muted">Super Admin role required to publish schemes.</p> : (
                  <form onSubmit={handleAddScheme}>
                    <div className="grid-2" style={{ gap: 10 }}>
                      <div className="form-group"><label>Scheme Code</label><input className="input" required value={newScheme.code} onChange={(e) => setNewScheme({ ...newScheme, code: e.target.value })} placeholder="e.g. RYTHU-B" /></div>
                      <div className="form-group"><label>Max Benefit (₹)</label><input className="input" type="number" value={newScheme.max_benefit_inr} onChange={(e) => setNewScheme({ ...newScheme, max_benefit_inr: e.target.value })} /></div>
                    </div>
                    <div className="form-group"><label>Scheme Name</label><input className="input" required value={newScheme.name} onChange={(e) => setNewScheme({ ...newScheme, name: e.target.value })} placeholder="State Crop Input Assistance" /></div>
                    <div className="form-group"><label>Ministry / Department</label><input className="input" required value={newScheme.ministry} onChange={(e) => setNewScheme({ ...newScheme, ministry: e.target.value })} placeholder="Ministry of Agriculture" /></div>
                    <div className="form-group"><label>Benefit Summary</label><input className="input" required value={newScheme.benefit_summary} onChange={(e) => setNewScheme({ ...newScheme, benefit_summary: e.target.value })} placeholder="₹10,000/acre seasonal input grant" /></div>
                    <div className="form-group"><label>Required Documents (comma-separated)</label><input className="input" value={newScheme.requiredDocs} onChange={(e) => setNewScheme({ ...newScheme, requiredDocs: e.target.value })} /></div>
                    <button type="submit" className="btn btn-green">Add to AI Eligibility Engine</button>
                  </form>
                )}
              </div>
            </div>
          )}

          {/* 4. INVENTORY */}
          {section === 'inventory' && (
            <div className="grid-2">
              <div className="card">
                <div className="card-header"><h3 className="card-title"><Package size={18} color="#22c55e" /> Micro-Hub 10-Min Catalog ({invData.products.length})</h3></div>
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>SKU / Product</th><th>Hub</th><th>Price</th><th>Stock</th><th>Action</th></tr></thead>
                    <tbody>
                      {invData.products.map((p) => (
                        <tr key={p.id}>
                          <td><strong>{p.name}</strong><div className="muted">{p.sku} • {p.category}</div></td>
                          <td className="muted">{p.hub_name}</td>
                          <td>₹{p.price}</td>
                          <td><strong>{p.stock_qty}</strong></td>
                          <td><button className="btn btn-outline btn-sm" onClick={() => handleRestock(p)}>+50 Restock</button></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              <div className="card">
                <div className="card-header"><h3 className="card-title"><Plus size={18} /> Add Rapid Agri-Supply SKU</h3></div>
                {!isAdmin ? <p className="muted">Super Admin required.</p> : (
                  <form onSubmit={handleAddProduct}>
                    <div className="grid-2" style={{ gap: 10 }}>
                      <div className="form-group"><label>SKU</label><input className="input" required value={newProd.sku} onChange={(e) => setNewProd({ ...newProd, sku: e.target.value })} placeholder="AG-BIO-09" /></div>
                      <div className="form-group"><label>Category</label><select className="select" value={newProd.category} onChange={(e) => setNewProd({ ...newProd, category: e.target.value })}><option value="fertilizer">Fertilizer</option><option value="pesticide">Pesticide</option><option value="seeds">Seeds</option><option value="irrigation">Irrigation</option><option value="micronutrient">Micronutrient</option></select></div>
                    </div>
                    <div className="form-group"><label>Product Name</label><input className="input" required value={newProd.name} onChange={(e) => setNewProd({ ...newProd, name: e.target.value })} placeholder="Bio Potash Granules" /></div>
                    <div className="grid-2" style={{ gap: 10 }}>
                      <div className="form-group"><label>Price (₹)</label><input className="input" type="number" required value={newProd.price} onChange={(e) => setNewProd({ ...newProd, price: e.target.value })} /></div>
                      <div className="form-group"><label>Initial Stock</label><input className="input" type="number" value={newProd.stock_qty} onChange={(e) => setNewProd({ ...newProd, stock_qty: e.target.value })} /></div>
                    </div>
                    <button type="submit" className="btn btn-green">Add Product to 10-Min Store</button>
                  </form>
                )}
              </div>
            </div>
          )}

          {/* 5. USERS & STAFF */}
          {section === 'users' && (
            <div className="grid-2">
              <div className="card">
                <div className="card-header"><h3 className="card-title"><Users size={18} /> All Platform Accounts ({users.length})</h3></div>
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>User</th><th>Role</th><th>Status</th><th>Control</th></tr></thead>
                    <tbody>
                      {users.map((u) => (
                        <tr key={u.id}>
                          <td><strong>{u.name}</strong><div className="muted">{u.email}</div></td>
                          <td><span className="badge b-packing">{u.role}</span></td>
                          <td><span className={`badge b-${u.status === 'active' ? 'active' : u.status === 'suspended' ? 'suspended' : 'placed'}`}>{u.status}</span></td>
                          <td>
                            {isAdmin && u.id !== session?.user?.id ? (
                              u.status === 'active'
                                ? <button className="btn btn-danger btn-sm" onClick={() => handleUserStatus(u.id, 'suspended')}>Suspend</button>
                                : <button className="btn btn-green btn-sm" onClick={() => handleUserStatus(u.id, 'active')}>Approve / Activate</button>
                            ) : <span className="muted">—</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              <div className="card">
                <div className="card-header"><h3 className="card-title"><ShieldCheck size={18} color="#86efac" /> Provision Organisation Staff</h3></div>
                {!isAdmin ? <p className="muted">Super Admin required.</p> : (
                  <form onSubmit={handleCreateStaff}>
                    <div className="form-group"><label>Full Name</label><input className="input" required value={newStaff.name} onChange={(e) => setNewStaff({ ...newStaff, name: e.target.value })} /></div>
                    <div className="form-group"><label>Organisation Email</label><input className="input" type="email" required value={newStaff.email} onChange={(e) => setNewStaff({ ...newStaff, email: e.target.value })} placeholder="ops2@agrodash.org" /></div>
                    <div className="form-group"><label>Phone</label><input className="input" required value={newStaff.phone} onChange={(e) => setNewStaff({ ...newStaff, phone: e.target.value })} placeholder="+91-98110-10099" /></div>
                    <div className="form-group"><label>Password</label><input className="input" type="password" required value={newStaff.password} onChange={(e) => setNewStaff({ ...newStaff, password: e.target.value })} /></div>
                    <div className="form-group"><label>Role</label><select className="select" value={newStaff.role} onChange={(e) => setNewStaff({ ...newStaff, role: e.target.value })}><option value="org_ops">Operations Lead</option><option value="org_admin">Super Admin</option></select></div>
                    <button type="submit" className="btn btn-green">Create Staff Account</button>
                  </form>
                )}
              </div>
            </div>
          )}

          {/* 6. CLOUD, AI & DATA MANAGEMENT */}
          {section === 'cloud' && telemetry && (
            <>
              {telemetry.gateway && (
                <div className="card" style={{ marginBottom: 18 }}>
                  <div className="card-header">
                    <h3 className="card-title"><Cloud size={18} color="#38bdf8" /> Cloud API Gateway Cluster ({telemetry.gateway.healthyCount}/{telemetry.gateway.nodes.length} Healthy • {telemetry.gateway.totalProxiedRequests} Proxied Requests)</h3>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      {isAdmin && (
                        <>
                          <button className={`btn btn-sm ${telemetry.gateway.strategy === 'round-robin' ? 'btn-green' : 'btn-outline'}`} onClick={() => handleGwConfig({ strategy: 'round-robin' })}>Round-Robin</button>
                          <button className={`btn btn-sm ${telemetry.gateway.strategy === 'least-connections' ? 'btn-green' : 'btn-outline'}`} onClick={() => handleGwConfig({ strategy: 'least-connections' })}>Least-Connections</button>
                        </>
                      )}
                      <button className="btn btn-amber btn-sm" disabled={bursting} onClick={runBurst}><Zap size={14} /> {bursting ? 'Sending...' : 'Send 12-Req Cloud Burst'}</button>
                    </div>
                  </div>
                  <div className="grid-3">
                    {telemetry.gateway.nodes.map((n) => {
                      const maxR = Math.max(...telemetry.gateway.nodes.map((x) => x.proxiedRequests), 1);
                      return (
                        <div key={n.id} style={{ padding: 14, borderRadius: 12, background: '#07150e', border: `1px solid ${n.healthy ? '#1b3d2d' : '#7f1d1d'}` }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                            <strong>{n.id} (:{n.port})</strong>
                            <span className={`badge ${n.healthy ? 'b-healthy' : 'b-down'}`}>{n.simulatedDown ? 'DRAINED' : n.healthy ? 'HEALTHY' : 'OFFLINE'}</span>
                          </div>
                          <div className="muted">PID: {n.pid || '—'} • Latency: {n.avgLatencyMs}ms • Requests: <strong>{n.proxiedRequests}</strong></div>
                          <div className="bar-track"><div className="bar-fill" style={{ width: `${Math.round((n.proxiedRequests / maxR) * 100)}%`, background: n.healthy ? '#22c55e' : '#ef4444' }} /></div>
                          {isAdmin && (
                            <button className="btn btn-outline btn-sm" style={{ marginTop: 10 }} onClick={() => handleGwConfig({ toggleNodeId: n.id, simulateDown: !n.simulatedDown })}>
                              {n.simulatedDown ? 'Restore Node' : 'Simulate Node Drain'}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="grid-2">
                <div className="card">
                  <div className="card-header"><h3 className="card-title"><Database size={18} color="#86efac" /> Live SQLite WAL Data Store Metrics</h3></div>
                  <div className="grid-3" style={{ gap: 10 }}>
                    {Object.entries(telemetry.tableCounts || {}).map(([tbl, count]) => (
                      <div key={tbl} style={{ padding: 10, borderRadius: 10, background: '#07150e', border: '1px solid #1b3d2d' }}>
                        <div className="muted" style={{ fontSize: '0.73rem' }}>{tbl}</div>
                        <div style={{ fontWeight: 800, fontSize: '1.15rem', color: '#86efac' }}>{count} rows</div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="card">
                  <div className="card-header"><h3 className="card-title"><BrainCircuit size={18} color="#a78bfa" /> Live AI Agronomist Inference Log</h3></div>
                  <div className="table-wrap">
                    <table>
                      <thead><tr><th>Farmer</th><th>Query</th><th>AI Diagnosis</th><th>Conf.</th></tr></thead>
                      <tbody>
                        {(telemetry.recentAiQueries || []).map((q) => (
                          <tr key={q.id}>
                            <td>{q.farmer_name || 'Farmer'}</td>
                            <td className="muted">{q.query_text}</td>
                            <td><strong>{q.diagnosis_title}</strong></td>
                            <td style={{ color: '#ddd6fe', fontWeight: 700 }}>{q.confidence}%</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </>
          )}

          {/* 7. AUDIT LOGS */}
          {section === 'audit' && (
            <div className="card">
              <div className="card-header"><h3 className="card-title"><FileText size={18} /> Organisation Audit Trail</h3></div>
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Time</th><th>Actor</th><th>Role</th><th>Action</th><th>Target</th><th>Details</th></tr></thead>
                  <tbody>
                    {auditLogs.map((l) => (
                      <tr key={l.id}>
                        <td className="muted">{l.created_at}</td>
                        <td><strong>{l.actor_name}</strong></td>
                        <td><span className="badge b-packing">{l.actor_role}</span></td>
                        <td><code>{l.action}</code></td>
                        <td>{l.target}</td>
                        <td className="muted">{l.details}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
