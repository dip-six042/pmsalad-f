import React, { useState, useEffect } from 'react';

export default function LoadingPhases({ phases = [], active = false }) {
  const [currentPhase, setCurrentPhase] = useState(0);

  useEffect(() => {
    if (!active) { setCurrentPhase(0); return; }
    const interval = setInterval(() => {
      setCurrentPhase((p) => (p < phases.length - 1 ? p + 1 : p));
    }, 2200);
    return () => clearInterval(interval);
  }, [active, phases.length]);

  if (!active || phases.length === 0) return null;

  return (
    <div className="card flex flex-col items-center py-8 gap-4">
      <div className="flex gap-1.5 items-end h-6">
        {[...Array(5)].map((_, i) => (
          <div key={i} className="waveform-bar w-1 bg-dos-accent rounded-full" style={{ minHeight: 4 }} />
        ))}
      </div>
      <div className="flex flex-col items-center gap-2">
        {phases.map((phase, i) => (
          <div
            key={i}
            className={`text-sm transition-all duration-500 ${
              i < currentPhase ? 'text-dos-success' : i === currentPhase ? 'text-dos-accent font-medium' : 'text-dos-muted/40'
            }`}
          >
            {i < currentPhase ? '✓ ' : i === currentPhase ? '→ ' : '  '}
            {phase}
          </div>
        ))}
      </div>
    </div>
  );
}
