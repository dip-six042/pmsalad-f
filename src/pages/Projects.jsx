import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Map, Plus, AlertTriangle, CheckCircle, Clock, Layers, ChevronRight, BarChart2 } from 'lucide-react';
import { useDummyData, API } from '../data/useDummyData';
import { fetchAuthJSON } from '../lib/apiClient';
import { PageHeader } from '../components/SharedComponents';
import NewProjectModal from '../components/NewProjectModal';
import AssistantFab from '../components/AssistantFab';

const STATUS_CONFIG = {
  draft:     { label: 'Draft',     color: 'text-dos-muted',   bg: 'bg-dos-muted/10',    border: 'border-dos-muted/20' },
  active:    { label: 'Active',    color: 'text-dos-accent',  bg: 'bg-dos-accent/10',   border: 'border-dos-accent/20' },
  on_hold:   { label: 'On Hold',   color: 'text-dos-warning', bg: 'bg-dos-warning/10',  border: 'border-dos-warning/20' },
  completed: { label: 'Completed', color: 'text-dos-success', bg: 'bg-dos-success/10',  border: 'border-dos-success/20' },
  cancelled: { label: 'Cancelled', color: 'text-dos-danger',  bg: 'bg-dos-danger/10',   border: 'border-dos-danger/20' },
};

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
  const pct = project.node_count ? Math.round((project.resolved_count / project.node_count) * 100) : 0;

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
          <span>{project.resolved_count || 0} / {project.node_count || 0} nodes resolved</span>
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
          {project.node_count || 0} nodes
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
  const { data: appData } = useDummyData();
  const queryClient = useQueryClient();
  const [showNewModal, setShowNewModal] = useState(false);

  const { data: projectsData, isLoading } = useQuery({
    queryKey: ['projects'],
    queryFn: () => fetchAuthJSON(`${API}/projects`),
  });

  const projects = projectsData?.projects || [];
  const members = appData?.team_members || [];

  const stats = {
    total: projects.length,
    active: projects.filter((p) => p.status === 'active').length,
    totalNodes: projects.reduce((s, p) => s + (p.node_count || 0), 0),
    totalBlocked: projects.reduce((s, p) => s + (p.blocked_count || 0), 0),
  };

  return (
    <div className="min-h-screen bg-dos-bg w-full min-w-0">
      <PageHeader title="Projects" subtitle={`${stats.active} active · ${stats.totalNodes} nodes tracked`}>
        <button
          onClick={() => setShowNewModal(true)}
          className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-dos-accent text-white text-xs font-medium hover:bg-dos-accent/80 transition-all"
        >
          <Plus size={12} />
          New Project
        </button>
      </PageHeader>

      <div className="p-6 lg:p-8 w-full min-w-0 space-y-6">
        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { label: 'Total Projects', value: stats.total, color: 'text-dos-text' },
            { label: 'Active', value: stats.active, color: 'text-dos-accent' },
            { label: 'Total Nodes', value: stats.totalNodes, color: 'text-dos-blue' },
            { label: 'Blocked', value: stats.totalBlocked, color: 'text-dos-danger' },
          ].map(({ label, value, color }) => (
            <div key={label} className="card text-center">
              <div className={`text-3xl font-bold font-mono ${color}`}>{value}</div>
              <div className="text-xs text-dos-muted mt-1">{label}</div>
            </div>
          ))}
        </div>

        {/* Project grid */}
        {isLoading ? (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1,2,3].map((i) => <ProjectSkeleton key={i} />)}
          </div>
        ) : projects.length === 0 ? (
          <div className="card text-center py-16">
            <Layers size={32} className="text-dos-muted mx-auto mb-3 opacity-40" />
            <div className="text-sm font-medium text-dos-text mb-1">No projects yet</div>
            <div className="text-xs text-dos-muted mb-4">Create your first project to start tracking execution</div>
            <button onClick={() => setShowNewModal(true)} className="btn-primary text-xs inline-flex items-center gap-1.5">
              <Plus size={12} /> New Project
            </button>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {projects.map((p) => <ProjectCard key={p.id} project={p} members={members} />)}
          </div>
        )}
      </div>

      {showNewModal && (
        <NewProjectModal
          members={members}
          onClose={() => setShowNewModal(false)}
          onSuccess={() => {
            setShowNewModal(false);
            queryClient.invalidateQueries({ queryKey: ['projects'] });
          }}
        />
      )}
      <AssistantFab />
    </div>
  );
}
