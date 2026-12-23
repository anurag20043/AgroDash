import React, { useEffect, useState } from 'react';
import { Timer } from 'lucide-react';

export default function CountdownBadge({ deadlineTs, status, deliveredInSec }) {
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (status === 'delivered' || status === 'cancelled') return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [status]);

  if (status === 'delivered') {
    const mins = deliveredInSec ? `${Math.floor(deliveredInSec / 60)}m ${deliveredInSec % 60}s` : '≤10m';
    return (
      <span className="sla-clock" style={{ background: '#dcfce7', color: '#15803d' }}>
        <Timer size={14} /> Delivered in {mins}
      </span>
    );
  }
  if (status === 'cancelled') return null;

  const remSec = Math.max(0, Math.floor((Number(deadlineTs) - now) / 1000));
  const mm = String(Math.floor(remSec / 60)).padStart(2, '0');
  const ss = String(remSec % 60).padStart(2, '0');
  const urgent = remSec < 180;

  return (
    <span
      className="sla-clock"
      style={{
        background: remSec === 0 ? '#fee2e2' : urgent ? '#ffedd5' : '#dcfce7',
        color: remSec === 0 ? '#b91c1c' : urgent ? '#c2410c' : '#15803d',
      }}
    >
      <Timer size={14} /> 10-Min SLA: {remSec === 0 ? 'ARRIVING NOW' : `${mm}:${ss}`}
    </span>
  );
}
