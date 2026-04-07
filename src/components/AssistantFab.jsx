import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';

export default function AssistantFab() {
  const navigate = useNavigate();
  const { drawerTaskId } = useApp();

  if (drawerTaskId) return null;

  const handleClick = () => {
    const ts = Date.now();
    navigate(`/intelligence/assistant?newSession=${ts}`);
  };

  return (
    <div className="fixed right-11 bottom-8 z-[60] flex flex-col items-center gap-2">
      <button
        type="button"
        onClick={handleClick}
        aria-label="Open AI Assistant (new session)"
        className="assistant-fab w-14 h-14 rounded-full bg-white/70 backdrop-blur border border-dos-border shadow-lg flex items-center justify-center hover:scale-[1.03] transition-transform overflow-hidden"
      >
        <img
          src="/ais.png"
          alt="AI Assistant"
          className="w-full h-full select-none pointer-events-none object-cover object-[35%_50%] scale-[1.35]"
        />
      </button>

      <div className="assistant-fab-label pointer-events-none text-[11px] text-dos-muted bg-white/70 backdrop-blur border border-dos-border px-3 py-1 rounded-full">
        Can I assist you?
      </div>
    </div>
  );
}

