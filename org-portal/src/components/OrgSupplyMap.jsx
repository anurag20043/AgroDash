import React from 'react';

const LAT_MIN = 17.5;
const LAT_MAX = 20.4;
const LNG_MIN = 73.6;
const LNG_MAX = 80.2;
const W = 700;
const H = 310;

function toXY(lat, lng) {
  return {
    x: Math.max(20, Math.min(W - 20, ((lng - LNG_MIN) / (LNG_MAX - LNG_MIN)) * W)),
    y: Math.max(20, Math.min(H - 20, H - ((lat - LAT_MIN) / (LAT_MAX - LAT_MIN)) * H)),
  };
}

export default function OrgSupplyMap({ hubs = [], riders = [], activeOrders = [] }) {
  return (
    <div style={{ borderRadius: 12, overflow: 'hidden', border: '1px solid #1b3d2d', background: '#04100a' }}>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 280, display: 'block' }}>
        <defs>
          <pattern id="orgAgroGrid" width="36" height="36" patternUnits="userSpaceOnUse">
            <path d="M 36 0 L 0 0 0 36" fill="none" stroke="rgba(134,239,172,0.09)" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width={W} height={H} fill="#04100a" />
        <rect width={W} height={H} fill="url(#orgAgroGrid)" />

        <path d="M 50 250 Q 240 180 400 155 T 650 65" fill="none" stroke="#133322" strokeWidth="7" strokeLinecap="round" />
        <path d="M 90 50 Q 260 140 420 205 T 625 270" fill="none" stroke="#133322" strokeWidth="5" strokeLinecap="round" />

        {hubs.map((h) => {
          const { x, y } = toXY(h.lat, h.lng);
          return (
            <g key={`h-${h.id}`} transform={`translate(${x}, ${y})`}>
              <rect x="-7" y="-7" width="14" height="14" rx="3" fill="#22c55e" stroke="#04100a" strokeWidth="2" />
              <text x="11" y="4" fill="#bbf7d0" fontSize="10" fontWeight="700">{h.name.split(' ').slice(0, 2).join(' ')}</text>
            </g>
          );
        })}

        {riders.map((r) => {
          const { x, y } = toXY(r.current_lat, r.current_lng);
          return (
            <g key={`r-${r.user_id || r.id}`} transform={`translate(${x}, ${y})`}>
              <circle r="11" fill={r.is_online ? 'rgba(250,204,21,0.24)' : 'rgba(148,163,184,0.15)'} />
              <circle r="6" fill={r.is_online ? '#facc15' : '#64748b'} stroke="#04100a" strokeWidth="1.6" />
              <text x="10" y="-6" fill="#fef08a" fontSize="9.5" fontWeight="700">{r.vehicle_number}</text>
            </g>
          );
        })}

        {activeOrders.map((o) => {
          const { x, y } = toXY(o.farm_lat, o.farm_lng);
          return (
            <g key={`o-${o.id}`} transform={`translate(${x}, ${y})`}>
              <circle r="14" fill="rgba(251,146,60,0.28)" />
              <circle r="6.5" fill="#fb923c" stroke="#fff" strokeWidth="1.6" />
              <text x="10" y="13" fill="#fed7aa" fontSize="10" fontWeight="800">{o.order_code} (10m)</text>
            </g>
          );
        })}
      </svg>
      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', padding: '9px 14px', fontSize: '0.75rem', color: '#86b09c', background: '#081810', borderTop: '1px solid #1b3d2d' }}>
        <span><strong style={{ color: '#22c55e' }}>■</strong> Agri Micro-Hub ({hubs.length})</span>
        <span><strong style={{ color: '#facc15' }}>●</strong> 10-Min EV Rider ({riders.filter((r) => r.is_online).length}/{riders.length})</span>
        <span><strong style={{ color: '#fb923c' }}>●</strong> Active 10-Min Farm Drop ({activeOrders.length})</span>
      </div>
    </div>
  );
}
