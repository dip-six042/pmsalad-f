import React from 'react';
import { User, Building2, Users } from 'lucide-react';

function CountBadge({ count }) {
  if (count == null || count <= 0) return null;
  const label = count > 99 ? '99+' : String(count);
  return (
    <span
      className="absolute -top-1 -right-1 min-w-[1.125rem] h-[1.125rem] px-0.5 flex items-center justify-center rounded-full bg-dos-warning text-[9px] font-bold text-white leading-none shadow-sm border border-dos-surface"
      aria-hidden
    >
      {label}
    </span>
  );
}

/**
 * My workspace vs Department OR Organization (depends on broadScopeTarget from useLeadershipCapabilities).
 * Optional pending counts for Active approval items per scope (Approvals page).
 */
export default function WorkspaceScopeToggle({
  value,
  onChange,
  canShow,
  broadScopeTarget,
  personalPendingCount,
  broadPendingCount,
}) {
  if (!canShow || !broadScopeTarget) return null;

  const isOrg = broadScopeTarget === 'organization';
  const broadLabel = isOrg ? 'Organization' : 'Department';
  const broadActive = value === broadScopeTarget;

  return (
    <div className="flex items-center gap-2 flex-wrap" role="group" aria-label="Workspace view">
      <span className="text-[10px] font-semibold uppercase tracking-wider text-dos-muted hidden sm:inline">View</span>
      <div className="flex rounded-lg border border-dos-border overflow-hidden p-0.5 bg-dos-surface2/80">
        <button
          type="button"
          onClick={() => onChange('personal')}
          className={`relative flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-[10px] sm:text-xs font-semibold rounded-md transition-colors ${
            value === 'personal' ? 'bg-dos-accent text-white' : 'text-dos-muted hover:text-dos-text'
          }`}
          aria-label={
            personalPendingCount > 0
              ? `My workspace, ${personalPendingCount} active items`
              : 'My workspace'
          }
        >
          <User size={12} className="shrink-0" />
          <span className="sm:hidden">Mine</span>
          <span className="hidden sm:inline">My workspace</span>
          <CountBadge count={personalPendingCount} />
        </button>
        <button
          type="button"
          onClick={() => onChange(broadScopeTarget)}
          className={`relative flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-[10px] sm:text-xs font-semibold rounded-md transition-colors ${
            broadActive ? 'bg-dos-accent text-white' : 'text-dos-muted hover:text-dos-text'
          }`}
          aria-label={
            broadPendingCount > 0
              ? `${broadLabel}, ${broadPendingCount} active items`
              : broadLabel
          }
        >
          {isOrg ? <Building2 size={12} className="shrink-0" /> : <Users size={12} className="shrink-0" />}
          <span className="sm:hidden">{isOrg ? 'Org' : 'Dept'}</span>
          <span className="hidden sm:inline">{broadLabel}</span>
          <CountBadge count={broadPendingCount} />
        </button>
      </div>
    </div>
  );
}
