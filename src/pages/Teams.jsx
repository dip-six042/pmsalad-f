import React from 'react';
import { AlertTriangle, Clock, CheckCircle } from 'lucide-react';
import { useWorkspaceData } from '../data/useWorkspaceData';
import { PageHeader } from '../components/SharedComponents';

function TeamCard({ dept, members, nodes }) {
  const deptNodes = nodes.filter((n) => {
    const owner = members.find((m) => m.id === n.owner_id);
    return owner?.department === dept;
  });
  const blocked = deptNodes.filter((n) => n.status === 'blocked').length;
  const resolved = deptNodes.filter((n) => n.status === 'resolved').length;
  const total = deptNodes.length;
  const pct = total ? Math.round((resolved / total) * 100) : 0;

  return (
    <div className="card">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold">{dept}</h3>
        <div className="flex items-center gap-2 text-xs">
          {blocked > 0 && <span className="text-dos-danger flex items-center gap-1"><AlertTriangle size={11} /> {blocked}</span>}
          <span className="text-dos-muted">{members.length} members</span>
        </div>
      </div>

      {/* Progress */}
      <div className="mb-4">
        <div className="flex items-center justify-between text-[10px] text-dos-muted mb-1">
          <span>Progress</span>
          <span className="font-mono">{pct}%</span>
        </div>
        <div className="h-1.5 bg-dos-surface2 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-700 ${blocked > 0 ? 'bg-dos-warning' : 'bg-dos-accent'}`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {/* Members */}
      <div className="space-y-2">
        {members.map((m) => {
          const ini = m.name.split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase();
          const mNodes = nodes.filter((n) => n.owner_id === m.id);
          const mBlocked = mNodes.filter((n) => n.status === 'blocked').length;
          const mInProgress = mNodes.filter((n) => n.status === 'in_progress').length;
          const mResolved = mNodes.filter((n) => n.status === 'resolved').length;
          const daysAgo = m.last_active_days || 0;
          const actColor = daysAgo > 7 ? 'bg-dos-danger' : daysAgo > 3 ? 'bg-dos-warning' : 'bg-dos-success';

          return (
            <div key={m.id} className="flex items-center gap-2.5 py-2 border-b border-dos-border/50 last:border-0">
              <div className="relative shrink-0">
                <div className="w-7 h-7 rounded-full bg-dos-accent/15 border border-dos-accent/20 flex items-center justify-center text-[10px] font-semibold text-dos-accent">
                  {ini}
                </div>
                <div className={`absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full border border-dos-bg ${actColor}`} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-xs font-medium text-dos-text truncate">{m.name}</div>
                <div className="text-[10px] text-dos-muted truncate">{m.role}</div>
              </div>
              <div className="flex items-center gap-2 text-[10px] shrink-0">
                {mBlocked > 0 && <span className="text-dos-danger">{mBlocked}🔴</span>}
                {mInProgress > 0 && <span className="text-dos-blue">{mInProgress}🔄</span>}
                {mResolved > 0 && <span className="text-dos-success">{mResolved}✅</span>}
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-3 pt-3 border-t border-dos-border flex items-center justify-between text-[10px] text-dos-muted">
        <span>{total} nodes</span>
        <span>{resolved} resolved · {blocked} blocked</span>
      </div>
    </div>
  );
}

export default function Teams() {
  const { data } = useWorkspaceData();
  const members = data?.team_members || [];
  const nodes = data?.tasks || [];

  const deptMap = {};
  members.forEach((m) => {
    const dept = m.department || 'Other';
    if (!deptMap[dept]) deptMap[dept] = [];
    deptMap[dept].push(m);
  });

  return (
    <div className="min-h-screen bg-dos-bg w-full min-w-0">
      <PageHeader
        title="Teams"
        subtitle={`${members.length} members across ${Object.keys(deptMap).length} departments`}
      />
      <div className="p-6 lg:p-8 w-full min-w-0 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {Object.entries(deptMap).map(([dept, deptMembers]) => (
          <TeamCard key={dept} dept={dept} members={deptMembers} nodes={nodes} />
        ))}
      </div>
    </div>
  );
}
