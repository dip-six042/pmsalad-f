import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';

function useTransparentCarrot(src) {
  const [dataUrl, setDataUrl] = useState(null);
  useEffect(() => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const id = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const d = id.data;
      // Flood-fill from all four corners to mark background pixels
      const visited = new Uint8Array(canvas.width * canvas.height);
      const queue = [];
      const w = canvas.width, h = canvas.height;
      function enqueue(x, y) {
        if (x < 0 || y < 0 || x >= w || y >= h) return;
        const idx = y * w + x;
        if (visited[idx]) return;
        const pi = idx * 4;
        if (d[pi] > 230 && d[pi + 1] > 230 && d[pi + 2] > 230) {
          visited[idx] = 1;
          queue.push(x, y);
        }
      }
      enqueue(0, 0); enqueue(w - 1, 0); enqueue(0, h - 1); enqueue(w - 1, h - 1);
      let qi = 0;
      while (qi < queue.length) {
        const x = queue[qi++], y = queue[qi++];
        enqueue(x + 1, y); enqueue(x - 1, y); enqueue(x, y + 1); enqueue(x, y - 1);
      }
      for (let i = 0; i < canvas.width * canvas.height; i++) {
        if (visited[i]) d[i * 4 + 3] = 0;
      }
      ctx.putImageData(id, 0, 0);
      setDataUrl(canvas.toDataURL('image/png'));
    };
    img.src = src;
  }, [src]);
  return dataUrl;
}

export default function AssistantFab() {
  const navigate = useNavigate();
  const { drawerTaskId } = useApp();
  const transparentSrc = useTransparentCarrot('/ais.png');

  if (drawerTaskId) return null;

  const handleClick = () => {
    const ts = Date.now();
    navigate(`/intelligence/assistant?newSession=${ts}`);
  };

  return (
    <div className="fixed right-11 bottom-8 z-[60] flex flex-col items-center gap-1">
      <button
        type="button"
        onClick={handleClick}
        aria-label="Open AI Assistant (new session)"
        className="assistant-fab hover:scale-[1.05] transition-transform"
        style={{ background: 'none', border: 'none', boxShadow: 'none', padding: 0, outline: 'none', cursor: 'pointer', display: 'block' }}
      >
        <img
          src={transparentSrc || '/ais.png'}
          alt="AI Assistant"
          className={`w-48 h-48 select-none pointer-events-none object-contain${transparentSrc ? ' assistant-fab-img' : ''}`}
          style={{ display: 'block' }}
        />
      </button>

      <div className="assistant-fab-label pointer-events-none text-[11px] text-dos-muted bg-white/70 backdrop-blur border border-dos-border px-3 py-1 rounded-full -mt-10">
        Can I assist you?
      </div>
    </div>
  );
}

