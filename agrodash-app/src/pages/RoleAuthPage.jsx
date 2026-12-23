import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Bike, CheckCircle2, KeyRound, Sprout, UserCheck } from 'lucide-react';
import { apiRequest, setSession } from '../api';

const META = {
  farmer: {
    title: 'Farmer Portal',
    subtitle: '10-minute agri-supply delivery, AI Agronomist & guided government schemes',
    icon: Sprout,
    accent: 'linear-gradient(135deg, #16a34a, #15803d)',
    btnClass: 'btn-green',
    demos: [
      { label: 'Demo 1: Ramesh Naidu (Warangal • 4.5 ac)', email: 'farmer@agrodash.app', pass: 'Agro@123' },
      { label: 'Demo 2: Lakshmi Devi (Nashik • 2.8 ac)', email: 'lakshmi@agrodash.app', pass: 'Agro@123' },
    ],
    path: '/farmer',
  },
  supervisor: {
    title: 'Personal Supervisor Portal',
    subtitle: 'Guide farmers through AI-matched government schemes & document verification',
    icon: UserCheck,
    accent: 'linear-gradient(135deg, #7c3aed, #6d28d9)',
    btnClass: 'btn-violet',
    demos: [
      { label: 'Demo 1: Dr. Sneha Patil (PM-KUSUM Case)', email: 'supervisor@agrodash.app', pass: 'Agro@123' },
      { label: 'Demo 2: Raghavendra Rao (PMFBY Case)', email: 'raghav.sup@agrodash.app', pass: 'Agro@123' },
    ],
    path: '/supervisor',
  },
  rider: {
    title: '10-Min Delivery Rider Portal',
    subtitle: 'Pack micro-hub supplies & complete 10-minute farm deliveries',
    icon: Bike,
    accent: 'linear-gradient(135deg, #d97706, #b45309)',
    btnClass: 'btn-amber',
    demos: [
      { label: 'Demo 1: Ravi Kumar (Warangal Micro-Hub)', email: 'rider@agrodash.app', pass: 'Agro@123' },
      { label: 'Demo 2: Mahesh Goud (Nashik Micro-Hub)', email: 'mahesh.rider@agrodash.app', pass: 'Agro@123' },
    ],
    path: '/rider',
  },
};

export default function RoleAuthPage({ portal }) {
  const m = META[portal];
  const Icon = m.icon;
  const navigate = useNavigate();

  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [village, setVillage] = useState('');
  const [state, setState] = useState('Telangana');
  const [landAcres, setLandAcres] = useState(3.5);
  const [primaryCrop, setPrimaryCrop] = useState('Cotton & Paddy');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [error, setError] = useState('');
  const [okMsg, setOkMsg] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setOkMsg('');
    setLoading(true);
    try {
      if (mode === 'login') {
        const res = await apiRequest('/auth/login', { method: 'POST', body: { email, password, portal } });
        setSession(portal, { token: res.token, user: res.user });
        navigate(m.path);
      } else {
        const res = await apiRequest('/auth/register', {
          method: 'POST',
          body: { name, email, phone, password, role: portal, village, state, landAcres, primaryCrop, vehicleNumber },
        });
        if (res.pendingApproval) {
          setOkMsg(res.message);
          setMode('login');
        } else {
          setSession(portal, { token: res.token, user: res.user });
          navigate(m.path);
        }
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-wrapper">
      <div className="auth-card">
        <Link to="/" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.84rem', color: '#5a7064', marginBottom: 16 }}>
          <ArrowLeft size={15} /> Back to AgroDash Portals
        </Link>

        <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 18 }}>
          <div className="portal-icon-box" style={{ background: m.accent, marginBottom: 0, width: 48, height: 48 }}>
            <Icon size={24} />
          </div>
          <div>
            <h1 style={{ fontSize: '1.3rem', fontWeight: 800 }}>{m.title}</h1>
            <p className="muted" style={{ fontSize: '0.8rem' }}>{m.subtitle}</p>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 16, background: '#edf3ef', padding: 4, borderRadius: 10 }}>
          <button type="button" className={`btn btn-sm ${mode === 'login' ? m.btnClass : ''}`} style={mode !== 'login' ? { background: 'transparent', color: '#335240' } : undefined} onClick={() => setMode('login')}>
            Sign In
          </button>
          <button type="button" className={`btn btn-sm ${mode === 'register' ? m.btnClass : ''}`} style={mode !== 'register' ? { background: 'transparent', color: '#335240' } : undefined} onClick={() => setMode('register')}>
            {portal === 'farmer' ? 'New Farmer Sign Up' : 'Apply as Partner'}
          </button>
        </div>

        {error && <div className="alert alert-err"><AlertCircle size={17} style={{ flexShrink: 0 }} /><span>{error}</span></div>}
        {okMsg && <div className="alert alert-ok"><CheckCircle2 size={17} style={{ flexShrink: 0 }} /><span>{okMsg}</span></div>}

        <form onSubmit={handleSubmit}>
          {mode === 'register' && (
            <>
              <div className="form-group">
                <label>Full Name</label>
                <input className="input" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Enter full name" />
              </div>
              <div className="form-group">
                <label>Phone Number</label>
                <input className="input" required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91-98000-00000" />
              </div>
            </>
          )}
          <div className="form-group">
            <label>Email Address</label>
            <input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder={m.demos[0].email} />
          </div>
          <div className="form-group">
            <label>Password</label>
            <input className="input" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter password" />
          </div>

          {mode === 'register' && portal === 'farmer' && (
            <>
              <div className="grid-2" style={{ gap: 10 }}>
                <div className="form-group">
                  <label>Village</label>
                  <input className="input" value={village} onChange={(e) => setVillage(e.target.value)} placeholder="Village name" />
                </div>
                <div className="form-group">
                  <label>Land Area (Acres)</label>
                  <input className="input" type="number" step="0.5" value={landAcres} onChange={(e) => setLandAcres(e.target.value)} />
                </div>
              </div>
              <div className="grid-2" style={{ gap: 10 }}>
                <div className="form-group">
                  <label>Primary Crop</label>
                  <input className="input" value={primaryCrop} onChange={(e) => setPrimaryCrop(e.target.value)} />
                </div>
                <div className="form-group">
                  <label>State</label>
                  <input className="input" value={state} onChange={(e) => setState(e.target.value)} />
                </div>
              </div>
            </>
          )}

          {mode === 'register' && portal === 'rider' && (
            <div className="form-group">
              <label>EV Delivery Vehicle Number</label>
              <input className="input" required value={vehicleNumber} onChange={(e) => setVehicleNumber(e.target.value)} placeholder="TS-09-AD-4410" />
            </div>
          )}

          <button type="submit" disabled={loading} className={`btn ${m.btnClass}`} style={{ width: '100%' }}>
            {loading ? 'Authenticating...' : mode === 'login' ? `Sign In to ${m.title}` : 'Submit Registration'}
          </button>
        </form>

        <div className="demo-box">
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
            <KeyRound size={14} /> <strong>2 Live Demo Accounts (Password: Agro@123)</strong>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {m.demos.map((d) => (
              <button
                key={d.email}
                type="button"
                onClick={() => { setMode('login'); setEmail(d.email); setPassword(d.pass); setError(''); }}
                className="btn btn-outline btn-sm"
                style={{ justifyContent: 'space-between', width: '100%', textAlign: 'left' }}
              >
                <span>{d.label}</span>
                <span style={{ fontFamily: 'monospace', fontSize: '0.74rem', color: '#475569' }}>{d.email}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
