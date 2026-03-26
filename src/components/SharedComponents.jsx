import React from 'react';

export function NodeChip({ id, title, status, onClick }) {
  const statusColors = {
    resolved: 'bg-dos-success/15 text-dos-success border-dos-success/30',
    in_progress: 'bg-dos-blue/15 text-dos-blue border-dos-blue/30',
    blocked: 'bg-dos-danger/15 text-dos-danger border-dos-danger/30',
    pending: 'bg-dos-muted/15 text-dos-muted border-dos-muted/30',
  };
  return (
    <button
      onClick={() => onClick?.(id)}
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-medium transition-all hover:scale-105 ${statusColors[status] || statusColors.pending}`}
    >
      <span className="w-1.5 h-1.5 rounded-full bg-current" />
      {title || id}
    </button>
  );
}

export function ConfidenceBadge({ score }) {
  const pct = Math.round((score || 0) * 100);
  let color = 'text-dos-success bg-dos-success/15';
  if (pct < 60) color = 'text-dos-danger bg-dos-danger/15 border border-dos-danger/40';
  else if (pct < 85) color = 'text-dos-warning bg-dos-warning/15';

  return (
    <span className={`badge ${color} font-mono`}>
      {pct}%
    </span>
  );
}

export function AILabel() {
  return (
    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-dos-accent/10 border border-dos-accent/20 text-dos-accent text-[11px] font-medium">
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M12 2a4 4 0 0 1 4 4v2h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2h2V6a4 4 0 0 1 4-4z" />
      </svg>
      AI-generated — review before acting
    </div>
  );
}

export function TypeBadge({ type }) {
  const map = {
    task: 'badge-task',
    dependency: 'badge-dependency',
    approval_need: 'badge-approval',
    approval_gate: 'badge-approval',
    risk: 'badge-risk',
    decision: 'badge-decision',
    internal: 'badge-task',
    external: 'badge-dependency',
  };
  return <span className={`badge ${map[type] || 'badge-task'}`}>{type?.replace('_', ' ')}</span>;
}

export function AIResponseRenderer({ text, className = '' }) {
  if (!text) return null;

  function renderInline(str) {
    const parts = str.split(/(\*\*[^*]+\*\*)/g);
    return parts.map((part, i) => {
      const bold = part.match(/^\*\*(.+)\*\*$/);
      if (bold) return <strong key={i} className="font-semibold">{bold[1]}</strong>;
      return part;
    });
  }

  const lines = text.split('\n');
  const blocks = [];
  let currentList = null;
  let currentListType = null;

  function flushList() {
    if (currentList) {
      blocks.push({ type: currentListType, items: [...currentList] });
      currentList = null;
      currentListType = null;
    }
  }

  for (const raw of lines) {
    const line = raw.trimEnd();
    if (!line.trim()) { flushList(); continue; }

    const headingMatch = line.match(/^(#{1,3})\s+(.+)/);
    if (headingMatch) {
      flushList();
      blocks.push({ type: 'heading', level: headingMatch[1].length, text: headingMatch[2] });
      continue;
    }

    const boldLabelOnly = line.match(/^\*\*([^*]+)\*\*:?\s*$/);
    if (boldLabelOnly) {
      flushList();
      blocks.push({ type: 'label', text: boldLabelOnly[1] });
      continue;
    }

    const bulletMatch = line.match(/^[-*•]\s+(.+)/);
    if (bulletMatch) {
      if (currentListType !== 'bullet') { flushList(); currentList = []; currentListType = 'bullet'; }
      currentList.push(bulletMatch[1]);
      continue;
    }

    const numberedMatch = line.match(/^\d+\.\s+(.+)/);
    if (numberedMatch) {
      if (currentListType !== 'numbered') { flushList(); currentList = []; currentListType = 'numbered'; }
      currentList.push(numberedMatch[1]);
      continue;
    }

    flushList();
    blocks.push({ type: 'paragraph', text: line });
  }
  flushList();

  return (
    <div className={`space-y-2 ${className}`}>
      {blocks.map((block, i) => {
        if (block.type === 'heading') {
          if (block.level === 1) return <div key={i} className="text-sm font-bold mt-3 first:mt-0">{renderInline(block.text)}</div>;
          if (block.level === 2) return <div key={i} className={`text-[11px] font-bold uppercase tracking-wider opacity-50 ${i > 0 ? 'mt-4 pt-3 border-t border-current/10' : ''}`}>{renderInline(block.text)}</div>;
          return <div key={i} className="text-xs font-semibold mt-2 first:mt-0">{renderInline(block.text)}</div>;
        }
        if (block.type === 'label') return <div key={i} className="text-xs font-semibold mt-2 first:mt-0">{block.text}</div>;
        if (block.type === 'bullet') {
          return (
            <ul key={i} className="space-y-1.5">
              {block.items.map((item, j) => (
                <li key={j} className="flex items-start gap-2 text-sm leading-relaxed">
                  <span className="mt-2 w-1 h-1 rounded-full bg-current opacity-40 flex-shrink-0" />
                  <span>{renderInline(item)}</span>
                </li>
              ))}
            </ul>
          );
        }
        if (block.type === 'numbered') {
          return (
            <ol key={i} className="space-y-1.5">
              {block.items.map((item, j) => (
                <li key={j} className="flex items-start gap-2.5 text-sm leading-relaxed">
                  <span className="opacity-40 font-mono text-xs mt-0.5 flex-shrink-0 w-4 text-right">{j + 1}.</span>
                  <span>{renderInline(item)}</span>
                </li>
              ))}
            </ol>
          );
        }
        return <p key={i} className="text-sm leading-relaxed">{renderInline(block.text)}</p>;
      })}
    </div>
  );
}

export function PageHeader({ title, subtitle, children }) {
  return (
    <div className="flex items-start justify-between px-6 lg:px-8 pt-7 pb-5 border-b border-dos-border w-full min-w-0 gap-4">
      <div>
        <h1 className="text-xl font-semibold">{title}</h1>
        {subtitle && <p className="text-sm text-dos-muted mt-1">{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}
