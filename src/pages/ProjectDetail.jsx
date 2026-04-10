import React, { useState, useRef, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, AlertTriangle, CheckCircle, Clock, Circle, Map, Calendar, Target, Shield, Kanban, Network, Trash2, X } from 'lucide-react';
import { useWorkspaceData, API, BOOTSTRAP_QUERY_KEY } from '../data/useWorkspaceData';
import { fetchAuthJSON } from '../lib/apiClient';
import { useApp } from '../context/AppContext';
import { useWorkspacePersona } from '../hooks/useWorkspacePersona';
import { WORKSPACE_ROLE, ORG_FULL_ACCESS_ROLES } from '../lib/workspaceRole';
import ProjectContentPanel from '../components/ProjectContentPanel';
import ProjectOKRTab from '../components/ProjectOKRTab';
import ProjectPRDTab from '../components/ProjectPRDTab';
import { useTerminology } from '../hooks/useTerminology';
import SetupWorkspaceModal from '../components/SetupWorkspaceModal';
import WorkspaceSettingsModal from '../components/WorkspaceSettingsModal';
import UserAvatar from '../components/UserAvatar';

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
  pending:            { icon: Circle,        color: 'text-dos-muted',   bg: 'bg-dos-muted/8'   },
};

const TABS = ['Overview', 'Tasks', 'Content', 'OKR Planning', 'PRD/TRD'];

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
                {project.milestones.map((ms, i) => {
                  const cfg = MILESTONE_STATUS[ms.status] || MILESTONE_STATUS.pending;
                  const MsIcon = cfg.icon;
                  return (
                    <div key={ms.id ?? i} className="relative">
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
              {project.risks.map((risk, i) => (
                <div key={risk.id ?? i} className="flex items-start gap-3 p-3 rounded-lg bg-dos-surface2/60">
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
                <UserAvatar userId={owner.id} name={owner.name} size={24} />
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
                return (
                  <div key={i} className="flex items-center gap-2">
                    <UserAvatar userId={s.member.id} name={s.member.name} size={24} />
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

function TasksTab({ nodes, members, openDrawer, projectId }) {
  const { TsC } = useTerminology();
  const navigate = useNavigate();
  return (
    <div className="space-y-3">
      {nodes.map((node) => {
        const cfg = NODE_STATUS_CONFIG[node.status] || NODE_STATUS_CONFIG.pending;
        const Icon = cfg.icon;
        const owner = members.find((m) => m.id === node.owner_id);
        return (
          <div
            key={node.id}
            className="w-full p-3 rounded-lg border border-dos-border hover:border-dos-accent/30 hover:bg-dos-surface2 transition-all"
          >
            <div className="flex items-center gap-3">
              <Icon size={13} className={`${cfg.color} shrink-0`} />
              <button
                type="button"
                onClick={() => openDrawer(node.id)}
                className="flex-1 min-w-0 text-left"
              >
                <div className="text-sm font-medium text-dos-text truncate">{node.title}</div>
                <div className="text-[10px] text-dos-muted mt-0.5">{node.phase} · {node.due_date?.slice(0, 10)}</div>
              </button>
              {owner && (
                <div className="text-[10px] text-dos-muted shrink-0">{owner.name}</div>
              )}
              <button
                type="button"
                onClick={() => navigate(`/execution/map?project_id=${projectId}&task=${node.id}`)}
                title="View in graph"
                className="p-1 rounded-md text-dos-muted hover:text-dos-text hover:bg-dos-surface2 transition-colors shrink-0"
              >
                <Network size={11} />
              </button>
            </div>
          </div>
        );
      })}
      {nodes.length === 0 && (
        <div className="card text-center py-10">
          <div className="text-sm text-dos-muted">No {TsC} associated with this project.</div>
        </div>
      )}
    </div>
  );
}

// ── Delete confirmation modal ──────────────────────────────────────────────────
function DeleteProjectModal({ projectName, onConfirm, onClose, deleting }) {
  const [typed, setTyped] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    // Focus input on mount
    setTimeout(() => inputRef.current?.focus(), 50);
  }, []);

  // Close on Escape
  useEffect(() => {
    function onKey(e) { if (e.key === 'Escape') onClose(); }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const confirmed = typed.trim() === projectName.trim();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-md bg-dos-surface border border-dos-danger/30 rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between px-5 py-4 border-b border-dos-border">
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-dos-danger/10 border border-dos-danger/20 flex items-center justify-center shrink-0 mt-0.5">
              <Trash2 size={14} className="text-dos-danger" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-dos-text">Delete project</h3>
              <p className="text-xs text-dos-muted mt-0.5">This cannot be undone.</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-dos-surface2 text-dos-muted transition-colors">
            <X size={14} />
          </button>
        </div>

        {/* Body */}
        <div className="px-5 py-4 space-y-4">
          <div className="rounded-lg bg-dos-danger/5 border border-dos-danger/20 px-4 py-3 space-y-1.5">
            <p className="text-xs font-medium text-dos-danger">The following will be permanently deleted:</p>
            <ul className="text-xs text-dos-danger/80 space-y-0.5 leading-relaxed">
              <li>· All tasks and dependencies in this project</li>
              <li>· The workspace, workflow config, and kanban board</li>
              <li>· All sprints, OKR plans, and quarterly plans</li>
              <li>· Project content files and AI-indexed chunks</li>
              <li>· Decision log and risk log entries for this project</li>
              <li>· Pending meeting reviews and approvals</li>
              <li>· All cross-project links involving this project</li>
            </ul>
          </div>

          <div>
            <label className="block text-xs text-dos-muted mb-1.5">
              Type <span className="font-semibold text-dos-text">{projectName}</span> to confirm
            </label>
            <input
              ref={inputRef}
              type="text"
              className="w-full bg-dos-surface2 border border-dos-border rounded-lg px-3 py-2 text-sm text-dos-text placeholder-dos-muted/50 focus:outline-none focus:ring-1 focus:ring-dos-danger"
              placeholder={projectName}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && confirmed && !deleting) onConfirm(); }}
            />
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 px-5 py-4 border-t border-dos-border">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs text-dos-muted hover:text-dos-text transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={!confirmed || deleting}
            className="flex items-center gap-1.5 px-4 py-2 bg-dos-danger text-white rounded-lg text-xs font-medium hover:bg-dos-danger/90 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
          >
            <Trash2 size={12} />
            {deleting ? 'Deleting…' : 'Delete project'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function ProjectDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data: appData } = useWorkspaceData();
  const { openDrawer } = useApp();
  const { workspaceRole } = useWorkspacePersona();
  const { TsC } = useTerminology();
  const qc = useQueryClient();
  const [activeTab, setActiveTab] = useState('Overview');
  const [showWorkspaceModal, setShowWorkspaceModal] = useState(false);
  const [showManageWorkspace, setShowManageWorkspace] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function handleDeleteProject() {
    setDeleting(true);
    try {
      await fetchAuthJSON(`${API}/projects/${id}`, { method: 'DELETE' });
      // Bust all cached data so home, tasks, OKR, insights etc. drop this project
      qc.invalidateQueries(); // invalidate everything
      navigate('/execution/projects', { replace: true });
    } catch {
      setDeleting(false);
      setShowDeleteModal(false);
    }
  }

  const { data, isLoading, error } = useQuery({
    queryKey: ['project', id],
    queryFn: () => fetchAuthJSON(`${API}/projects/${id}`),
    enabled: !!id,
  });

  const { data: boardData } = useQuery({
    queryKey: ['kanban-board', id],
    queryFn: () => fetchAuthJSON(`${API}/kanban/board?project_id=${id}`),
    enabled: !!id,
  });

  const isAdmin = ORG_FULL_ACCESS_ROLES.includes(workspaceRole)
    || workspaceRole === WORKSPACE_ROLE.HEAD_OF_DEPARTMENT
    || workspaceRole === WORKSPACE_ROLE.PROJECT_MANAGER;
  const canCreateWorkspace = isAdmin && !boardData?.has_workspace;
  const canManageWorkspace = isAdmin && !!boardData?.has_workspace;

  const members = appData?.team_members || [];

  if (!appData) {
    return (
      <div className="p-6 lg:p-8 w-full min-w-0">
        <div className="animate-pulse space-y-4">
          <div className="h-6 bg-dos-surface2 rounded w-1/3" />
          <div className="h-4 bg-dos-surface2 rounded w-1/2" />
          <div className="grid grid-cols-3 gap-4 mt-6">
            {[1, 2, 3].map((i) => <div key={i} className="h-24 bg-dos-surface2 rounded-xl" />)}
          </div>
        </div>
      </div>
    );
  }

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
  const tc = project.task_count ?? project.node_count;
  const pct = tc ? Math.round(((project.resolved_count || 0) / tc) * 100) : 0;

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
            {canCreateWorkspace && (
              <button
                type="button"
                onClick={() => setShowWorkspaceModal(true)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-dos-accent/10 border border-dos-accent/20 text-dos-accent text-xs font-medium hover:bg-dos-accent hover:text-white transition-all"
              >
                <Kanban size={12} /> Set up Workspace
              </button>
            )}
            {canManageWorkspace && (
              <button
                type="button"
                onClick={() => setShowManageWorkspace(true)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-dos-surface2 border border-dos-border text-dos-text text-xs font-medium hover:border-dos-accent/40 transition-all"
              >
                <Kanban size={12} /> Manage Workspace
              </button>
            )}
            {/* Delete — super admin / admin only */}
            {isAdmin && (
              <button
                type="button"
                onClick={() => setShowDeleteModal(true)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-dos-danger/30 text-dos-danger text-xs font-medium hover:bg-dos-danger/10 transition-all"
                title="Delete project"
              >
                <Trash2 size={12} /> Delete
              </button>
            )}
          </div>
        </div>

        {/* Mini progress bar */}
        <div className="mt-4 w-full max-w-2xl">
          <div className="flex items-center justify-between text-[10px] text-dos-muted mb-1">
            <span>{project.resolved_count || 0} / {tc || 0} tasks resolved</span>
            <span className="font-mono font-bold">{pct}%</span>
          </div>
          <div className="h-1.5 bg-dos-surface2 rounded-full overflow-hidden">
            <div className={`h-full rounded-full transition-all duration-700 ${project.blocked_count > 0 ? 'bg-dos-warning' : 'bg-dos-accent'}`} style={{ width: `${pct}%` }} />
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-0 mt-5 -mb-px">
          {TABS.map((tab) => {
            const label = tab === 'Tasks' ? TsC : tab;
            return (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`px-4 py-2.5 text-xs font-medium border-b-2 transition-all ${
                  activeTab === tab ? 'border-dos-accent text-dos-accent' : 'border-transparent text-dos-muted hover:text-dos-text'
                }`}
              >
                {label}
                {tab === 'Tasks' && (project.task_count ?? project.node_count) > 0 && (
                  <span className="ml-1.5 text-[9px] text-dos-muted">({project.task_count ?? project.node_count})</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab content */}
      <div className="p-6 lg:p-8 w-full min-w-0">
        {activeTab === 'Overview'     && <OverviewTab project={project} members={members} />}
        {activeTab === 'Tasks'        && <TasksTab nodes={project.tasks || []} members={members} openDrawer={openDrawer} projectId={id} />}
        {activeTab === 'Content'      && <ProjectContentPanel projectId={id} />}
        {activeTab === 'OKR Planning' && <ProjectOKRTab project={project} />}
        {activeTab === 'PRD/TRD'      && <ProjectPRDTab projectId={id} project={project} />}
      </div>

      {showWorkspaceModal && (
        <SetupWorkspaceModal
          projectId={id}
          project={project}
          onClose={() => setShowWorkspaceModal(false)}
          onSuccess={() => {
            setShowWorkspaceModal(false);
            qc.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
            qc.invalidateQueries({ queryKey: ['kanban-board', id] });
            qc.invalidateQueries({ queryKey: ['project', id] });
          }}
        />
      )}
      {showManageWorkspace && boardData?.workspace_meta && (
        <WorkspaceSettingsModal
          projectId={id}
          project={project}
          workspaceMeta={boardData.workspace_meta}
          workflowColumns={boardData.columns || []}
          onClose={() => setShowManageWorkspace(false)}
          onSaved={() => {
            setShowManageWorkspace(false);
            qc.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
            qc.invalidateQueries({ queryKey: ['kanban-board', id] });
          }}
        />
      )}
      {showDeleteModal && (
        <DeleteProjectModal
          projectName={project.name || 'Untitled project'}
          deleting={deleting}
          onConfirm={handleDeleteProject}
          onClose={() => { if (!deleting) setShowDeleteModal(false); }}
        />
      )}
    </div>
  );
}
