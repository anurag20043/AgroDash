import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, FileCheck2, MessageSquare, RefreshCw, Send, UserCheck, Users } from 'lucide-react';
import { apiRequest, connectLiveStream, getSession } from '../api';
import TopBar from '../components/TopBar';

export default function SupervisorDashboard() {
  const navigate = useNavigate();
  const session = getSession('supervisor');
  const [data, setData] = useState(null);
  const [liveState, setLiveState] = useState('live');
  const [selectedFarmerId, setSelectedFarmerId] = useState(null);
  const [noteDrafts, setNoteDrafts] = useState({});
  const [chatText, setChatText] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await apiRequest('/supervisor/dashboard', { portal: 'supervisor' });
      setData(res);
      if (!selectedFarmerId && res.farmers?.length) {
        setSelectedFarmerId(res.farmers[0].id);
      }
    } catch (err) {
      if (err.message.includes('Authentication') || err.message.includes('expired')) navigate('/login/supervisor');
      else setError(err.message);
    }
  }, [navigate, selectedFarmerId]);

  useEffect(() => {
    if (!session?.token) { navigate('/login/supervisor'); return; }
    load();
    return connectLiveStream('supervisor', () => load(), setLiveState);
  }, [session?.token, navigate, load]);

  const updateApp = async (app, patch) => {
    setError('');
    try {
      await apiRequest(`/supervisor/applications/${app.id}`, {
        method: 'PATCH',
        portal: 'supervisor',
        body: {
          status: patch.status ?? app.status,
          supervisorNotes: patch.supervisorNotes ?? (noteDrafts[app.id] ?? app.supervisor_notes),
          docsChecklist: patch.docsChecklist ?? app.docsChecklist,
        },
      });
      setNotice(`Updated guided application ${app.app_code}!`);
      setTimeout(() => setNotice(''), 4000);
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const toggleDocVerified = (app, docName) => {
    const nextDocs = app.docsChecklist.map((d) =>
      d.name === docName ? { ...d, uploaded: true, verified: !d.verified } : d
    );
    updateApp(app, { docsChecklist: nextDocs });
  };

  const sendMsg = async (e) => {
    e.preventDefault();
    if (!selectedFarmerId || !chatText.trim()) return;
    try {
      await apiRequest('/supervisor/messages', {
        method: 'POST',
        portal: 'supervisor',
        body: { farmerId: selectedFarmerId, message: chatText },
      });
      setChatText('');
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const farmerMessages = (data?.messages || []).filter((m) => m.farmer_id === selectedFarmerId);

  return (
    <div className="app-shell">
      <TopBar portal="supervisor" roleLabel="Personal Supervisor Portal" user={session?.user} liveState={liveState} />
      <main className="container">
        {error && <div className="alert alert-err"><AlertTriangle size={17} /><span>{error}</span></div>}
        {notice && <div className="alert alert-ok"><CheckCircle2 size={17} /><span>{notice}</span></div>}

        <div className="grid-3" style={{ marginBottom: 20 }}>
          <div className="stat-card">
            <div className="stat-label">Assigned Farmers</div>
            <div className="stat-value" style={{ color: '#7c3aed' }}>{data?.farmers?.length || 0}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Active Scheme Cases</div>
            <div className="stat-value" style={{ color: '#16a34a' }}>{data?.applications?.length || 0}</div>
          </div>
          <div className="stat-card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <div className="stat-label">Subsidy Pipeline Guided</div>
              <div className="stat-value">₹{(data?.applications || []).reduce((s, a) => s + Number(a.estimated_subsidy_inr || 0), 0).toLocaleString()}</div>
            </div>
            <button className="btn btn-outline btn-sm" onClick={load}><RefreshCw size={14} /></button>
          </div>
        </div>

        <div className="grid-2">
          {/* Guided Scheme Applications Queue */}
          <div className="card">
            <div className="card-header">
              <h2 className="card-title"><FileCheck2 size={19} color="#7c3aed" /> Farmer Government Scheme Applications</h2>
            </div>
            {(data?.applications || []).length === 0 ? (
              <p className="muted">No scheme applications assigned yet.</p>
            ) : (
              (data?.applications || []).map((app) => (
                <div key={app.id} style={{ padding: 15, borderRadius: 12, border: '1px solid #dbe7df', marginBottom: 14, background: '#fafdfb' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
                    <strong>{app.app_code} — {app.scheme_name}</strong>
                    <span className={`badge b-${app.status}`}>{app.status.replace(/_/g, ' ')}</span>
                  </div>
                  <div className="muted" style={{ marginBottom: 8 }}>
                    Farmer: <strong>{app.farmer_name}</strong> ({app.farmer_phone}) • {app.land_acres} ac {app.primary_crop} • AI Match <strong>{app.ai_match_score}%</strong>
                  </div>

                  <div style={{ fontSize: '0.8rem', fontWeight: 700, marginBottom: 6 }}>Verify Farmer Documents:</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 10 }}>
                    {app.docsChecklist.map((d) => (
                      <label key={d.name} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.84rem', cursor: 'pointer' }}>
                        <span>
                          <input type="checkbox" checked={d.verified} onChange={() => toggleDocVerified(app, d.name)} style={{ marginRight: 8 }} />
                          {d.name}
                        </span>
                        <span className={`badge ${d.verified ? 'b-approved' : d.uploaded ? 'b-in_review' : 'b-docs_pending'}`}>
                          {d.verified ? 'Verified' : d.uploaded ? 'Farmer Uploaded' : 'Missing'}
                        </span>
                      </label>
                    ))}
                  </div>

                  <div className="form-group">
                    <label>Guidance Note to Farmer</label>
                    <input
                      className="input"
                      value={noteDrafts[app.id] ?? app.supervisor_notes}
                      onChange={(e) => setNoteDrafts({ ...noteDrafts, [app.id]: e.target.value })}
                    />
                  </div>

                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button className="btn btn-outline btn-sm" onClick={() => updateApp(app, { status: 'docs_verified' })}>Mark Docs Verified</button>
                    <button className="btn btn-violet btn-sm" onClick={() => updateApp(app, { status: 'submitted_portal' })}>Submit to Govt Portal</button>
                    <button className="btn btn-green btn-sm" onClick={() => updateApp(app, { status: 'approved' })}>Mark Approved</button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Assigned Farmers + Real-Time Live Support Chat */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div className="card">
              <div className="card-header"><h3 className="card-title"><Users size={18} color="#16a34a" /> Your Assigned Farmers</h3></div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {(data?.farmers || []).map((f) => (
                  <div
                    key={f.id}
                    onClick={() => setSelectedFarmerId(f.id)}
                    style={{
                      padding: 12, borderRadius: 10, cursor: 'pointer',
                      border: selectedFarmerId === f.id ? '2px solid #7c3aed' : '1px solid #dbe7df',
                      background: selectedFarmerId === f.id ? '#f5f3ff' : '#fff',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <strong>{f.name}</strong>
                      <span className="muted">{f.village}, {f.state}</span>
                    </div>
                    <div className="muted" style={{ fontSize: '0.8rem' }}>
                      {f.land_acres} acres • {f.primary_crop} • {f.irrigation_type} • Top AI Match: <strong>{f.topSchemes?.[0]?.code} ({f.topSchemes?.[0]?.matchScore}%)</strong>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="card">
              <div className="card-header">
                <h3 className="card-title">
                  <MessageSquare size={18} color="#7c3aed" /> Live Farmer Guidance Chat
                </h3>
              </div>
              <div className="chat-box">
                {farmerMessages.map((m) => (
                  <div key={m.id} className={`chat-bubble ${m.sender_role === 'supervisor' ? 'chat-me' : 'chat-them'}`}>
                    <div style={{ fontSize: '0.72rem', opacity: 0.85, fontWeight: 700 }}>{m.sender_name}</div>
                    <div>{m.message}</div>
                  </div>
                ))}
              </div>
              <form onSubmit={sendMsg} style={{ display: 'flex', gap: 8 }}>
                <input className="input" value={chatText} onChange={(e) => setChatText(e.target.value)} placeholder="Send scheme guidance or document instructions..." />
                <button className="btn btn-violet" type="submit"><Send size={15} /></button>
              </form>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
