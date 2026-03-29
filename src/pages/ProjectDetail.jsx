import React, { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, AlertTriangle, CheckCircle, Clock, Circle, Map, Calendar, Target, Shield } from 'lucide-react';
import { useDummyData, API } from '../data/useDummyData';
import { fetchAuthJSON } from '../lib/apiClient';
import { useApp } from '../context/AppContext';
import ProjectContentPanel from '../components/ProjectContentPanel';

const STATUS_CONFIG = {
  draft:     { label: 'Draft',     color: 'text-dos-muted',   bg: 'bg-dos-muted/10',   border: 'border-dos-muted/20'  },
  active:    { label: 'Active',    color: 'text-dos-accent',  bg: 'bg-dos-accent/10',  border: 'border-dos-accent/20' },
  on_hold:   { label: 'On Hold',   color: 'text-dos-warning', bg: 'bg-dos-warning/10', border: 'border-dos-warning/20'},
  completed: { label: 'Completed', color: 'text-dos-success', bg: 'bg-dos-success/10', border: 'border-dos-success/20'},
  cancelled: { label: 'Cancelled', color: 'text-dos-danger',  bg: 'bg-dos-danger/10',  border: 'border-dos-danger/20' },
};

const MILESTONE_STATUS = {
  completed:   { color: 'text-dos-success', icon: CheckCircle },
  in_progress: { color: 'text-dos-blue',    icon: Clock },
  at_risk:     { color: 'text-dos-danger',  icon: AlertTriangle },
  pending:     { color: 'text-dos-muted',   icon: Circle },
};

const NODE_STATUS_CONFIG = {
  blocked:            { icon: AlertTriangle, color: 'text-dos-danger',  bg: 'bg-dos-danger/8'  },
  in_progress:        { icon: Clock,         color: 'text-dos-blue',    bg: 'bg-dos-blue/8'    },
  pending_approval:   { icon: Clock,         color: 'text-dos-warning', bg: 'bg-dos-warning/8' },
  resolved:           { icon: CheckCircle,   color: 'text-dos-success', bg: 'bg-dos-success/8' },
};

function projectNodeStatusKey(status) {
  return status === 'pending' ? 'in_progress' : status;
}

const TABS = ['Overview', 'Nodes', 'Content', 'Activity'];

function OverviewTab({ project, members }) {
  const owner = members.find((m) => m.id === project.owner_id);
  const stakeholders = (project.stakeholders || []).map((s) => ({
    ...s,
    member: members.find((m) => m.id === s.member_id),
  }));

  return (
    <div className="grid lg:grid-cols-3 gap-6">
      {/* Left: goal + metrics + DoD */}
      <div className="lg:col-span-2 space-y-5">
        {project.goal && (
          <div className="card">
            <div className="flex items-center gap-2 mb-3">
              <Target size={13} className="text-dos-accent" />
              <span className="text-xs font-semibold text-dos-text uppercase tracking-wider">Goal</span>
            </div>
            <p className="text-sm text-dos-text leading-relaxed">{project.goal}</p>
          </div>
        )}

        {project.success_metrics?.length > 0 && (
          <div className="card">
            <div className="text-xs font-semibold uppercase tracking-wider text-dos-muted mb-3">Success Metrics</div>
            <div className="space-y-1.5">
              {project.success_metrics.map((m, i) => (
                <div key={i} className="flex items-start gap-2 text-sm text-dos-text">
                  <span className="text-dos-success mt-0.5 shrink-0">✓</span>
                  {m}
                </div>
              ))}
            </div>
          </div>
        )}

        {project.definition_of_done && (
          <div className="card">
            <div className="text-xs font-semibold uppercase tracking-wider text-dos-muted mb-2">Definition of Done</div>
            <p className="text-sm text-dos-text leading-relaxed">{project.definition_of_done}</p>
          </div>
        )}

        {/* Milestones */}
        {project.milestones?.length > 0 && (
          <div className="card">
            <div className="flex items-center gap-2 mb-4">
              <Calendar size={13} className="text-dos-accent" />
              <span className="text-xs font-semibold uppercase tracking-wider text-dos-muted">Milestones</span>
            </div>
            <div className="relative">
              <div className="absolute left-3 top-0 bottom-0 w-px bg-dos-border" />
              <div className="space-y-4 pl-8">
                {project.milestones.map((ms) => {
                  const cfg = MILESTONE_STATUS[ms.status] || MILESTONE_STATUS.pending;
                  const MsIcon = cfg.icon;
                  return (
                    <div key={ms.id} className="relative">
                      <div className={`absolute -left-5 w-4 h-4 rounded-full flex items-center justify-center ${ms.status === 'completed' ? 'bg-dos-success/20' : 'bg-dos-surface2'} border border-dos-border`}>
                        <MsIcon size={8} className={cfg.color} />
                      </div>
                      <div className="flex items-start justify-between gap-3">
                        <span className="text-sm text-dos-text">{ms.title}</span>
                        <div className="shrink-0 text-right">
                          <div className="text-[10px] text-dos-muted">{ms.date}</div>
                          <span className={`text-[9px] font-bold uppercase ${cfg.color}`}>{String(ms.status || 'pending').replace(/_/g, ' ')}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Risks */}
        {project.risks?.length > 0 && (
          <div className="card border-dos-warning/20">
            <div className="flex items-center gap-2 mb-4">
              <Shield size={13} className="text-dos-warning" />
              <span className="text-xs font-semibold uppercase tracking-wider text-dos-muted">Risks</span>
            </div>
            <div className="space-y-3">
              {project.risks.map((risk) => (
                <div key={risk.id} className="flex items-start gap-3 p-3 rounded-lg bg-dos-surface2/60">
                  <span className={`text-xs font-bold px-1.5 py-0.5 rounded border shrink-0 ${
                    risk.severity === 'high' ? 'text-dos-danger bg-dos-danger/10 border-dos-danger/30' :
                    risk.severity === 'medium' ? 'text-dos-warning bg-dos-warning/10 border-dos-warning/30' :
                    'text-dos-muted bg-dos-muted/10 border-dos-border'
                  }`}>{risk.severity?.toUpperCase()}</span>
                  <div className="min-w-0">
                    <div className="text-sm text-dos-text">{risk.description}</div>
                    {risk.mitigation && <div className="text-xs text-dos-muted mt-1">↳ {risk.mitigation}</div>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {!project.goal && !(project.success_metrics?.length > 0) && !project.definition_of_done && !(project.milestones?.length > 0) && !(project.risks?.length > 0) && (
          <div className="card border-dos-border/80">
            <div className="text-xs text-dos-muted leading-relaxed">
              No overview content yet. Add a goal, milestones, success metrics, or risks when creating or editing this project.
            </div>
          </div>
        )}
      </div>

      {/* Right: meta sidebar */}
      <div className="space-y-4">
        <div className="card space-y-3">
          {/* Owner */}
          {owner && (
            <div>
              <div className="text-[10px] text-dos-muted uppercase tracking-wider mb-1.5">Owner</div>
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-full bg-dos-accent/20 border border-dos-accent/30 flex items-center justify-center text-[10px] font-bold text-dos-accent">
                  {owner.name.split(' ').map((p)=>p[0]).join('').slice(0,2).toUpperCase()}
                </div>
                <div>
                  <div className="text-xs font-medium text-dos-text">{owner.name}</div>
                  <div className="text-[10px] text-dos-muted">{owner.job_title}</div>
                </div>
              </div>
            </div>
          )}

          {/* Dates */}
          {project.start_date && (
            <div>
              <div className="text-[10px] text-dos-muted uppercase tracking-wider mb-1">Start</div>
              <div className="text-xs text-dos-text">{project.start_date?.slice(0, 10)}</div>
            </div>
          )}
          {project.target_date && (
            <div>
              <div className="text-[10px] text-dos-muted uppercase tracking-wider mb-1">Target</div>
              <div className="text-xs text-dos-text">{project.target_date?.slice(0, 10)}</div>
            </div>
          )}

          {/* Constraints */}
          {project.constraints?.length > 0 && (
            <div>
              <div className="text-[10px] text-dos-muted uppercase tracking-wider mb-2">Constraints</div>
              <div className="space-y-1">
                {project.constraints.map((c, i) => (
                  <div key={i} className="text-xs text-dos-text bg-dos-surface2 rounded px-2 py-1">{c}</div>
                ))}
              </div>
            </div>
          )}

          {/* Dependencies */}
          {project.dependencies?.length > 0 && (
            <div>
              <div className="text-[10px] text-dos-muted uppercase tracking-wider mb-2">Dependencies</div>
              <div className="space-y-1">
                {project.dependencies.map((d, i) => (
                  <div key={i} className="text-xs text-dos-muted flex items-center gap-1.5">
                    <span className="w-1 h-1 rounded-full bg-dos-muted shrink-0" />
                    {d}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Stakeholders */}
        {stakeholders.length > 0 && (
          <div className="card">
            <div className="text-[10px] text-dos-muted uppercase tracking-wider mb-3">Stakeholders</div>
            <div className="space-y-2.5">
              {stakeholders.map((s, i) => {
                if (!s.member) return null;
                const ini = s.member.name.split(' ').map((p)=>p[0]).join('').slice(0,2).toUpperCase();
                return (
                  <div key={i} className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-full bg-dos-surface2 border border-dos-border flex items-center justify-center text-[9px] font-bold text-dos-muted">
                      {ini}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs text-dos-text truncate">{s.member.name}</div>
                      <div className="text-[9px] text-dos-muted capitalize">{s.role?.replace('_', ' ')}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function NodesTab({ nodes, members, openDrawer }) {
  return (
    <div className="space-y-3">
      {nodes.map((node) => {
        const cfg = NODE_STATUS_CONFIG[projectNodeStatusKey(node.status)] || NODE_STATUS_CONFIG.in_progress;
        const Icon = cfg.icon;
        const owner = members.find((m) => m.id === node.owner_id);
        return (
          <button
            key={node.id}
            onClick={() => openDrawer(node.id)}
            className="w-full text-left p-3 rounded-lg border border-dos-border hover:border-dos-accent/30 hover:bg-dos-surface2 transition-all"
          >
            <div className="flex items-center gap-3">
              <Icon size={13} className={`${cfg.color} shrink-0`} />
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium text-dos-text truncate">{node.title}</div>
                <div className="text-[10px] text-dos-muted mt-0.5">{node.phase} · {node.due_date?.slice(0, 10)}</div>
              </div>
              {owner && (
                <div className="text-[10px] text-dos-muted shrink-0">{owner.name}</div>
              )}
            </div>
          </button>
        );
      })}
      {nodes.length === 0 && (
        <div className="card text-center py-10">
          <div className="text-sm text-dos-muted">No nodes associated with this project.</div>
        </div>
      )}
    </div>
  );
}

export default function ProjectDetail() {
  const { id } = useParams();
  const { data: appData } = useDummyData();
  const { openDrawer } = useApp();
  const [activeTab, setActiveTab] = useState('Overview');

  const { data, isLoading, error } = useQuery({
    queryKey: ['project', id],
    queryFn: () => fetchAuthJSON(`${API}/projects/${id}`),
    enabled: !!id,
  });

  const members = appData?.team_members || [];

  if (isLoading) {
    return (
      <div className="p-6 lg:p-8 w-full min-w-0">
        <div className="animate-pulse space-y-4">
          <div className="h-6 bg-dos-surface2 rounded w-1/3" />
          <div className="h-4 bg-dos-surface2 rounded w-1/2" />
          <div className="grid grid-cols-3 gap-4 mt-6">
            {[1,2,3].map((i) => <div key={i} className="h-24 bg-dos-surface2 rounded-xl" />)}
          </div>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-6 lg:p-8 w-full min-w-0">
        <div className="card border-dos-danger/30 text-dos-danger text-sm">Project not found.</div>
      </div>
    );
  }

  const project = data;
  const cfg = STATUS_CONFIG[project.status] || STATUS_CONFIG.draft;
  const owner = members.find((m) => m.id === project.owner_id);
  const pct = project.node_count ? Math.round(((project.resolved_count || 0) / project.node_count) * 100) : 0;

  return (
    <div className="min-h-screen bg-dos-bg w-full min-w-0">
      {/* Header */}
      <div className="px-6 lg:px-8 pt-6 pb-4 border-b border-dos-border bg-dos-surface/60 w-full min-w-0">
        <Link to="/execution/projects" className="flex items-center gap-1.5 text-xs text-dos-muted hover:text-dos-text transition-colors mb-4">
          <ArrowLeft size={12} /> Back to Projects
        </Link>
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="min-w-0">
            <div className="flex items-center gap-2 mb-2 flex-wrap">
              <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md border ${cfg.color} ${cfg.bg} ${cfg.border}`}>
                {cfg.label}
              </span>
              {project.blocked_count > 0 && (
                <span className="text-[10px] text-dos-danger bg-dos-danger/10 border border-dos-danger/20 px-2 py-0.5 rounded-md font-bold">
                  {project.blocked_count} Blocked
                </span>
              )}
            </div>
            <h1 className="text-xl font-bold text-dos-text">{project.name || 'Untitled project'}</h1>
            {owner && <div className="text-xs text-dos-muted mt-1">{owner.name} · {project.start_date?.slice(0,10)} → {project.target_date?.slice(0,10)}</div>}
          </div>
          <div className="flex items-center gap-2">
            <Link to="/execution/map" className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-dos-surface2 border border-dos-border text-dos-text text-xs hover:border-dos-muted transition-all">
              <Map size={12} /> View Map
            </Link>
          </div>
        </div>

        {/* Mini progress bar */}
        <div className="mt-4 w-full max-w-2xl">
          <div className="flex items-center justify-between text-[10px] text-dos-muted mb-1">
            <span>{project.resolved_count || 0} / {project.node_count || 0} nodes resolved</span>
            <span className="font-mono font-bold">{pct}%</span>
          </div>
          <div className="h-1.5 bg-dos-surface2 rounded-full overflow-hidden">
            <div className={`h-full rounded-full transition-all duration-700 ${project.blocked_count > 0 ? 'bg-dos-warning' : 'bg-dos-accent'}`} style={{ width: `${pct}%` }} />
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-0 mt-5 -mb-px">
          {TABS.map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-4 py-2.5 text-xs font-medium border-b-2 transition-all ${
                activeTab === tab ? 'border-dos-accent text-dos-accent' : 'border-transparent text-dos-muted hover:text-dos-text'
              }`}
            >
              {tab}
              {tab === 'Nodes' && project.node_count > 0 && <span className="ml-1.5 text-[9px] text-dos-muted">({project.node_count})</span>}
            </button>
          ))}
        </div>
      </div>

      {/* Tab content */}
      <div className="p-6 lg:p-8 w-full min-w-0">
        {activeTab === 'Overview' && <OverviewTab project={project} members={members} />}
        {activeTab === 'Nodes' && <NodesTab nodes={project.nodes || []} members={members} openDrawer={openDrawer} />}
        {activeTab === 'Content' && <ProjectContentPanel projectId={id} />}
        {activeTab === 'Activity' && (
          <div className="card text-center py-12">
            <div className="text-xs text-dos-muted">Activity log coming soon.</div>
          </div>
        )}
      </div>
    </div>
  );
}
