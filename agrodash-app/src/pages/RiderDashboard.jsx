import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Bike, CheckCircle2, KeyRound, Navigation, PackageCheck, Power, RefreshCw, Timer } from 'lucide-react';
import { apiRequest, connectLiveStream, getSession } from '../api';
import TopBar from '../components/TopBar';
import CountdownBadge from '../components/CountdownBadge';
import RuralSupplyMap from '../components/RuralSupplyMap';

export default function RiderDashboard() {
  const navigate = useNavigate();
  const session = getSession('rider');
  const [data, setData] = useState(null);
  const [liveState, setLiveState] = useState('live');
  const [otpInputs, setOtpInputs] = useState({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await apiRequest('/rider/dashboard', { portal: 'rider' });
      setData(res);
    } catch (err) {
      if (err.message.includes('Authentication') || err.message.includes('expired')) navigate('/login/rider');
      else setError(err.message);
    }
  }, [navigate]);

  useEffect(() => {
    if (!session?.token) { navigate('/login/rider'); return; }
    load();
    return connectLiveStream('rider', () => load(), setLiveState);
  }, [session?.token, navigate, load]);

  const toggleOnline = async () => {
    await apiRequest('/rider/status', { method: 'PATCH', portal: 'rider', body: { isOnline: !data.profile.is_online } });
    load();
  };

  const claimOrder = async (orderId) => {
    setError('');
    try {
      await apiRequest(`/rider/orders/${orderId}/claim`, { method: 'POST', portal: 'rider' });
      setNotice('10-Min Order claimed! Pack items at the micro-hub and dispatch fast!');
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const advance = async (orderId, status) => {
    setError('');
    try {
      const res = await apiRequest(`/rider/orders/${orderId}/advance`, {
        method: 'POST',
        portal: 'rider',
        body: { status, otp: otpInputs[orderId] },
      });
      setNotice(res.delivered ? `Delivered! Credited ₹${res.payout} ${res.metSla ? '(Includes ₹20 10-Min SLA Bonus!)' : ''}` : `Updated to ${status.replace(/_/g, ' ').toUpperCase()}`);
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const profile = data?.profile;
  const activeOrders = (data?.myOrders || []).filter((o) => !['delivered', 'cancelled'].includes(o.status));
  const slaRate = profile?.total_deliveries ? Math.round((profile.on_time_deliveries / profile.total_deliveries) * 100) : 100;

  return (
    <div className="app-shell">
      <TopBar portal="rider" roleLabel="10-Min Delivery Rider" user={session?.user} liveState={liveState} />
      <main className="container">
        {error && <div className="alert alert-err"><AlertTriangle size={17} /><span>{error}</span></div>}
        {notice && <div className="alert alert-ok"><CheckCircle2 size={17} /><span>{notice}</span></div>}

        {profile && (
          <div className="grid-4" style={{ marginBottom: 20 }}>
            <div className="stat-card">
              <div className="stat-label">Micro-Hub Shift</div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 }}>
                <strong style={{ color: profile.is_online ? '#15803d' : '#64748b' }}>{profile.is_online ? 'ONLINE' : 'OFFLINE'}</strong>
                <button className={`btn btn-sm ${profile.is_online ? 'btn-danger' : 'btn-green'}`} onClick={toggleOnline}>
                  <Power size={13} /> {profile.is_online ? 'Go Offline' : 'Go Online'}
                </button>
              </div>
              <div className="muted" style={{ marginTop: 6 }}>{profile.vehicle_number} • {profile.hub_name}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">10-Min SLA Score</div>
              <div className="stat-value" style={{ color: '#16a34a' }}>{slaRate}%</div>
              <div className="muted">{profile.on_time_deliveries}/{profile.total_deliveries} on-time</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Total Earnings</div>
              <div className="stat-value">₹{Math.round(profile.earnings_total).toLocaleString()}</div>
              <div className="muted">₹45 base + ₹20 10-min bonus</div>
            </div>
            <div className="stat-card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <div className="stat-label">Farmer Rating</div>
                <div className="stat-value" style={{ color: '#d97706' }}>★ {profile.rating}</div>
              </div>
              <button className="btn btn-outline btn-sm" onClick={load}><RefreshCw size={14} /></button>
            </div>
          </div>
        )}

        <div className="grid-2">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <h3 style={{ fontWeight: 800 }}>My Active 10-Min Deliveries ({activeOrders.length})</h3>
            {activeOrders.length === 0 ? (
              <div className="card muted">No active deliveries. Claim a fresh order from the Micro-Hub Queue!</div>
            ) : (
              activeOrders.map((o) => (
                <div key={o.id} className="card" style={{ borderLeft: '4px solid #16a34a' }}>
                  <div className="card-header">
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                      <strong>{o.order_code}</strong>
                      <span className={`badge b-${o.status}`}>{o.status.replace(/_/g, ' ')}</span>
                    </div>
                    <CountdownBadge deadlineTs={o.sla_deadline_ts} status={o.status} />
                  </div>
                  <div style={{ fontSize: '0.88rem', marginBottom: 12 }}>
                    <div><strong>Items:</strong> {o.items_summary}</div>
                    <div><strong>Farmer:</strong> {o.farmer_name} ({o.farmer_phone})</div>
                    <div className="muted">Drop: {o.delivery_address}</div>
                  </div>
                  {profile && (
                    <div style={{ marginBottom: 12 }}>
                      <RuralSupplyMap
                        hubPin={profile.hub_lat ? { lat: profile.hub_lat, lng: profile.hub_lng, label: profile.hub_name } : null}
                        farmPin={{ lat: o.farm_lat, lng: o.farm_lng, label: o.farmer_name }}
                        riderPin={{ lat: profile.current_lat, lng: profile.current_lng, label: 'You (EV)' }}
                      />
                    </div>
                  )}
                  {o.status === 'packing' && (
                    <button className="btn btn-green" style={{ width: '100%' }} onClick={() => advance(o.id, 'out_for_delivery')}>
                      <Navigation size={15} /> Packed — Start 10-Min Delivery Run
                    </button>
                  )}
                  {o.status === 'out_for_delivery' && (
                    <button className="btn btn-amber" style={{ width: '100%' }} onClick={() => advance(o.id, 'arrived')}>
                      <Bike size={15} /> Mark Arrived at Farm Drop
                    </button>
                  )}
                  {o.status === 'arrived' && (
                    <div style={{ display: 'flex', gap: 8 }}>
                      <input
                        className="input"
                        placeholder={`Farmer 4-digit OTP (hint: ${o.delivery_otp})`}
                        value={otpInputs[o.id] || ''}
                        onChange={(e) => setOtpInputs({ ...otpInputs, [o.id]: e.target.value })}
                      />
                      <button className="btn btn-green" onClick={() => advance(o.id, 'delivered')}>
                        <KeyRound size={15} /> Verify &amp; Deliver
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <h3 style={{ fontWeight: 800 }}>Open 10-Min Micro-Hub Queue ({data?.openQueue?.length || 0})</h3>
            {(data?.openQueue || []).length === 0 ? (
              <div className="card muted">All 10-minute supply orders are currently assigned!</div>
            ) : (
              data.openQueue.map((o) => (
                <div key={o.id} className="card" style={{ borderLeft: '4px solid #d97706' }}>
                  <div className="card-header">
                    <strong>{o.order_code} • ₹{o.total_amount}</strong>
                    <CountdownBadge deadlineTs={o.sla_deadline_ts} status={o.status} />
                  </div>
                  <div style={{ fontSize: '0.86rem', marginBottom: 12 }}>
                    <div><strong>{o.items_summary}</strong></div>
                    <div className="muted">Hub: {o.hub_name} → {o.delivery_address}</div>
                  </div>
                  <button className="btn btn-amber btn-sm" onClick={() => claimOrder(o.id)}>
                    <PackageCheck size={14} /> Claim &amp; Start 2-Min Packing
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
