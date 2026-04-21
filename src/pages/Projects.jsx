import React, { useState, useMemo, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Map, Plus, AlertTriangle, CheckCircle, Clock, Layers, ChevronRight, BarChart2, ChevronDown } from 'lucide-react';
import { useWorkspaceData, API, BOOTSTRAP_QUERY_KEY } from '../data/useWorkspaceData';
import { fetchAuthJSON } from '../lib/apiClient';
import { useApp } from '../context/AppContext';
import { PageHeader } from '../components/SharedComponents';
import NewProjectModal from '../components/NewProjectModal';
import NewCampaignModal from '../components/NewCampaignModal';
import SetupWorkspaceModal from '../components/SetupWorkspaceModal';
import AssistantFab from '../components/AssistantFab';
import { useWorkspaceViewScope, useLeadershipCapabilities, deptMatches } from '../hooks/useWorkspaceScope';
import WorkspaceScopeToggle from '../components/WorkspaceScopeToggle';

const STATUS_CONFIG = {
  draft:     { label: 'Draft',     color: 'text-dos-muted',   bg: 'bg-dos-muted/10',    border: 'border-dos-muted/20' },
  active:    { label: 'Active',    color: 'text-dos-accent',  bg: 'bg-dos-accent/10',   border: 'border-dos-accent/20' },
  on_hold:   { label: 'On Hold',   color: 'text-dos-warning', bg: 'bg-dos-warning/10',  border: 'border-dos-warning/20' },
  completed: { label: 'Completed', color: 'text-dos-success', bg: 'bg-dos-success/10',  border: 'border-dos-success/20' },
  cancelled: { label: 'Cancelled', color: 'text-dos-danger',  bg: 'bg-dos-danger/10',   border: 'border-dos-danger/20' },
};

function projectInvolvesUser(project, userId) {
  if (!project || !userId) return false;
  if (project.owner_id === userId) return true;
  return (project.stakeholders || []).some((s) => s.member_id === userId);
}

function relativeDate(isoStr) {
  if (!isoStr) return '';
  const days = Math.floor((Date.now() - new Date(isoStr)) / 86400000);
  if (days === 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 30) return `${days}d ago`;
  if (days < 365) return `${Math.floor(days/30)}mo ago`;
  return `${Math.floor(days/365)}y ago`;
}

function ProjectCard({ project, members }) {
  const cfg = STATUS_CONFIG[project.status] || STATUS_CONFIG.draft;
  const owner = members.find((m) => m.id === project.owner_id);
  const initials = owner ? owner.name.split(' ').map((p) => p[0]).join('').slice(0,2).toUpperCase() : '??';
  const tc = project.task_count ?? project.node_count;
  const pct = tc ? Math.round((project.resolved_count / tc) * 100) : 0;

  return (
    <div className="card-hover group flex flex-col gap-3 transition-all">
      {/* Header row */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-dos-text leading-snug truncate group-hover:text-dos-accent transition-colors">{project.name}</h3>
          {project.goal && (
            <p className="text-xs text-dos-muted mt-1 line-clamp-2 leading-relaxed">{project.goal}</p>
          )}
        </div>
        <span className={`shrink-0 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md border ${cfg.color} ${cfg.bg} ${cfg.border}`}>
          {cfg.label}
        </span>
      </div>

      {/* Progress */}
      <div>
        <div className="flex items-center justify-between text-[10px] text-dos-muted mb-1">
          <span>{project.resolved_count || 0} / {tc || 0} tasks resolved</span>
          <span className="font-mono font-bold text-dos-text">{pct}%</span>
        </div>
        <div className="h-1.5 bg-dos-surface2 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-700 ${project.blocked_count > 0 ? 'bg-dos-warning' : 'bg-dos-accent'}`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {/* Meta row */}
      <div className="flex items-center gap-3 text-[10px] text-dos-muted">
        <span className="flex items-center gap-1">
          <Layers size={9} />
          {tc || 0} tasks
        </span>
        {(project.blocked_count || 0) > 0 && (
          <span className="flex items-center gap-1 text-dos-danger">
            <AlertTriangle size={9} />
            {project.blocked_count} blocked
          </span>
        )}
        {project.content_file_count > 0 && (
          <span className="flex items-center gap-1">
            <BarChart2 size={9} />
            {project.content_file_count} docs
          </span>
        )}
        <span className="ml-auto">{relativeDate(project.updated_at)}</span>
      </div>

      {/* Footer: owner + actions */}
      <div className="flex items-center justify-between pt-2 border-t border-dos-border">
        {owner ? (
          <div className="flex items-center gap-1.5">
            <div className="w-5 h-5 rounded-full bg-dos-accent/20 border border-dos-accent/30 flex items-center justify-center text-[9px] font-bold text-dos-accent">
              {initials}
            </div>
            <span className="text-[10px] text-dos-muted">{owner.name}</span>
          </div>
        ) : <div />}

        <div className="flex items-center gap-1.5">
          <Link
            to={`/execution/map`}
            className="flex items-center gap-1 px-2 py-1 rounded-md bg-dos-surface2 border border-dos-border text-dos-muted hover:text-dos-text text-[10px] transition-all"
          >
            <Map size={9} />
            Map
          </Link>
          <Link
            to={`/execution/projects/${project.id}`}
            className="flex items-center gap-1 px-2 py-1 rounded-md bg-dos-accent/10 border border-dos-accent/20 text-dos-accent hover:bg-dos-accent hover:text-white text-[10px] font-medium transition-all"
          >
            Details
            <ChevronRight size={9} />
          </Link>
        </div>
      </div>
    </div>
  );
}

function ProjectSkeleton() {
  return (
    <div className="card animate-pulse space-y-3">
      <div className="h-4 bg-dos-surface2 rounded w-3/4" />
      <div className="h-3 bg-dos-surface2 rounded w-full" />
      <div className="h-1.5 bg-dos-surface2 rounded-full" />
      <div className="h-3 bg-dos-surface2 rounded w-1/2" />
    </div>
  );
}

export default function Projects() {
  const { data: appData } = useWorkspaceData();
  const queryClient = useQueryClient();
  const { currentUserId } = useApp();
  const [viewScope, setViewScope] = useWorkspaceViewScope();
  const { canBroadenScope, broadScopeTarget } = useLeadershipCapabilities();
  const [showNewModal, setShowNewModal] = useState(false);
  const [showCampaignModal, setShowCampaignModal] = useState(false);
  const [showCreateDropdown, setShowCreateDropdown] = useState(false);
  const [pendingWorkspace, setPendingWorkspace] = useState(null); // { projectId, project, preferredTemplate? }
  const [deptFilter, setDeptFilter] = useState('all');

  // Reset dept filter whenever the active user changes
  useEffect(() => { setDeptFilter('all'); }, [currentUserId]);

  const { data: projectsData, isLoading } = useQuery({
    queryKey: ['projects', currentUserId],
    queryFn: () => fetchAuthJSON(`${API}/projects?user_id=${currentUserId}`),
    enabled: !!currentUserId,
  });

  const projects = projectsData?.projects || [];
  const members = appData?.team_members || [];

  const currentMember = members.find((m) => m.id === currentUserId);
  const isCEO      = currentMember?.role_type === 'ceo';
  const isPM       = currentMember?.role_type === 'pm';
  const isTeamLead = currentMember?.role_type === 'team_lead';

  // Derive a project's department from its owner's membership record.
  // Projects are always owned by a department member (not CEO), so this is reliable.
  const getProjectDept = (p) => members.find((m) => m.id === p.owner_id)?.department || null;

  // Department filter options:
  //   CEO       — all unique departments across all visible projects (sees all 4)
  //   PM        — departments from all their visible projects (they're stakeholders on all returned)
  //   Team lead — departments from their visible projects (scoped to their dept already)
  //
  // Since the backend already filters projects by user visibility, every project
  // in `projects` is one this user can see. We just derive unique departments from them.
  const projectsForScope = useMemo(() => {
    if (!canBroadenScope) return projects;
    if (viewScope === 'organization') return projects;
    if (viewScope === 'department') {
      const d = currentMember?.department;
      if (!d) return projects.filter((p) => projectInvolvesUser(p, currentUserId));
      return projects.filter((p) => deptMatches(d, getProjectDept(p)));
    }
    return projects.filter((p) => projectInvolvesUser(p, currentUserId));
  }, [projects, canBroadenScope, viewScope, currentUserId, currentMember?.department, members]);

  const filterDepts = useMemo(() => {
    if (isCEO || isPM || isTeamLead) {
      return [...new Set(projectsForScope.map(getProjectDept).filter(Boolean))].sort();
    }
    return [];
  }, [projectsForScope, members, isCEO, isPM, isTeamLead]);

  // Apply department filter — available for CEO, PM, and team leads
  const displayProjects = (isCEO || isPM || isTeamLead) && deptFilter !== 'all' && filterDepts.length > 0
    ? projectsForScope.filter((p) => getProjectDept(p) === deptFilter)
    : projectsForScope;

  const stats = {
    total: displayProjects.length,
    active: displayProjects.filter((p) => p.status === 'active').length,
    totalTasks: displayProjects.reduce((s, p) => s + (p.task_count ?? p.node_count ?? 0), 0),
    totalBlocked: displayProjects.reduce((s, p) => s + (p.blocked_count || 0), 0),
  };

  return (
    <div className="min-h-screen bg-dos-bg w-full min-w-0">
      <PageHeader
        title="Projects"
        subtitle={
          canBroadenScope && viewScope === 'personal'
            ? `${stats.active} active in your projects · ${stats.totalTasks} tasks`
            : `${stats.active} active · ${stats.totalTasks} tasks tracked`
        }
      >
        <div className="flex flex-wrap items-center gap-2 justify-end">
          <WorkspaceScopeToggle
            value={viewScope}
            onChange={setViewScope}
            canShow={canBroadenScope}
            broadScopeTarget={broadScopeTarget}
          />
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowCreateDropdown((v) => !v)}
              onBlur={() => setTimeout(() => setShowCreateDropdown(false), 150)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-dos-accent text-white text-xs font-medium hover:bg-dos-accent/80 transition-all"
            >
              <Plus size={12} />
              New
              <ChevronDown size={10} className={`transition-transform ${showCreateDropdown ? 'rotate-180' : ''}`} />
            </button>
            {showCreateDropdown && (
              <div className="absolute right-0 top-full mt-1 w-52 rounded-lg border border-dos-border bg-dos-surface shadow-xl z-50 py-1 overflow-hidden">
                <button
                  type="button"
                  onClick={() => { setShowCreateDropdown(false); setShowNewModal(true); }}
                  className="w-full text-left px-3.5 py-2.5 text-xs text-dos-text hover:bg-dos-accent/10 transition-colors flex items-center gap-2"
                >
                  <span className="text-sm">⚙️</span>
                  <span><span className="font-medium">New Project</span><br /><span className="text-[10px] text-dos-muted">Engineering, product, or general</span></span>
                </button>
                <div className="h-px bg-dos-border mx-2" />
                <button
                  type="button"
                  onClick={() => { setShowCreateDropdown(false); setShowCampaignModal(true); }}
                  className="w-full text-left px-3.5 py-2.5 text-xs text-dos-text hover:bg-dos-accent/10 transition-colors flex items-center gap-2"
                >
                  <span className="text-sm">💼</span>
                  <span><span className="font-medium">New Campaign</span><br /><span className="text-[10px] text-dos-muted">Sales pipeline &amp; CRM flow</span></span>
                </button>
              </div>
            )}
          </div>
        </div>
      </PageHeader>

      <div className="p-6 lg:p-8 w-full min-w-0 space-y-6">
        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { label: 'Total Projects', value: stats.total, color: 'text-dos-text' },
            { label: 'Active', value: stats.active, color: 'text-dos-accent' },
            { label: 'Total Tasks', value: stats.totalTasks, color: 'text-dos-blue' },
            { label: 'Blocked', value: stats.totalBlocked, color: 'text-dos-danger' },
          ].map(({ label, value, color }) => (
            <div key={label} className="card text-center">
              <div className={`text-3xl font-bold font-mono ${color}`}>{value}</div>
              <div className="text-xs text-dos-muted mt-1">{label}</div>
            </div>
          ))}
        </div>

        {/* Department filter — CEO/PM/team lead can filter by department */}
        {(isCEO || isPM || isTeamLead) && filterDepts.length > 1 && (
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs text-dos-muted shrink-0">
              {isCEO ? 'Department:' : 'My teams:'}
            </span>
            <div className="flex gap-1 flex-wrap">
              <button
                onClick={() => setDeptFilter('all')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-all ${
                  deptFilter === 'all' ? 'bg-dos-accent text-white' : 'text-dos-muted hover:text-dos-text hover:bg-dos-surface2 border border-dos-border'
                }`}
              >
                All
              </button>
              {filterDepts.map((dept) => (
                <button
                  key={dept}
                  onClick={() => setDeptFilter(dept)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-all ${
                    deptFilter === dept ? 'bg-dos-accent text-white' : 'text-dos-muted hover:text-dos-text hover:bg-dos-surface2 border border-dos-border'
                  }`}
                >
                  {dept}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Project grid */}
        {isLoading ? (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1,2,3].map((i) => <ProjectSkeleton key={i} />)}
          </div>
        ) : displayProjects.length === 0 ? (
          <div className="card text-center py-16">
            <Layers size={32} className="text-dos-muted mx-auto mb-3 opacity-40" />
            <div className="text-sm font-medium text-dos-text mb-1">
              {deptFilter !== 'all' ? `No projects in ${deptFilter}` : 'No projects assigned'}
            </div>
            <div className="text-xs text-dos-muted mb-4">Projects you own, are a stakeholder in, or have active tasks in will appear here</div>
            <button onClick={() => setShowNewModal(true)} className="btn-primary text-xs inline-flex items-center gap-1.5">
              <Plus size={12} /> New Project
            </button>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {displayProjects.map((p) => <ProjectCard key={p.id} project={p} members={members} />)}
          </div>
        )}
      </div>

      {showNewModal && (
        <NewProjectModal
          members={members}
          onClose={() => setShowNewModal(false)}
          onSuccess={(result) => {
            setShowNewModal(false);
            queryClient.invalidateQueries({ queryKey: ['projects', currentUserId] });
            if (result?.launchWorkspace && result.project) {
              setPendingWorkspace({ projectId: result.projectId, project: result.project });
            }
          }}
        />
      )}
      {showCampaignModal && (
        <NewCampaignModal
          members={members}
          onClose={() => setShowCampaignModal(false)}
          onSuccess={(result) => {
            setShowCampaignModal(false);
            queryClient.invalidateQueries({ queryKey: ['projects', currentUserId] });
            if (result?.launchWorkspace && result.project) {
              setPendingWorkspace({ projectId: result.projectId, project: result.project, preferredTemplate: result.preferredTemplate });
            }
          }}
        />
      )}
      {pendingWorkspace && (
        <SetupWorkspaceModal
          projectId={pendingWorkspace.projectId}
          project={pendingWorkspace.project}
          preferredTemplate={pendingWorkspace.preferredTemplate}
          onClose={() => setPendingWorkspace(null)}
          onSuccess={() => {
            setPendingWorkspace(null);
            queryClient.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
            queryClient.invalidateQueries({ queryKey: ['projects', currentUserId] });
          }}
        />
      )}
      <AssistantFab />
    </div>
  );
}
