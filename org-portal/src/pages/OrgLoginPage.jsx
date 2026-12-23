import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { orgApi, setOrgSession } from '../api';

export default function OrgLoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await orgApi('/auth/login', { method: 'POST', body: { email, password, portal: 'org' } });
      setOrgSession({ token: res.token, user: res.user });
      navigate('/');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="org-auth-shell">
      <div className="org-auth-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 18 }}>
          <div className="brand-mark"><ShieldCheck size={22} /></div>
          <div>
            <div style={{ fontSize: '0.72rem', fontWeight: 800, letterSpacing: '0.08em', color: '#86efac', textTransform: 'uppercase' }}>
              Internal Organisation Website
            </div>
            <h1 style={{ fontSize: '1.35rem', fontWeight: 800 }}>AgroDash Command</h1>
          </div>
        </div>

        <div style={{ background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.3)', borderRadius: 10, padding: '10px 12px', fontSize: '0.8rem', color: '#bbf7d0', marginBottom: 16, display: 'flex', gap: 8, alignItems: 'center' }}>
          <Lock size={15} style={{ flexShrink: 0 }} />
          <span>Strictly for AgroDash Organisation Admins &amp; Ops. Public signup is disabled.</span>
        </div>

        {error && <div className="alert alert-err"><AlertTriangle size={17} style={{ flexShrink: 0 }} /><span>{error}</span></div>}

        <form onSubmit={submit}>
          <div className="form-group">
            <label>Organisation Email</label>
            <input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="admin@agrodash.org" />
          </div>
          <div className="form-group">
            <label>Password</label>
            <input className="input" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter password" />
          </div>
          <button type="submit" disabled={loading} className="btn btn-green" style={{ width: '100%', marginTop: 4 }}>
            {loading ? 'Verifying...' : 'Sign In to AgroDash Command'}
          </button>
        </form>

        <div style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid #1b3d2d' }}>
          <div style={{ fontSize: '0.77rem', fontWeight: 700, color: '#86b09c', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
            <KeyRound size={14} /> 2 Demo Organisation Staff Accounts (Password: Admin@123)
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <button type="button" className="btn btn-outline btn-sm" style={{ justifyContent: 'space-between' }} onClick={() => { setEmail('admin@agrodash.org'); setPassword('Admin@123'); setError(''); }}>
              <span><strong>Super Admin</strong> (Kavita Reddy)</span>
              <span style={{ fontFamily: 'monospace', color: '#86efac' }}>admin@agrodash.org</span>
            </button>
            <button type="button" className="btn btn-outline btn-sm" style={{ justifyContent: 'space-between' }} onClick={() => { setEmail('ops@agrodash.org'); setPassword('Admin@123'); setError(''); }}>
              <span><strong>Operations Lead</strong> (Manoj Kulkarni)</span>
              <span style={{ fontFamily: 'monospace', color: '#7dd3fc' }}>ops@agrodash.org</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
