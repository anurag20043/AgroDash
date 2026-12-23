import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle, BrainCircuit, CheckCircle2, FileCheck2, MessageSquare, Package,
  RefreshCw, Send, ShoppingCart, Sparkles, Timer, UserCheck, Plus, Minus, Phone
} from 'lucide-react';
import { apiRequest, connectLiveStream, getSession } from '../api';
import TopBar from '../components/TopBar';
import CountdownBadge from '../components/CountdownBadge';
import RuralSupplyMap from '../components/RuralSupplyMap';

const AI_PRESETS = [
  'My cotton leaves are turning yellow near the bottom',
  'Seeing bollworm holes on leaves and bolls',
  'Soil is drying fast and drip line is leaking',
  'Best high-yield seeds and NPK boost for flowering stage',
];

export default function FarmerDashboard() {
  const navigate = useNavigate();
  const session = getSession('farmer');
  const [tab, setTab] = useState('store');
  const [data, setData] = useState(null);
  const [liveState, setLiveState] = useState('live');
  const [cart, setCart] = useState({});
  const [catFilter, setCatFilter] = useState('all');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [aiQuery, setAiQuery] = useState('');
  const [aiResult, setAiResult] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [chatText, setChatText] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await apiRequest('/farmer/dashboard', { portal: 'farmer' });
      setData(res);
      if (!deliveryAddress && res.profile) {
        setDeliveryAddress(`${res.profile.village}, ${res.profile.district}, ${res.profile.state}`);
      }
    } catch (err) {
      if (err.message.includes('Authentication') || err.message.includes('expired')) navigate('/login/farmer');
      else setError(err.message);
    }
  }, [navigate, deliveryAddress]);

  useEffect(() => {
    if (!session?.token) { navigate('/login/farmer'); return; }
    load();
    return connectLiveStream('farmer', () => load(), setLiveState);
  }, [session?.token, navigate, load]);

  const flash = (msg) => { setError(''); setNotice(msg); setTimeout(() => setNotice(''), 5000); };

  const adjustCart = (productId, delta) => {
    setCart((prev) => {
      const next = (prev[productId] || 0) + delta;
      if (next <= 0) {
        const copy = { ...prev };
        delete copy[productId];
        return copy;
      }
      return { ...prev, [productId]: next };
    });
  };

  const cartItems = Object.entries(cart)
    .map(([id, qty]) => {
      const prod = data?.products?.find((p) => p.id === Number(id));
      return prod ? { ...prod, qty } : null;
    })
    .filter(Boolean);

  const subtotal = cartItems.reduce((sum, i) => sum + i.price * i.qty, 0);
  const deliveryFee = subtotal === 0 ? 0 : subtotal >= 1000 ? 0 : 29;

  const placeOrder = async (aiRecommended = false) => {
    if (!cartItems.length) return;
    try {
      const res = await apiRequest('/farmer/orders', {
        method: 'POST',
        portal: 'farmer',
        body: {
          items: cartItems.map((i) => ({ productId: i.id, qty: i.qty })),
          deliveryAddress,
          aiRecommended,
        },
      });
      setCart({});
      flash(`10-Min Order ${res.order.order_code} placed! Your Delivery OTP is ${res.order.delivery_otp}.`);
      await load();
      setTab('track');
    } catch (err) {
      setError(err.message);
    }
  };

  const runAiAdvisor = async (promptText) => {
    const q = (promptText ?? aiQuery).trim();
    if (!q) return;
    setAiLoading(true);
    setError('');
    try {
      const res = await apiRequest('/farmer/ai/advisor', {
        method: 'POST',
        portal: 'farmer',
        body: { query: q },
      });
      setAiResult(res.analysis);
    } catch (err) {
      setError(err.message);
    } finally {
      setAiLoading(false);
    }
  };

  const addAiRecommendedToCart = () => {
    if (!aiResult?.recommendedProducts?.length) return;
    setCart((prev) => {
      const next = { ...prev };
      for (const p of aiResult.recommendedProducts) {
        next[p.id] = (next[p.id] || 0) + 1;
      }
      return next;
    });
    flash('AI-recommended supplies added to your 10-Minute Cart!');
    setTab('store');
  };

  const applyScheme = async (schemeId) => {
    try {
      const res = await apiRequest('/farmer/schemes/apply', {
        method: 'POST',
        portal: 'farmer',
        body: { schemeId },
      });
      flash(`Guided application ${res.application.app_code} started & shared with your Personal Supervisor!`);
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const toggleDoc = async (appId, docName, uploaded) => {
    try {
      await apiRequest(`/farmer/schemes/applications/${appId}/doc`, {
        method: 'PATCH',
        portal: 'farmer',
        body: { docName, uploaded },
      });
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const sendMessage = async (e) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    try {
      await apiRequest('/farmer/messages', { method: 'POST', portal: 'farmer', body: { message: chatText } });
      setChatText('');
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const activeOrders = (data?.orders || []).filter((o) => !['delivered', 'cancelled'].includes(o.status));
  const filteredProducts = (data?.products || []).filter((p) => catFilter === 'all' || p.category === catFilter);

  return (
    <div className="app-shell">
      <TopBar portal="farmer" roleLabel="Farmer App" user={session?.user} liveState={liveState} />
      <main className="container">
        {error && <div className="alert alert-err"><AlertTriangle size={17} /><span>{error}</span></div>}
        {notice && <div className="alert alert-ok"><CheckCircle2 size={17} /><span>{notice}</span></div>}

        {data?.profile && (
          <div className="grid-4" style={{ marginBottom: 20 }}>
            <div className="stat-card">
              <div className="stat-label">Farm Profile</div>
              <div style={{ fontWeight: 800, fontSize: '1.05rem', marginTop: 4 }}>{data.profile.primary_crop}</div>
              <div className="muted">{data.profile.land_acres} Acres • {data.profile.village}, {data.profile.state}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Nearest 10-Min Micro-Hub</div>
              <div style={{ fontWeight: 800, fontSize: '1rem', marginTop: 4, color: '#15803d' }}>{data.profile.hub_name}</div>
              <div className="muted">Avg pack time: {data.profile.avg_pack_sec}s</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Your Personal Supervisor</div>
              <div style={{ fontWeight: 800, fontSize: '1rem', marginTop: 4, color: '#6d28d9' }}>{data.profile.supervisor_name || 'Assigning...'}</div>
              <div className="muted"><Phone size={12} style={{ verticalAlign: 'middle' }} /> {data.profile.supervisor_phone}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">AI-Eligible Schemes</div>
              <div className="stat-value" style={{ color: '#16a34a' }}>{(data.matchedSchemes || []).filter((s) => s.eligible).length}</div>
              <div className="muted">{(data.applications || []).length} active guided application(s)</div>
            </div>
          </div>
        )}

        <div className="tabs">
          <button className={`tab-btn ${tab === 'store' ? 'active' : ''}`} onClick={() => setTab('store')}>
            <ShoppingCart size={16} /> 10-Min Agri Store ({cartItems.reduce((s, i) => s + i.qty, 0)})
          </button>
          <button className={`tab-btn ${tab === 'track' ? 'active' : ''}`} onClick={() => setTab('track')}>
            <Timer size={16} /> Live 10-Min Tracking ({activeOrders.length})
          </button>
          <button className={`tab-btn ${tab === 'ai' ? 'active' : ''}`} onClick={() => setTab('ai')}>
            <BrainCircuit size={16} /> AI Crop Advisor
          </button>
          <button className={`tab-btn ${tab === 'schemes' ? 'active' : ''}`} onClick={() => setTab('schemes')}>
            <UserCheck size={16} /> Govt. Schemes &amp; Personal Supervisor
          </button>
          <button className="btn btn-outline btn-sm" style={{ marginLeft: 'auto' }} onClick={load}><RefreshCw size={14} /> Sync</button>
        </div>

        {/* TAB 1: 10-MIN AGRI STORE */}
        {tab === 'store' && (
          <div className="grid-2" style={{ gridTemplateColumns: '2fr 1fr' }}>
            <div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
                {['all', 'fertilizer', 'pesticide', 'seeds', 'irrigation', 'micronutrient'].map((c) => (
                  <button key={c} className={`btn btn-sm ${catFilter === c ? 'btn-green' : 'btn-outline'}`} onClick={() => setCatFilter(c)}>
                    {c.toUpperCase()}
                  </button>
                ))}
              </div>
              <div className="grid-2">
                {filteredProducts.map((p) => (
                  <div key={p.id} className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 10 }}>
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                        <span className="badge b-delivered">{p.category}</span>
                        <span className="muted" style={{ fontSize: '0.76rem' }}>{p.stock_qty} in stock</span>
                      </div>
                      <h3 style={{ fontSize: '0.98rem', fontWeight: 700 }}>{p.name}</h3>
                      <div className="muted" style={{ fontSize: '0.8rem', margin: '4px 0' }}>{p.unit_label}</div>
                      <p className="muted" style={{ fontSize: '0.8rem' }}>{p.description}</p>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 10, borderTop: '1px solid #e6f0ea' }}>
                      <strong style={{ fontSize: '1.1rem', color: '#15803d' }}>₹{p.price}</strong>
                      {cart[p.id] ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <button className="btn btn-outline btn-sm" onClick={() => adjustCart(p.id, -1)}><Minus size={13} /></button>
                          <strong>{cart[p.id]}</strong>
                          <button className="btn btn-green btn-sm" onClick={() => adjustCart(p.id, 1)}><Plus size={13} /></button>
                        </div>
                      ) : (
                        <button className="btn btn-green btn-sm" onClick={() => adjustCart(p.id, 1)}>+ Add (10-Min)</button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="card" style={{ height: 'fit-content', position: 'sticky', top: 82 }}>
              <div className="card-header">
                <h3 className="card-title"><Timer size={18} color="#16a34a" /> 10-Minute Express Cart</h3>
              </div>
              {cartItems.length === 0 ? (
                <p className="muted">Add fertilizers, seeds, or drip kits — delivered from your micro-hub in under 10 minutes.</p>
              ) : (
                <>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14 }}>
                    {cartItems.map((i) => (
                      <div key={i.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.86rem' }}>
                        <span>{i.qty}× {i.name.split(' ').slice(0, 3).join(' ')}</span>
                        <strong>₹{i.price * i.qty}</strong>
                      </div>
                    ))}
                  </div>
                  <div className="form-group">
                    <label>Farm Drop Address / Field Landmark</label>
                    <input className="input" value={deliveryAddress} onChange={(e) => setDeliveryAddress(e.target.value)} />
                  </div>
                  <div style={{ background: '#f3f7f4', padding: 12, borderRadius: 10, fontSize: '0.86rem', marginBottom: 14 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Subtotal</span><span>₹{subtotal}</span></div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>10-Min EV Delivery</span><span>{deliveryFee === 0 ? 'FREE' : `₹${deliveryFee}`}</span></div>
                    <hr style={{ border: 'none', borderTop: '1px solid #cbd5e1', margin: '6px 0' }} />
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, fontSize: '1rem' }}><span>Total</span><span style={{ color: '#15803d' }}>₹{subtotal + deliveryFee}</span></div>
                  </div>
                  <button className="btn btn-green" style={{ width: '100%' }} onClick={() => placeOrder(Boolean(aiResult))}>
                    Dispatch 10-Min Delivery Now
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: LIVE 10-MIN TRACKING */}
        {tab === 'track' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            {(data?.orders || []).map((o) => (
              <div key={o.id} className="card">
                <div className="card-header">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <strong style={{ fontSize: '1.1rem' }}>{o.order_code}</strong>
                    <span className={`badge b-${o.status}`}>{o.status.replace(/_/g, ' ')}</span>
                    {o.ai_recommended === 1 && <span className="badge b-ai"><Sparkles size={11} /> AI Recommended</span>}
                    <CountdownBadge deadlineTs={o.sla_deadline_ts} status={o.status} deliveredInSec={o.delivered_in_sec} />
                  </div>
                  {o.status !== 'delivered' && (
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: '0.7rem', color: '#5a7064', fontWeight: 700 }}>FARMER DELIVERY OTP</div>
                      <div className="otp-box">{o.delivery_otp}</div>
                    </div>
                  )}
                </div>

                <div className="grid-2">
                  <RuralSupplyMap
                    hubPin={o.hub_lat ? { lat: o.hub_lat, lng: o.hub_lng, label: o.hub_name } : null}
                    farmPin={{ lat: o.farm_lat, lng: o.farm_lng, label: 'Your Farm' }}
                    riderPin={o.rider_lat ? { lat: o.rider_lat, lng: o.rider_lng, label: o.rider_name || 'EV Rider' } : null}
                  />
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div style={{ background: '#f8faf8', padding: 14, borderRadius: 12, border: '1px solid #dbe7df' }}>
                      <div style={{ fontWeight: 700 }}>{o.items_summary}</div>
                      <div className="muted">Total Paid: <strong>₹{o.total_amount}</strong> • Drop: {o.delivery_address}</div>
                      <div className="muted" style={{ marginTop: 6 }}>
                        Micro-Hub: <strong>{o.hub_name}</strong>
                      </div>
                      {o.rider_name ? (
                        <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px solid #dbe7df' }}>
                          <strong>10-Min EV Rider:</strong> {o.rider_name} ({o.rider_vehicle}) • {o.rider_phone}
                        </div>
                      ) : (
                        <div style={{ marginTop: 8, color: '#b45309', fontWeight: 600, fontSize: '0.84rem' }}>
                          Micro-hub packing &amp; assigning nearest EV rider...
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* TAB 3: AI CROP ADVISOR */}
        {tab === 'ai' && (
          <div className="grid-2">
            <div className="card">
              <div className="card-header">
                <h2 className="card-title"><BrainCircuit size={20} color="#7c3aed" /> AgroDash AI Agronomist</h2>
              </div>
              <p className="muted" style={{ marginBottom: 14 }}>
                Describe leaf color, pest damage, irrigation stress, or sowing stage. Our AI diagnoses your crop context and recommends supplies available for 10-minute delivery.
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 14 }}>
                {AI_PRESETS.map((p) => (
                  <button key={p} className="btn btn-outline btn-sm" onClick={() => { setAiQuery(p); runAiAdvisor(p); }}>
                    {p}
                  </button>
                ))}
              </div>
              <div className="form-group">
                <label>Ask the AI Agronomist</label>
                <textarea className="textarea" rows="3" value={aiQuery} onChange={(e) => setAiQuery(e.target.value)} placeholder="e.g., Yellowing cotton leaves and stunted growth after light rain..." />
              </div>
              <button className="btn btn-violet" disabled={aiLoading} onClick={() => runAiAdvisor()}>
                <Sparkles size={15} /> {aiLoading ? 'Analyzing Crop Telemetry...' : 'Run AI Diagnosis'}
              </button>
            </div>

            <div className="card">
              <div className="card-header"><h3 className="card-title"><Sparkles size={18} color="#7c3aed" /> AI Diagnosis &amp; 10-Min Action Plan</h3></div>
              {!aiResult ? (
                <p className="muted">Run a crop query on the left to see AI diagnostics, recommended agri-inputs, and matching government schemes.</p>
              ) : (
                <div>
                  <div className="alert alert-ai">
                    <div>
                      <div style={{ fontWeight: 800, fontSize: '1rem' }}>{aiResult.diagnosisTitle}</div>
                      <div style={{ fontSize: '0.8rem', marginTop: 2 }}>
                        Confidence: <strong>{aiResult.confidence}%</strong> • Severity: <strong>{aiResult.severity}</strong> • Context: {aiResult.cropContext}
                      </div>
                    </div>
                  </div>
                  <p style={{ fontSize: '0.9rem', marginBottom: 12 }}>{aiResult.summary}</p>
                  <strong style={{ fontSize: '0.84rem' }}>Step-by-Step Action Plan:</strong>
                  <ul style={{ paddingLeft: 18, margin: '8px 0 14px', fontSize: '0.86rem' }}>
                    {aiResult.actionPlan.map((step, idx) => <li key={idx} style={{ marginBottom: 5 }}>{step}</li>)}
                  </ul>

                  {aiResult.recommendedProducts?.length > 0 && (
                    <div style={{ background: '#f3f7f4', padding: 12, borderRadius: 10, marginBottom: 12 }}>
                      <div style={{ fontWeight: 700, fontSize: '0.84rem', marginBottom: 6 }}>Recommended 10-Min Supplies:</div>
                      {aiResult.recommendedProducts.map((rp) => (
                        <div key={rp.id} style={{ fontSize: '0.84rem', display: 'flex', justifyContent: 'space-between' }}>
                          <span>• {rp.name}</span>
                          <strong>₹{rp.price}</strong>
                        </div>
                      ))}
                      <button className="btn btn-green btn-sm" style={{ marginTop: 10 }} onClick={addAiRecommendedToCart}>
                        <ShoppingCart size={14} /> Add All to 10-Min Cart
                      </button>
                    </div>
                  )}

                  <div style={{ fontSize: '0.82rem' }}>
                    <strong>Suggested Govt. Schemes:</strong> {aiResult.suggestedSchemeCodes.join(', ')}{' '}
                    <button className="btn btn-outline btn-sm" style={{ marginLeft: 8 }} onClick={() => setTab('schemes')}>Open Scheme Matcher</button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 4: GOVT SCHEMES & PERSONAL SUPERVISOR */}
        {tab === 'schemes' && (
          <div className="grid-2">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div className="card">
                <div className="card-header">
                  <h3 className="card-title"><Sparkles size={18} color="#7c3aed" /> AI-Matched Government Schemes</h3>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {(data?.matchedSchemes || []).map((s) => {
                    const alreadyApplied = (data?.applications || []).some((a) => a.scheme_id === s.id);
                    return (
                      <div key={s.id} style={{ padding: 14, borderRadius: 12, border: '1px solid #dbe7df', background: '#fafdfb' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                          <strong>{s.name} ({s.code})</strong>
                          <span className="badge b-ai">AI Match {s.matchScore}%</span>
                        </div>
                        <div style={{ fontSize: '0.84rem', color: '#15803d', fontWeight: 700, margin: '4px 0' }}>{s.benefit_summary}</div>
                        <div className="muted" style={{ fontSize: '0.8rem', marginBottom: 8 }}>{s.reasons[0]}</div>
                        {alreadyApplied ? (
                          <span className="badge b-approved">Guided Application Active</span>
                        ) : (
                          <button className="btn btn-violet btn-sm" onClick={() => applyScheme(s.id)}>
                            <FileCheck2 size={14} /> Apply with Personal Supervisor
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {/* Guided Applications & Doc Checklist */}
              <div className="card">
                <div className="card-header"><h3 className="card-title"><FileCheck2 size={18} color="#16a34a" /> My Guided Applications</h3></div>
                {(data?.applications || []).map((app) => (
                  <div key={app.id} style={{ padding: 14, borderRadius: 12, border: '1px solid #dbe7df', marginBottom: 12 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                      <strong>{app.app_code} — {app.scheme_name}</strong>
                      <span className={`badge b-${app.status}`}>{app.status.replace(/_/g, ' ')}</span>
                    </div>
                    <div className="muted" style={{ marginBottom: 8 }}>Supervisor: <strong>{app.supervisor_name}</strong> • Est. Benefit: ₹{Number(app.estimated_subsidy_inr).toLocaleString()}</div>
                    <div style={{ fontSize: '0.82rem', background: '#f3f7f4', padding: 10, borderRadius: 8, marginBottom: 10 }}>
                      <strong>Supervisor Note:</strong> {app.supervisor_notes}
                    </div>
                    <div style={{ fontSize: '0.8rem', fontWeight: 700, marginBottom: 6 }}>Document Checklist (Click to Mark Ready/Uploaded):</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {app.docsChecklist.map((d) => (
                        <label key={d.name} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.84rem', cursor: 'pointer' }}>
                          <span>
                            <input type="checkbox" checked={d.uploaded} onChange={(e) => toggleDoc(app.id, d.name, e.target.checked)} style={{ marginRight: 8 }} />
                            {d.name}
                          </span>
                          <span className={`badge ${d.verified ? 'b-approved' : d.uploaded ? 'b-in_review' : 'b-docs_pending'}`}>
                            {d.verified ? 'Verified by Supervisor' : d.uploaded ? 'Uploaded' : 'Pending'}
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              {/* Real-Time Chat with Personal Supervisor */}
              <div className="card">
                <div className="card-header">
                  <h3 className="card-title"><MessageSquare size={18} color="#7c3aed" /> Live Chat with {data?.profile?.supervisor_name}</h3>
                </div>
                <div className="chat-box">
                  {(data?.messages || []).map((m) => (
                    <div key={m.id} className={`chat-bubble ${m.sender_role === 'farmer' ? 'chat-me' : 'chat-them'}`}>
                      <div style={{ fontSize: '0.72rem', opacity: 0.8, fontWeight: 700 }}>{m.sender_name}</div>
                      <div>{m.message}</div>
                    </div>
                  ))}
                </div>
                <form onSubmit={sendMessage} style={{ display: 'flex', gap: 8 }}>
                  <input className="input" value={chatText} onChange={(e) => setChatText(e.target.value)} placeholder="Ask your Personal Supervisor about documents or subsidies..." />
                  <button className="btn btn-violet" type="submit"><Send size={15} /></button>
                </form>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
