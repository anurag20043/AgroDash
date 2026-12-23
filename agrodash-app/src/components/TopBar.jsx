import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeftRight, LogOut, Server, Sprout } from 'lucide-react';
import { clearSession, subscribeNodeInfo } from '../api';

export default function TopBar({ portal, roleLabel, user, liveState = 'live' }) {
  const navigate = useNavigate();
  const [nodeInfo, setNodeInfo] = useState({ node: null, strategy: null });
  useEffect(() => subscribeNodeInfo(setNodeInfo), []);

  return (
    <header className="topbar">
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <Link to="/" className="brand">
          <div className="brand-icon"><Sprout size={20} /></div>
          <span>AgroDash</span>
        </Link>
        <span className="role-pill">{roleLabel}</span>
      </div>

      <div className="topbar-right">
        <div className="node-badge" title="Real-time SSE stream via AgroDash Cloud Gateway">
          <span className="live-dot" style={{ background: liveState === 'live' ? '#22c55e' : '#f59e0b' }} />
          <strong>{liveState === 'live' ? 'LIVE' : 'SYNCING'}</strong>
          {nodeInfo.node && (
            <>
              <Server size={12} style={{ marginLeft: 3 }} />
              <span>{nodeInfo.node}</span>
            </>
          )}
        </div>
        {user && <span style={{ fontSize: '0.86rem', color: '#dcfce7', fontWeight: 600 }}>{user.name}</span>}
        <Link to="/" className="btn btn-ghost-dark btn-sm"><ArrowLeftRight size={14} /> Switch Portal</Link>
        {user && (
          <button
            className="btn btn-ghost-dark btn-sm"
            onClick={() => { clearSession(portal); navigate(`/login/${portal}`); }}
          >
            <LogOut size={14} /> Logout
          </button>
        )}
      </div>
    </header>
  );
}
