import React from 'react';

const LAT_MIN = 17.5;
const LAT_MAX = 20.4;
const LNG_MIN = 73.6;
const LNG_MAX = 80.2;
const W = 620;
const H = 260;

function toXY(lat, lng) {
  return {
    x: Math.max(20, Math.min(W - 20, ((lng - LNG_MIN) / (LNG_MAX - LNG_MIN)) * W)),
    y: Math.max(20, Math.min(H - 20, H - ((lat - LAT_MIN) / (LAT_MAX - LAT_MIN)) * H)),
  };
}

export default function RuralSupplyMap({ hubPin, farmPin, riderPin }) {
  const hXY = hubPin ? toXY(hubPin.lat, hubPin.lng) : null;
  const fXY = farmPin ? toXY(farmPin.lat, farmPin.lng) : null;
  const rXY = riderPin ? toXY(riderPin.lat, riderPin.lng) : null;

  return (
    <div style={{ borderRadius: 12, overflow: 'hidden', border: '1px solid #14532d', background: '#052e16' }}>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 220, display: 'block' }}>
        <defs>
          <pattern id="agroGrid" width="36" height="36" patternUnits="userSpaceOnUse">
            <path d="M 36 0 L 0 0 0 36" fill="none" stroke="rgba(134,239,172,0.12)" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width={W} height={H} fill="#052e16" />
        <rect width={W} height={H} fill="url(#agroGrid)" />

        {/* Rural corridor roads */}
        <path d="M 40 210 Q 220 150 380 130 T 585 60" fill="none" stroke="#14532d" strokeWidth="6" strokeLinecap="round" />
        <path d="M 80 45 Q 240 120 410 185 T 570 225" fill="none" stroke="#14532d" strokeWidth="4.5" strokeLinecap="round" />

        {hXY && fXY && (
          <line x1={hXY.x} y1={hXY.y} x2={fXY.x} y2={fXY.y} stroke="#4ade80" strokeWidth="2" strokeDasharray="5 5" opacity="0.55" />
        )}
        {rXY && fXY && (
          <line x1={rXY.x} y1={rXY.y} x2={fXY.x} y2={fXY.y} stroke="#fde047" strokeWidth="2.5" strokeDasharray="4 4" />
        )}

        {hXY && (
          <g transform={`translate(${hXY.x}, ${hXY.y})`}>
            <rect x="-7" y="-7" width="14" height="14" rx="3" fill="#22c55e" stroke="#fff" strokeWidth="1.5" />
            <text x="11" y="4" fill="#bbf7d0" fontSize="10" fontWeight="700">{hubPin.label || 'Micro-Hub'}</text>
          </g>
        )}
        {fXY && (
          <g transform={`translate(${fXY.x}, ${fXY.y})`}>
            <circle r="13" fill="rgba(251,146,60,0.25)" />
            <circle r="6.5" fill="#fb923c" stroke="#fff" strokeWidth="2" />
            <text x="10" y="4" fill="#fed7aa" fontSize="10.5" fontWeight="800">{farmPin.label || 'Farm Drop'}</text>
          </g>
        )}
        {rXY && (
          <g transform={`translate(${rXY.x}, ${rXY.y})`}>
            <circle r="13" fill="rgba(250,204,21,0.28)" />
            <circle r="7" fill="#facc15" stroke="#052e16" strokeWidth="2" />
            <text x="10" y="-6" fill="#fef08a" fontSize="10" fontWeight="800">{riderPin.label || '10-Min EV Rider'}</text>
          </g>
        )}
      </svg>
      <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', padding: '8px 12px', background: '#042312', color: '#bbf7d0', fontSize: '0.75rem' }}>
        <span><strong style={{ color: '#22c55e' }}>■</strong> Agri Micro-Hub</span>
        <span><strong style={{ color: '#facc15' }}>●</strong> 10-Min EV Rider (Live GPS)</span>
        <span><strong style={{ color: '#fb923c' }}>●</strong> Farmer Field Drop</span>
      </div>
    </div>
  );
}
