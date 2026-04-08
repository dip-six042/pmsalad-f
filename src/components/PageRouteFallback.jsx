import React from 'react';
import { Loader2 } from 'lucide-react';

export default function PageRouteFallback() {
  return (
    <div className="w-full min-h-full p-6 bg-dos-bg">
      <div className="w-full h-full rounded-xl border border-dos-border bg-dos-surface p-5 shadow-sm">
        <div className="flex items-center gap-2.5 text-dos-text mb-4">
          <Loader2 size={16} className="text-dos-accent animate-spin" />
          <span className="text-sm font-medium">Loading page…</span>
        </div>
        <div className="space-y-3 animate-pulse">
          <div className="h-4 w-40 rounded bg-dos-surface2" />
          <div className="h-10 w-full rounded-lg bg-dos-surface2" />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="h-24 rounded-lg bg-dos-surface2" />
            <div className="h-24 rounded-lg bg-dos-surface2" />
          </div>
        </div>
      </div>
    </div>
  );
}
