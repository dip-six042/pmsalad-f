import React, { useState } from 'react';
import { Shield, Filter, Search } from 'lucide-react';
import { useDummyData } from '../data/useDummyData';
import { PageHeader } from '../components/SharedComponents';

// Generate synthetic audit log from data
function buildAuditLog(nodes, members) {
  const log = [];
  const now = new Date('2026-03-17');

  nodes.forEach((node, i) => {
    const owner = members.find((m) => m.id === node.owner_id);
    const daysAgo = i % 7;
    const ts = new Date(now);
    ts.setDate(ts.getDate() - daysAgo);
    ts.setHours(9 + (i % 8), (i * 13) % 60);

    if (node.status === 'resolved') {
      log.push({
        id: `audit_${node.id}_resolve`,
        action: 'node.resolved',
        actor: owner?.name || 'System',
        target: node.title,
        targetId: node.id,
        ts: ts.toISOString(),
        category: 'execution',
      });
    }
    if (node.status === 'blocked') {
      const ts2 = new Date(ts);
      ts2.setHours(ts2.getHours() - 2);
      log.push({
        id: `audit_${node.id}_blocked`,
        action: 'node.blocked',
        actor: owner?.name || 'System',
        target: node.title,
        targetId: node.id,
        ts: ts2.toISOString(),
        category: 'alert',
      });
    }
  });

  // Add some AI events
  const aiEvents = [
    { action: 'ai.standup_generated', actor: 'AI System', target: 'Daily standup', category: 'ai' },
    { action: 'ai.wiki_drafted', actor: 'AI System', target: 'Node wiki updated', category: 'ai' },
    { action: 'ai.meeting_extracted', actor: 'AI System', target: 'Sprint Planning — extracted 7 items', category: 'ai' },
    { action: 'ai.escalation_fired', actor: 'AI System', target: 'Escalation sent to VP Engineering', category: 'ai' },
    { action: 'approval.approved', actor: members[0]?.name || 'Admin', target: 'API Rate Limiting Implementation', category: 'approval' },
    { action: 'approval.rejected', actor: members[1]?.name || 'Manager', target: 'ML Model Deployment', category: 'approval' },
  ];

  aiEvents.forEach((e, i) => {
    const ts = new Date(now);
    ts.setDate(ts.getDate() - (i % 5));
    ts.setHours(14 + (i % 4), (i * 17) % 60);
    log.push({ id: `audit_ai_${i}`, ...e, ts: ts.toISOString() });
  });

  return log.sort((a, b) => new Date(b.ts) - new Date(a.ts));
}

const CATEGORY_CONFIG = {
  execution: { color: 'text-dos-blue',    bg: 'bg-dos-blue/10',    label: 'Execution' },
  alert:     { color: 'text-dos-danger',  bg: 'bg-dos-danger/10',  label: 'Alert' },
  ai:        { color: 'text-dos-accent',  bg: 'bg-dos-accent/10',  label: 'AI' },
  approval:  { color: 'text-dos-warning', bg: 'bg-dos-warning/10', label: 'Approval' },
};

function AuditRow({ entry }) {
  const cfg = CATEGORY_CONFIG[entry.category] || { color: 'text-dos-muted', bg: 'bg-dos-muted/10', label: 'System' };
  const ts = new Date(entry.ts);
  const timeStr = ts.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

  return (
    <div className="flex items-center gap-4 px-5 py-3 border-b border-dos-border hover:bg-dos-surface2/30 transition-colors">
      <div className="text-[10px] text-dos-muted font-mono w-32 shrink-0">{timeStr}</div>
      <span className={`text-[10px] px-1.5 py-0.5 rounded font-mono shrink-0 ${cfg.color} ${cfg.bg}`}>
        {entry.action}
      </span>
      <div className="flex-1 min-w-0">
        <span className="text-xs text-dos-text truncate">{entry.target}</span>
      </div>
      <div className="text-xs text-dos-muted shrink-0 hidden md:block">{entry.actor}</div>
      <span className={`text-[10px] px-1.5 py-0.5 rounded-md shrink-0 ${cfg.color} ${cfg.bg}`}>{cfg.label}</span>
    </div>
  );
}

export default function AuditLog() {
  const { data } = useDummyData();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');

  const nodes = data?.nodes || [];
  const members = data?.team_members || [];

  const log = buildAuditLog(nodes, members);

  let filtered = log;
  if (categoryFilter !== 'all') filtered = filtered.filter((e) => e.category === categoryFilter);
  if (search.trim()) {
    const q = search.toLowerCase();
    filtered = filtered.filter((e) =>
      e.action.toLowerCase().includes(q) ||
      e.target.toLowerCase().includes(q) ||
      e.actor.toLowerCase().includes(q)
    );
  }

  return (
    <div className="min-h-screen bg-dos-bg w-full max-w-none min-w-0">
      <PageHeader
        title="Audit Log"
        subtitle={`${log.length} events · all write operations tracked`}
      >
        <Shield size={16} className="text-dos-accent" />
      </PageHeader>

      {/* Filters */}
      <div className="flex items-center gap-3 px-6 lg:px-8 py-3 border-b border-dos-border w-full max-w-none min-w-0 flex-wrap">
        <div className="flex-1 flex items-center gap-2 px-3 py-2 bg-dos-surface2 border border-dos-border rounded-lg">
          <Search size={13} className="text-dos-muted" />
          <input
            type="text"
            placeholder="Search events, actors, targets…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="flex-1 bg-transparent text-xs text-dos-text placeholder:text-dos-muted/60 outline-none"
          />
        </div>
        <div className="flex gap-1">
          {['all', 'execution', 'ai', 'approval', 'alert'].map((cat) => (
            <button
              key={cat}
              onClick={() => setCategoryFilter(cat)}
              className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-all ${
                categoryFilter === cat ? 'bg-dos-accent text-white' : 'text-dos-muted hover:text-dos-text hover:bg-dos-surface2'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Log table */}
      <div className="px-6 lg:px-8 pb-8 w-full max-w-none min-w-0">
        <div className="bg-dos-surface border border-dos-border rounded-xl overflow-hidden w-full max-w-none min-w-0">
        <div className="flex items-center gap-4 px-5 py-2.5 bg-dos-surface2/30 border-b border-dos-border">
          <div className="w-32 text-[10px] text-dos-muted uppercase tracking-wider">Time</div>
          <div className="text-[10px] text-dos-muted uppercase tracking-wider w-40">Action</div>
          <div className="flex-1 text-[10px] text-dos-muted uppercase tracking-wider">Target</div>
          <div className="text-[10px] text-dos-muted uppercase tracking-wider w-28 hidden md:block">Actor</div>
          <div className="text-[10px] text-dos-muted uppercase tracking-wider w-20">Category</div>
        </div>
        {filtered.length === 0 ? (
          <div className="py-16 text-center text-sm text-dos-muted">No matching events</div>
        ) : (
          filtered.map((entry) => <AuditRow key={entry.id} entry={entry} />)
        )}
        </div>
      </div>
    </div>
  );
}
