// ============================================================================
// KanbanBoard — Jira-grade board view over PMSalad dependency nodes
//
// Architecture: Kanban tickets ARE PMSalad nodes — same underlying record,
// different rendering lens. Dragging a card calls PATCH /api/kanban/tasks/:id/status
// which updates workflow_status + maps to core status + triggers all downstream
// intelligence (escalations, OKR scores, dependency graph).
//
// View toggle: Kanban ↔ Map ↔ List — three lenses, one dataset.
// ============================================================================
import React, { useState, useRef, useCallback, useMemo, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Plus, Map as MapIcon, LayoutList, Kanban, ChevronDown, Flag, Calendar, User,
  AlertTriangle, CheckCircle, Circle, Clock, Link2, CheckSquare, X,
  Layers, ZoomIn, Filter, Search, Bug, Zap, Star, Package, Sparkles, GitBranch, Info,
  DollarSign, Building2, TrendingUp, Users, BarChartHorizontal,
} from 'lucide-react';
import { useWorkspaceData, BOOTSTRAP_QUERY_KEY } from '../data/useWorkspaceData';
import UserAvatar from '../components/UserAvatar';
import { fetchAuthJSON, API } from '../lib/apiClient';
import { NOTIFY_COLS, COMPLETION_REVIEW_COLS, DONE_COLS, BlockedSuggestionModal, NotifyTransitionModal, CompletionReviewModal, DoneBlockedToast } from '../components/StatusModals';
import { useApp } from '../context/AppContext';
import { useWorkspacePersona } from '../hooks/useWorkspacePersona';
import { WORKSPACE_ROLE, ORG_FULL_ACCESS_ROLES } from '../lib/workspaceRole';
import { useTerminology } from '../hooks/useTerminology';
import TicketDetailPanel from '../components/TicketDetailPanel';
import CreateTicketModal from '../components/CreateTicketModal';
import SalesContactsTab from '../components/SalesContactsTab';
import SalesConversionsTab from '../components/SalesConversionsTab';
import GanttView from './GanttView';

// ── Constants ─────────────────────────────────────────────────────────────────
const CATEGORY_CONFIG = {
  startup:    { label: 'Startup',    color: '#3B82F6' },
  smb:        { label: 'SMB',        color: '#22C55E' },
  mid_market: { label: 'Mid-market', color: '#F59E0B' },
  enterprise: { label: 'Enterprise', color: '#8B5CF6' },
};

const PRIORITY_CONFIG = {
  urgent: { label: 'Urgent', color: '#EF4444', icon: '🔴' },
  high:   { label: 'High',   color: '#F97316', icon: '🟠' },
  medium: { label: 'Medium', color: '#F59E0B', icon: '🟡' },
  low:    { label: 'Low',    color: '#6B7280', icon: '⚪' },
};

const TICKET_TYPE_ICON = {
  task:    ({ size = 10 }) => <span style={{ fontSize: size, color: '#3B82F6' }}>T</span>,
  bug:     ({ size = 10 }) => <Bug size={size} style={{ color: '#EF4444' }} />,
  feature: ({ size = 10 }) => <Zap size={size} style={{ color: '#8B5CF6' }} />,
  story:   ({ size = 10 }) => <Star size={size} style={{ color: '#14B8A6' }} />,
  epic:    ({ size = 10 }) => <Package size={size} style={{ color: '#F59E0B' }} />,
};

const LABEL_COLORS = [
  '#3B82F6', '#8B5CF6', '#14B8A6', '#F59E0B', '#EF4444',
  '#22C55E', '#EC4899', '#6B7280', '#F97316', '#06B6D4',
];
function labelColor(l) {
  let h = 0;
  for (const c of l) h = (h * 31 + c.charCodeAt(0)) & 0xffffffff;
  return LABEL_COLORS[Math.abs(h) % LABEL_COLORS.length];
}

/**
 * Merge PATCH /kanban/tasks/:id/status result into the board query cache.
 * Refetch right after PATCH can still return a pre-persist workspace snapshot from Mongo
 * (tenant save runs on response finish), which would snap the card back — reconciliation fixes that.
 */
function reconcileKanbanBoardAfterDrop(prev, cardId, targetColumnId, cardSnapshot, serverTask) {
  if (!prev?.columns || !cardId || !targetColumnId) return prev;
  const targetIdx = prev.columns.findIndex((c) => c.id === targetColumnId);
  if (targetIdx < 0) return prev;

  const snap = cardSnapshot && typeof cardSnapshot === 'object' ? cardSnapshot : {};
  const server = serverTask && typeof serverTask === 'object' ? serverTask : {};
  const merged = {
    ...snap,
    ...server,
    id: cardId,
    workflow_status: targetColumnId,
  };
  merged.subtask_count = (merged.ai_subtasks || []).length;
  merged.dependency_count = (merged.depends_on || []).length;
  if (snap.owner != null) merged.owner = snap.owner;

  const columns = prev.columns.map((col) => ({
    ...col,
    cards: (Array.isArray(col.cards) ? col.cards : []).filter((c) => c.id !== cardId),
  }));
  const targetCol = columns[targetIdx];
  const cards = [merged, ...targetCol.cards];
  return { ...prev, columns: columns.map((c, i) => (i === targetIdx ? { ...c, cards } : c)) };
}

// CreateTicketModal is imported from components/CreateTicketModal.jsx above

// ── Kanban Card ───────────────────────────────────────────────────────────────
function KanbanCard({ card, onDragStart, onDragEnd, onClick, isDragging, canDrag, isSyncing = false, isSalesWorkspace = false }) {
  const priority = PRIORITY_CONFIG[card.priority] || PRIORITY_CONFIG.medium;
  const TypeIcon = TICKET_TYPE_ICON[card.ticket_type] || TICKET_TYPE_ICON.task;
  const isOverdue = card.due_date && new Date(card.due_date) < new Date() && card.status !== 'resolved';
  const isBlocked = card.status === 'blocked' || card.workflow_status === 'blocked';

  const wrapperClass = `group relative bg-white border rounded-xl px-3.5 py-3 transition-all select-none ${
    isDragging
      ? 'opacity-40 scale-95 border-dos-border'
      : isBlocked
        ? 'border-dos-danger/30 hover:border-dos-danger/50 hover:-translate-y-px'
        : 'border-dos-border/60 hover:border-dos-accent/40 hover:-translate-y-px'
  } ${canDrag ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'}`;

  const formatCurrency = (val, cur = 'USD') => {
    if (!val) return null;
    try { return new Intl.NumberFormat('en-US', { style: 'currency', currency: cur, maximumFractionDigits: 0 }).format(val); }
    catch { return `${cur} ${val}`; }
  };

  if (isSalesWorkspace) {
    const companyInitials = (card.company_name || '').split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
    return (
      <div
        draggable={canDrag}
        onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; onDragStart(card.id); }}
        onDragEnd={onDragEnd}
        onClick={() => onClick(card.id)}
        className={wrapperClass}
        style={{ boxShadow: isDragging ? 'none' : '0 1px 3px rgba(0,0,0,0.06)' }}
      >
        {/* Labels */}
        {(card.labels || []).length > 0 && (
          <div className="flex flex-wrap gap-1 mb-2">
            {card.labels.slice(0, 3).map((l) => (
              <span key={l} style={{ background: `${labelColor(l)}18`, color: labelColor(l), borderRadius: 3, padding: '1px 5px', fontSize: 9, fontWeight: 600, letterSpacing: '0.02em' }}>{l}</span>
            ))}
          </div>
        )}

        {/* Company row */}
        {card.company_name && (
          <div className="flex items-center gap-1.5 mb-1.5">
            {card.company_logo ? (
              <img src={card.company_logo} alt="" className="w-4 h-4 rounded object-cover shrink-0" />
            ) : (
              <div className="w-4 h-4 rounded bg-dos-accent/15 text-dos-accent flex items-center justify-center shrink-0" style={{ fontSize: 7, fontWeight: 700 }}>{companyInitials}</div>
            )}
            <span className="text-[10px] font-semibold text-dos-text truncate">{card.company_name}</span>
          </div>
        )}

        {/* Title */}
        <div className="text-xs font-medium text-dos-text leading-snug mb-2 group-hover:text-dos-accent transition-colors pr-2">
          {isBlocked && <AlertTriangle size={10} className="inline mr-1 text-dos-danger shrink-0" />}
          {card.title}
        </div>

        {/* Product */}
        {card.product_sold && (
          <div className="text-[9px] text-dos-muted mb-1.5 truncate">{card.product_sold}</div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {card.expected_close_date && (
              <span className="flex items-center gap-0.5 text-[9px] text-dos-muted">
                <Calendar size={9} />
                {new Date(card.expected_close_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
              </span>
            )}
            {card.deal_value > 0 && (
              <span className="text-[9px] font-semibold text-emerald-600">
                {formatCurrency(card.deal_value, card.deal_currency)}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {card.company_category && (() => {
              const cat = CATEGORY_CONFIG[card.company_category] || { label: card.company_category, color: '#6B7280' };
              return (
                <span style={{ background: `${cat.color}18`, color: cat.color, borderRadius: 3, padding: '1px 5px', fontSize: 9, fontWeight: 600 }}>
                  {cat.label}
                </span>
              );
            })()}
            {card.has_inference && (
              <span title="AI inferred a status change — click to review"><Info size={11} className="text-dos-warning" /></span>
            )}
            {card.suggestion_count > 0 && (
              <span title={`${card.suggestion_count} AI suggestion${card.suggestion_count === 1 ? '' : 's'} — click to review`}>
                <Info size={11} className="text-dos-accent" />
              </span>
            )}
            {card.owner && <UserAvatar userId={card.owner.id} name={card.owner.name} size={17} />}
          </div>
        </div>
        {isSyncing && (
          <div className="absolute bottom-2 right-2 text-[9px] text-dos-accent bg-dos-accent/10 border border-dos-accent/25 rounded px-1.5 py-0.5" />
        )}
      </div>
    );
  }

  // ── Standard engineering card ──
  return (
    <div
      draggable={canDrag}
      onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; onDragStart(card.id); }}
      onDragEnd={onDragEnd}
      onClick={() => onClick(card.id)}
      className={wrapperClass}
      style={{ boxShadow: isDragging ? 'none' : '0 1px 3px rgba(0,0,0,0.06)' }}
    >
      {/* Labels row */}
      {(card.labels || []).length > 0 && (
        <div className="flex flex-wrap gap-1 mb-2">
          {card.labels.slice(0, 3).map((l) => (
            <span
              key={l}
              style={{ background: `${labelColor(l)}18`, color: labelColor(l), borderRadius: 3, padding: '1px 5px', fontSize: 9, fontWeight: 600, letterSpacing: '0.02em' }}
            >
              {l}
            </span>
          ))}
          {card.labels.length > 3 && (
            <span style={{ fontSize: 9, color: 'var(--dos-muted)' }}>+{card.labels.length - 3}</span>
          )}
        </div>
      )}

      {/* Title */}
      <div className="text-xs font-medium text-dos-text leading-snug mb-2.5 group-hover:text-dos-accent transition-colors pr-2">
        {isBlocked && <AlertTriangle size={10} className="inline mr-1 text-dos-danger shrink-0" />}
        {card.title}
      </div>

      {/* Footer row */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {/* Ticket type + ID */}
          <div className="flex items-center gap-1">
            <TypeIcon size={9} />
            {card.ticket_id && (
              <span className="text-[9px] font-mono text-dos-muted">{card.ticket_id}</span>
            )}
          </div>

          {/* Due date */}
          {card.due_date && (
            <span className={`flex items-center gap-0.5 text-[9px] ${isOverdue ? 'text-dos-danger font-medium' : 'text-dos-muted'}`}>
              <Calendar size={9} />
              {new Date(card.due_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
            </span>
          )}

          {/* Subtasks */}
          {card.subtask_count > 0 && (
            <span className="flex items-center gap-0.5 text-[9px] text-dos-muted">
              <CheckSquare size={9} />
              {card.subtask_count}
            </span>
          )}

          {/* Downstream dependents */}
          {card.downstream_count > 0 && (
            <span className="flex items-center gap-0.5 text-[9px] text-dos-warning">
              <Link2 size={9} />
              {card.downstream_count}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* AI status inference indicator */}
          {card.has_inference && (
            <span title="AI inferred a status change from a meeting — click to review">
              <Info size={11} className="text-dos-warning" />
            </span>
          )}
          {/* AI suggestions indicator (duplicate merges, status updates, subtasks) */}
          {card.suggestion_count > 0 && (
            <span title={`${card.suggestion_count} AI suggestion${card.suggestion_count === 1 ? '' : 's'} — click to review`}>
              <Info size={11} className="text-dos-accent" />
            </span>
          )}
          {/* Priority dot */}
          <span style={{ width: 6, height: 6, borderRadius: '50%', background: priority.color, flexShrink: 0 }} title={priority.label} />
          {/* Assignee avatar */}
          {card.owner && <UserAvatar userId={card.owner.id} name={card.owner.name} size={17} />}
        </div>
      </div>

      {/* Story points badge */}
      {card.story_points && (
        <div className="absolute top-2.5 right-2.5 text-[9px] font-mono text-dos-muted bg-dos-surface2 rounded px-1">
          {card.story_points}
        </div>
      )}
      {isSyncing && (
        <div className="absolute bottom-2 right-2 text-[9px] text-dos-accent bg-dos-accent/10 border border-dos-accent/25 rounded px-1.5 py-0.5">
        </div>
      )}
    </div>
  );
}

// ── Kanban Column ─────────────────────────────────────────────────────────────
function KanbanColumn({ column, cards, onDrop, onDragOver, onCardDragStart, onCardDragEnd, draggedId, onCardClick, onCreateInColumn, isLast, canMoveCard, syncingCardIds, isSalesWorkspace = false }) {
  const [isDragTarget, setIsDragTarget] = useState(false);

  function handleDragOver(e) {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    setIsDragTarget(true);
    onDragOver();
  }
  function handleDragLeave() { setIsDragTarget(false); }
  function handleDrop(e) {
    e.preventDefault();
    setIsDragTarget(false);
    onDrop(column.id);
  }

  const headerDot = { backgroundColor: column.color, width: 8, height: 8, borderRadius: '50%', flexShrink: 0 };

  return (
    <div
      className={`flex flex-col min-w-[252px] max-w-[252px] rounded-lg transition-all ${isDragTarget ? 'ring-2 ring-inset ring-dos-accent/30' : ''}`}
      style={{
        background: isDragTarget ? 'rgba(224,26,89,0.06)' : 'rgba(224,26,89,0.03)',
        borderRight: isLast ? 'none' : '1px solid rgba(224,26,89,0.10)',
        minHeight: '100%',
      }}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Column header */}
      <div className="flex items-center justify-between px-3 py-2.5 mb-1">
        <div className="flex items-center gap-2">
          <span style={headerDot} />
          <span className="text-xs font-semibold text-dos-text tracking-wide">{column.label}</span>
          <span className="text-[10px] text-dos-muted bg-dos-surface2 px-1.5 py-0.5 rounded-md font-mono">{cards.length}</span>
        </div>
        <button
          type="button"
          onClick={() => onCreateInColumn(column.id)}
          className="p-1 rounded-md hover:bg-dos-surface2 text-dos-muted hover:text-dos-text transition-colors"
          title={`Add to ${column.label}`}
        >
          <Plus size={12} />
        </button>
      </div>

      {/* Cards */}
      <div className="flex flex-col gap-2 px-2 pb-3 flex-1 min-h-[80px] overflow-y-auto">
        {cards.map((card) => (
          <KanbanCard
            key={card.id}
            card={card}
            onDragStart={onCardDragStart}
            onDragEnd={onCardDragEnd}
            onClick={onCardClick}
            isDragging={draggedId === card.id}
            canDrag={canMoveCard(card)}
            isSyncing={syncingCardIds?.has(card.id)}
            isSalesWorkspace={isSalesWorkspace}
          />
        ))}
        {cards.length === 0 && (
          <div
            className={`flex items-center justify-center h-16 rounded-lg border-2 border-dashed transition-all ${
              isDragTarget ? 'border-dos-accent/40 text-dos-accent' : 'border-dos-border/30 text-dos-muted/40'
            }`}
          >
            <span className="text-[10px]">{isDragTarget ? 'Drop here' : 'Empty'}</span>
          </div>
        )}
      </div>
    </div>
  );
}

// ── List View (fallback) ──────────────────────────────────────────────────────
function ListView({ columns, members, onCardClick, isSalesWorkspace = false }) {
  const allCards = columns.flatMap((col) =>
    col.cards.map((c) => ({ ...c, column: col }))
  );

  const formatCurrency = (val, cur = 'USD') => {
    if (!val) return '—';
    try { return new Intl.NumberFormat('en-US', { style: 'currency', currency: cur, maximumFractionDigits: 0 }).format(val); }
    catch { return `${cur} ${val}`; }
  };

  return (
    <div className="w-full overflow-x-auto">
      <table className="w-full text-xs">
        <thead>
          <tr className="border-b border-dos-border">
            {isSalesWorkspace ? (
              <>
                <th className="text-left px-3 py-2.5 text-[10px] text-dos-muted uppercase tracking-wider font-semibold">Company</th>
                <th className="text-left px-3 py-2.5 text-[10px] text-dos-muted uppercase tracking-wider font-semibold">Title</th>
                <th className="text-left px-3 py-2.5 text-[10px] text-dos-muted uppercase tracking-wider font-semibold">Status</th>
                <th className="text-left px-3 py-2.5 text-[10px] text-dos-muted uppercase tracking-wider font-semibold">Assignee</th>
                <th className="text-right px-3 py-2.5 text-[10px] text-dos-muted uppercase tracking-wider font-semibold">Deal Value</th>
                <th className="text-left px-3 py-2.5 text-[10px] text-dos-muted uppercase tracking-wider font-semibold">Expected Close</th>
              </>
            ) : (
              <>
                <th className="text-left px-3 py-2.5 text-[10px] text-dos-muted uppercase tracking-wider font-semibold">Ticket</th>
                <th className="text-left px-3 py-2.5 text-[10px] text-dos-muted uppercase tracking-wider font-semibold">Title</th>
                <th className="text-left px-3 py-2.5 text-[10px] text-dos-muted uppercase tracking-wider font-semibold">Status</th>
                <th className="text-left px-3 py-2.5 text-[10px] text-dos-muted uppercase tracking-wider font-semibold">Assignee</th>
                <th className="text-left px-3 py-2.5 text-[10px] text-dos-muted uppercase tracking-wider font-semibold">Priority</th>
                <th className="text-left px-3 py-2.5 text-[10px] text-dos-muted uppercase tracking-wider font-semibold">Due</th>
                <th className="text-right px-3 py-2.5 text-[10px] text-dos-muted uppercase tracking-wider font-semibold">Pts</th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {allCards.map((card) => {
            const priority = PRIORITY_CONFIG[card.priority] || PRIORITY_CONFIG.medium;
            const owner = card.owner;
            const isOverdue = card.due_date && new Date(card.due_date) < new Date() && card.status !== 'resolved';

            if (isSalesWorkspace) {
              const companyInitials = (card.company_name || '').split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
              return (
                <tr key={card.id} onClick={() => onCardClick(card.id)} className="border-b border-dos-border/50 hover:bg-dos-surface2 cursor-pointer transition-colors">
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-1.5">
                      {card.company_logo ? (
                        <img src={card.company_logo} alt="" className="w-4 h-4 rounded object-cover" />
                      ) : card.company_name ? (
                        <div className="w-4 h-4 rounded bg-dos-accent/15 text-dos-accent flex items-center justify-center" style={{ fontSize: 7, fontWeight: 700 }}>{companyInitials}</div>
                      ) : null}
                      <span className="text-dos-text font-medium truncate max-w-32">{card.company_name || '—'}</span>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-dos-text font-medium max-w-72 truncate">{card.title}</td>
                  <td className="px-3 py-2.5">
                    <span style={{ background: `${card.column.color}18`, color: card.column.color, borderRadius: 4, padding: '1px 7px', fontSize: 10, fontWeight: 500 }}>
                      {card.column.label}
                    </span>
                  </td>
                  <td className="px-3 py-2.5">
                    {owner ? (
                      <div className="flex items-center gap-1.5">
                        <UserAvatar userId={owner.id} name={owner.name} size={16} />
                        <span className="text-dos-text truncate max-w-24">{owner.name.split(' ')[0]}</span>
                      </div>
                    ) : <span className="text-dos-muted">—</span>}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono text-emerald-600 font-semibold">
                    {card.deal_value > 0 ? formatCurrency(card.deal_value, card.deal_currency) : '—'}
                  </td>
                  <td className="px-3 py-2.5 text-dos-muted">
                    {card.expected_close_date ? new Date(card.expected_close_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '—'}
                  </td>
                </tr>
              );
            }

            return (
              <tr
                key={card.id}
                onClick={() => onCardClick(card.id)}
                className="border-b border-dos-border/50 hover:bg-dos-surface2 cursor-pointer transition-colors"
              >
                <td className="px-3 py-2.5 font-mono text-dos-muted">{card.ticket_id || card.id.slice(-6)}</td>
                <td className="px-3 py-2.5 text-dos-text font-medium max-w-72 truncate">{card.title}</td>
                <td className="px-3 py-2.5">
                  <span style={{ background: `${card.column.color}18`, color: card.column.color, borderRadius: 4, padding: '1px 7px', fontSize: 10, fontWeight: 500 }}>
                    {card.column.label}
                  </span>
                </td>
                <td className="px-3 py-2.5">
                  {owner ? (
                    <div className="flex items-center gap-1.5">
                      <UserAvatar userId={owner.id} name={owner.name} size={16} />
                      <span className="text-dos-text truncate max-w-24">{owner.name.split(' ')[0]}</span>
                    </div>
                  ) : <span className="text-dos-muted">—</span>}
                </td>
                <td className="px-3 py-2.5">
                  <span className="text-[10px]">{priority.icon} {priority.label}</span>
                </td>
                <td className={`px-3 py-2.5 ${isOverdue ? 'text-dos-danger font-medium' : 'text-dos-muted'}`}>
                  {card.due_date ? new Date(card.due_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '—'}
                </td>
                <td className="px-3 py-2.5 text-right font-mono text-dos-muted">
                  {card.story_points || '—'}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {allCards.length === 0 && (
        <div className="text-center py-12 text-dos-muted text-sm">No tickets in this project yet.</div>
      )}
    </div>
  );
}

// ── Edit Column Labels Modal (team lead only) ─────────────────────────────────
// Sends PATCH /api/kanban/workflow/:project_id/column-labels
// Only changes visible labels — internal column IDs and core_status are preserved.
function EditColumnsModal({ columns, projectId, onClose, onSaved }) {
  const [labels, setLabels] = useState(() =>
    Object.fromEntries(columns.map((c) => [c.id, c.label]))
  );
  const [saving, setSaving] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await fetchAuthJSON(`${API}/kanban/workflow/${projectId}/column-labels`, {
        method: 'PATCH',
        body: JSON.stringify({ labels }),
      });
      onSaved();
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-sm bg-dos-surface border border-dos-border rounded-2xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-dos-border">
          <div>
            <h3 className="text-sm font-semibold text-dos-text">Edit column names</h3>
            <p className="text-[10px] text-dos-muted mt-0.5">Labels only — workflow logic is preserved</p>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-dos-surface2 text-dos-muted">
            <X size={14} />
          </button>
        </div>
        <form onSubmit={submit} className="p-5 space-y-3">
          {columns.map((col) => (
            <div key={col.id} className="flex items-center gap-3">
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: col.color, flexShrink: 0 }} />
              <input
                className="flex-1 bg-dos-surface2 border border-dos-border rounded-lg px-3 py-2 text-xs text-dos-text focus:outline-none focus:ring-1 focus:ring-dos-accent"
                value={labels[col.id] ?? col.label}
                onChange={(e) => setLabels((prev) => ({ ...prev, [col.id]: e.target.value }))}
                placeholder={col.label}
                maxLength={40}
              />
              <span className="text-[9px] text-dos-muted font-mono w-24 shrink-0">{col.id}</span>
            </div>
          ))}
          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button type="button" onClick={onClose} className="px-4 py-2 text-xs text-dos-muted hover:text-dos-text transition-colors">
              Cancel
            </button>
            <button type="submit" disabled={saving}
              className="px-4 py-2 bg-dos-accent text-white rounded-lg text-xs font-medium hover:bg-dos-accent/90 disabled:opacity-50 transition-colors">
              {saving ? 'Saving…' : 'Save names'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ── Notify Transition Modal ────────────────────────────────────────────────────
// NOTIFY_COLS, BlockedSuggestionModal, NotifyTransitionModal imported from StatusModals

// ── Main page ──────────────────────────────────────────────────────────────────
export default function KanbanBoard() {
  const qc = useQueryClient();
  const { currentUserId } = useApp();
  const { workspaceRole } = useWorkspacePersona();
  const isEmployee = workspaceRole === WORKSPACE_ROLE.CONTRIBUTOR;
  const isWorkspaceOwner = workspaceRole === WORKSPACE_ROLE.OWNER;
  const canRenameColumns = ORG_FULL_ACCESS_ROLES.includes(workspaceRole);
  const { TC, TsC } = useTerminology();
  const [searchParams] = useSearchParams();

  // State
  const [view, setView] = useState('board'); // board | list
  // Derive project from URL so switching workspaces via sidebar always reloads
  const selectedProjectId = searchParams.get('project_id') || null;
  const [selectedSprintId, setSelectedSprintId] = useState('all');
  const [draggedId, setDraggedId] = useState(null);
  const [selectedNodeId, setSelectedNodeId] = useState(
    searchParams.get('task') || searchParams.get('node') || null
  );
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createDefaultColumn, setCreateDefaultColumn] = useState('todo');
  const [dagSuggestion, setDagSuggestion] = useState(null); // { nodeId, suggestions }
  const [filterAssignee, setFilterAssignee] = useState('');
  const [filterType, setFilterType] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [showEditColumns, setShowEditColumns] = useState(false);
  const [pendingDrop, setPendingDrop] = useState(null); // { cardId, targetColId, card } while modal is open
  const [showBlockedModal, setShowBlockedModal] = useState(false);
  const [showNotifyModal, setShowNotifyModal] = useState(false);
  const [showCompletionReviewModal, setShowCompletionReviewModal] = useState(false);
  const [showDoneBlockedToast, setShowDoneBlockedToast] = useState(false);
  const [showMemberList, setShowMemberList] = useState(false);
  const [optimisticMoves, setOptimisticMoves] = useState({});

  // Bootstrap data
  const { data: bootstrap, isLoading: bootstrapLoading } = useWorkspaceData();
  const members = bootstrap?.team_members || [];
  const allProjects = bootstrap?.projects || [];

  // Employee scoping — determine which projects + team members are visible
  const currentMember = members.find((m) => m.id === currentUserId);

  const employeeTeamIds = useMemo(() => {
    if (!isEmployee || !currentMember?.manager_id) return null;
    const managerId = currentMember.manager_id;
    const ids = new Set(
      members
        .filter((m) => m.id === managerId || m.manager_id === managerId)
        .map((m) => m.id)
    );
    ids.add(currentUserId);
    return ids;
  }, [isEmployee, currentMember, members, currentUserId]);

  // Workspace visibility: only show projects that have a workspace AND where the current
  // user is a contributor_id. Admins (non-employees) see all workspaces they're contributors
  // of, or all projects if the workspace has no explicit contributors set yet.
  const visibleProjects = useMemo(() => {
    const base = (!isEmployee || !employeeTeamIds)
      ? allProjects
      : allProjects.filter((p) =>
          (p.stakeholders || []).some((s) => employeeTeamIds.has(s.member_id))
        );

    // Filter to only projects that have a workspace where user is a contributor
    // (an empty contributor_ids list = workspace not yet restricted, show to all)
    return base.filter((p) => {
      if (!p.has_workspace) return false;
      const ids = p.workspace_contributor_ids || [];
      return ids.length === 0 || ids.includes(currentUserId);
    });
  }, [isEmployee, employeeTeamIds, allProjects, currentUserId]);

  // Pick initial project (from visible projects only)
  const effectiveProjectId = selectedProjectId || visibleProjects[0]?.id || null;

  // Board data from kanban endpoint
  const { data: boardData, isLoading: boardLoading, refetch: refetchBoard } = useQuery({
    queryKey: ['kanban-board', effectiveProjectId, selectedSprintId],
    queryFn: () => fetchAuthJSON(
      `${API}/kanban/board?project_id=${effectiveProjectId}${selectedSprintId !== 'all' ? `&sprint_id=${selectedSprintId}` : ''}`
    ),
    enabled: !!effectiveProjectId,
    staleTime: 20_000,
  });

  const [initialDrawerTab, setInitialDrawerTab] = useState(null);

  // Open task from deep-link: ?task= or legacy ?node=
  useEffect(() => {
    const nodeParam = searchParams.get('task') || searchParams.get('node');
    if (nodeParam && boardData?.columns) {
      setSelectedNodeId(nodeParam);
      const tabParam = searchParams.get('tab');
      if (tabParam) setInitialDrawerTab(tabParam);
    }
  }, [searchParams, boardData]);

  const columns = useMemo(() => {
    if (!boardData?.columns) return [];
    let cols = boardData.columns;

    // Apply search + filters
    return cols.map((col) => ({
      ...col,
      cards: (Array.isArray(col.cards) ? col.cards : []).filter((card) => {
        // All workspace contributors see all tasks — access is already gated at the workspace level
        if (filterAssignee && card.owner_id !== filterAssignee) return false;
        if (filterType && card.ticket_type !== filterType) return false;
        if (searchQuery && !card.title.toLowerCase().includes(searchQuery.toLowerCase()) && !(card.ticket_id || '').toLowerCase().includes(searchQuery.toLowerCase())) return false;
        return true;
      }),
    }));
  }, [boardData, filterAssignee, filterType, searchQuery]);
  const displayColumns = useMemo(() => {
    const moves = Object.values(optimisticMoves || {});
    if (!moves.length) return columns;
    const next = columns.map((col) => ({ ...col, cards: [...(Array.isArray(col.cards) ? col.cards : [])] }));
    const byId = new Map(next.map((col, idx) => [col.id, idx]));
    moves.forEach((mv) => {
      if (!mv?.cardId || !mv?.targetColumnId) return;
      const targetIdx = byId.get(mv.targetColumnId);
      if (targetIdx == null) return;
      next.forEach((col) => {
        col.cards = col.cards.filter((c) => c.id !== mv.cardId);
      });
      if (mv.card) {
        next[targetIdx].cards.unshift({
          ...mv.card,
          workflow_status: mv.targetColumnId,
        });
      }
    });
    return next;
  }, [columns, optimisticMoves]);
  const syncingCardIds = useMemo(
    () => new Set(Object.keys(optimisticMoves || {})),
    [optimisticMoves]
  );

  const sprints = boardData?.sprints || [];
  const currentProject = allProjects.find((p) => String(p.id) === String(effectiveProjectId));

  // Workspace switch should feel like a hard refresh: reset project-specific local UI state.
  // Don't clear a task that was deep-linked via URL params — the deeplink should take precedence.
  useEffect(() => {
    setSelectedSprintId('all');
    if (!searchParams.get('task') && !searchParams.get('node')) {
      setSelectedNodeId(null);
    }
    setFilterAssignee('');
    setFilterType('');
    setSearchQuery('');
    setShowFilters(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveProjectId]);

  const workspaceMeta = useMemo(() => {
    const ws = boardData?.workspace_meta || {};
    return {
      name: ws.name || currentProject?.workspace_name || currentProject?.name || 'Workspace',
      avatar_url: ws.avatar_url || currentProject?.workspace_avatar_url || '',
      emoji: ws.emoji || currentProject?.workspace_emoji || '⚙️',
      color: ws.color || currentProject?.workspace_color || '#6C5CE7',
    };
  }, [boardData, currentProject]);

  const isSalesWorkspace = boardData?.workspace_meta?.template_id === 'sales';

  // Contacts query for sales workspaces (used by CreateTicketModal + SalesContactsTab)
  const { data: contactsData } = useQuery({
    queryKey: ['contacts', effectiveProjectId],
    queryFn: () => fetchAuthJSON(`${API}/contacts?project_id=${effectiveProjectId}`),
    enabled: !!effectiveProjectId && isSalesWorkspace,
    staleTime: 30_000,
  });

  // ── Drag-and-drop handlers ──────────────────────────────────────────────────
  function handleCardDragStart(nodeId) {
    setDraggedId(nodeId);
  }
  function handleCardDragEnd() {
    setDraggedId(null);
  }
  async function commitDrop(cardId, targetColumnId, extras = {}, cardSnapshot = null) {
    const statusRes = await fetchAuthJSON(`${API}/kanban/tasks/${cardId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ workflow_status: targetColumnId, user_id: currentUserId, ...extras }),
    });
    const serverTask = statusRes?.task;
    // If a dependency node was requested, create it
    if (extras.depTitle) {
      await fetchAuthJSON(`${API}/tasks`, {
        method: 'POST',
        body: JSON.stringify({
          title: extras.depTitle,
          type: 'external',
          status: 'pending',
          owner_id: extras.depOwnerId || null,
          project_id: effectiveProjectId,
          depends_on: [],
          blocking_note: extras.reason || '',
        }),
      });
    }
    void qc.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
    await refetchBoard();
    const boardKey = ['kanban-board', effectiveProjectId, selectedSprintId];
    qc.setQueryData(boardKey, (prev) =>
      reconcileKanbanBoardAfterDrop(prev, cardId, targetColumnId, cardSnapshot, serverTask),
    );
  }
  function runOptimisticDrop({ cardId, fromColumnId, targetColumnId, card, extras = {} }) {
    if (!cardId || !targetColumnId || fromColumnId === targetColumnId) return;
    setOptimisticMoves((prev) => ({
      ...prev,
      [cardId]: { cardId, fromColumnId, targetColumnId, card },
    }));
    const clearOptimistic = () => {
      setOptimisticMoves((prev) => {
        const next = { ...prev };
        delete next[cardId];
        return next;
      });
    };
    commitDrop(cardId, targetColumnId, extras, card)
      .then(() => {
        clearOptimistic();
      })
      .catch(async () => {
        try {
          await refetchBoard();
        } finally {
          clearOptimistic();
        }
      });
  }

  async function handleDrop(targetColumnId) {
    if (!draggedId || !targetColumnId) return;
    const cardId = draggedId;

    const prevCol = displayColumns.find((col) => col.cards.some((c) => c.id === cardId));
    if (prevCol?.id === targetColumnId) return; // no-op

    const card = prevCol?.cards.find((c) => c.id === cardId) || { id: cardId, title: '' };

    // Permission: only the assignee or workspace owner can move cards.
    const isAssignee = card.owner_id === currentUserId;
    if (!isAssignee && !isWorkspaceOwner) {
      setDraggedId(null);
      return;
    }

    setDraggedId(null);

    // Done-equivalent columns → owner-only; block contributors with a toast
    if (DONE_COLS.has(targetColumnId)) {
      if (!isWorkspaceOwner) {
        setShowDoneBlockedToast(true);
        setTimeout(() => setShowDoneBlockedToast(false), 4000);
        return;
      }
    }

    // Blocked column → show dependency suggestion modal
    if (targetColumnId === 'blocked') {
      setPendingDrop({ cardId, fromColId: prevCol?.id || null, targetColId: targetColumnId, card });
      setShowBlockedModal(true);
      return;
    }

    // Final pre-done columns → show completion review modal (not notify modal)
    if (COMPLETION_REVIEW_COLS.has(targetColumnId)) {
      setPendingDrop({ cardId: draggedId, targetColId: targetColumnId, card });
      setShowCompletionReviewModal(true);
      return;
    }

    // Mid-stage transitions → show notification modal (code review, ready for QA)
    if (NOTIFY_COLS[targetColumnId]) {
      setPendingDrop({ cardId, fromColId: prevCol?.id || null, targetColId: targetColumnId, card });
      setShowNotifyModal(true);
      return;
    }

    runOptimisticDrop({
      cardId,
      fromColumnId: prevCol?.id || null,
      targetColumnId,
      card,
    });
  }

  function handleCreateInColumn(colId) {
    setCreateDefaultColumn(colId);
    setShowCreateModal(true);
  }

  function handleCardClick(nodeId) {
    setSelectedNodeId(nodeId);
  }

  async function handleTicketCreated(newNodeId) {
    setShowCreateModal(false);
    qc.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
    refetchBoard();
    // Poll for AI DAG suggestions (fires after a 2.5s delay to allow background AI to complete)
    if (newNodeId) {
      setTimeout(async () => {
        try {
          const res = await fetchAuthJSON(`${API}/tasks/${newNodeId}/dag-suggestions`);
          if (res?.suggestions?.length > 0) {
            setDagSuggestion({ nodeId: newNodeId, suggestions: res.suggestions });
          }
        } catch { /* ignore */ }
      }, 2500);
    }
  }

  // Workspace member avatars shown in header (Jira-style)
  // Use workspace_contributor_ids; always include the project owner.
  const workspaceMembers = useMemo(() => {
    const contributorIds = currentProject?.workspace_contributor_ids || [];
    const ownerId = currentProject?.owner_id;
    if (contributorIds.length > 0) {
      const ids = ownerId && !contributorIds.includes(ownerId)
        ? [ownerId, ...contributorIds]
        : contributorIds;
      return members.filter((m) => ids.includes(m.id)).slice(0, 10);
    }
    const stakeholderIds = new Set((currentProject?.stakeholders || []).map((s) => s.member_id));
    const base = stakeholderIds.size > 0 ? members.filter((m) => stakeholderIds.has(m.id)) : members;
    return base.slice(0, 10);
  }, [currentProject, members]);

  /** Full roster for @-mentions in ticket comments (not capped like header avatars). */
  const workspaceMentionCandidates = useMemo(() => {
    const contributorIds = currentProject?.workspace_contributor_ids || [];
    const ownerId = currentProject?.owner_id;
    if (contributorIds.length > 0) {
      const ids = ownerId && !contributorIds.includes(ownerId)
        ? [ownerId, ...contributorIds]
        : contributorIds;
      return members.filter((m) => ids.includes(m.id));
    }
    const stakeholderIds = new Set((currentProject?.stakeholders || []).map((s) => s.member_id));
    return stakeholderIds.size > 0 ? members.filter((m) => stakeholderIds.has(m.id)) : members;
  }, [currentProject, members]);

  // ── Total stats for header ──────────────────────────────────────────────────
  const totalCards = displayColumns.reduce((s, col) => s + col.cards.length, 0);
  const blockedCount = displayColumns.find((c) => c.id === 'blocked')?.cards.length || 0;
  const doneCount = displayColumns.find((c) => c.id === 'done')?.cards.length || 0;
  const donePercent = totalCards > 0 ? Math.round((doneCount / totalCards) * 100) : 0;

  const isLoading = bootstrapLoading || boardLoading;

  return (
    <div className="flex flex-col h-full min-h-0 bg-dos-bg">
      {/* ── Board header ──────────────────────────────────────────────────────── */}
      <div className="shrink-0 border-b border-dos-border bg-dos-surface px-5 py-3">
        {/* Row 1: Title + view toggle + create */}
        <div className="flex items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-3 min-w-0">
            {/* Workspace avatar beside workspace name */}
            <div
              className="w-8 h-8 rounded-lg shrink-0 flex items-center justify-center overflow-hidden text-base leading-none"
              style={{
                background: `${workspaceMeta.color}22`,
                border: `1.5px solid ${workspaceMeta.color}55`,
              }}
            >
              {workspaceMeta.avatar_url
                ? <img src={workspaceMeta.avatar_url} alt="" className="w-full h-full object-cover" />
                : workspaceMeta.emoji
              }
            </div>
            <h1 className="text-sm font-bold text-dos-text">
              {workspaceMeta.name}
            </h1>

            {/* Contributors can move only their own cards */}
            {isEmployee && (
              <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-dos-surface2 text-dos-muted border border-dos-border">
                Assignee can move own cards
              </span>
            )}

            {/* Sprint selector */}
            {sprints.length > 0 && (
              <select
                className="bg-dos-surface2 border border-dos-border rounded-lg px-2.5 py-1.5 text-xs text-dos-text focus:outline-none focus:ring-1 focus:ring-dos-accent"
                value={selectedSprintId}
                onChange={(e) => setSelectedSprintId(e.target.value)}
              >
                <option value="all">All sprints</option>
                <option value="backlog">Backlog</option>
                {sprints.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* View toggle */}
            <div className="flex items-center bg-dos-surface2 border border-dos-border rounded-lg p-0.5">
              <button
                type="button"
                onClick={() => setView('board')}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-all ${view === 'board' ? 'bg-dos-accent text-white' : 'text-dos-muted hover:text-dos-text'}`}
              >
                <Kanban size={12} /> Board
              </button>
              <button
                type="button"
                onClick={() => setView('list')}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-all ${view === 'list' ? 'bg-dos-accent text-white' : 'text-dos-muted hover:text-dos-text'}`}
              >
                <LayoutList size={12} /> List
              </button>
              <Link
                to={`/execution/map?project_id=${effectiveProjectId || ''}&from=workspace&mode=personal`}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-dos-muted hover:text-dos-text transition-colors"
                title="My project map"
              >
                <MapIcon size={12} /> My Map
              </Link>
              {!isSalesWorkspace && (
                <button
                  type="button"
                  onClick={() => setView('gantt')}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-all ${view === 'gantt' ? 'bg-dos-accent text-white' : 'text-dos-muted hover:text-dos-text'}`}
                  title="Weekly Gantt view"
                >
                  <BarChartHorizontal size={12} /> Gantt
                </button>
              )}
              {isSalesWorkspace && (
                <>
                  <button
                    type="button"
                    onClick={() => setView('conversions')}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-all ${view === 'conversions' ? 'bg-dos-accent text-white' : 'text-dos-muted hover:text-dos-text'}`}
                  >
                    <TrendingUp size={12} /> Conversions
                  </button>
                  <button
                    type="button"
                    onClick={() => setView('contacts')}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-all ${view === 'contacts' ? 'bg-dos-accent text-white' : 'text-dos-muted hover:text-dos-text'}`}
                  >
                    <Users size={12} /> Contacts
                  </button>
                </>
              )}
            </div>


            {/* Filter toggle */}
            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-all ${showFilters || filterAssignee || filterType ? 'border-dos-accent/50 text-dos-accent bg-dos-accent/10' : 'border-dos-border text-dos-muted hover:border-dos-accent/40 hover:text-dos-text'}`}
            >
              <Filter size={12} /> Filters
            </button>

            {/* Edit column names — org / workspace admins */}
            {canRenameColumns && displayColumns.length > 0 && (
              <button
                type="button"
                onClick={() => setShowEditColumns(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-dos-border text-dos-muted hover:border-dos-accent/40 hover:text-dos-text text-xs font-medium transition-all"
                title="Rename columns"
              >
                <Layers size={12} /> Columns
              </button>
            )}

            {/* Create button — all workspace members can create tasks */}
            <button
              type="button"
              onClick={() => { setCreateDefaultColumn(columns[0]?.id || 'todo'); setShowCreateModal(true); }}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-dos-accent text-white rounded-lg text-xs font-medium hover:bg-dos-accent/90 transition-colors"
            >
              <Plus size={12} /> Create
            </button>
          </div>
        </div>

        {/* Member avatar row — Jira-style overlapping circles, click to see list */}
        {workspaceMembers.length > 0 && (
          <div className="relative flex items-center gap-2 mb-2.5">
            <button
              type="button"
              onClick={() => setShowMemberList((v) => !v)}
              className="flex items-center gap-2 group"
            >
              <div className="flex items-center">
                {workspaceMembers.map((m, i) => (
                  <div
                    key={m.id}
                    style={{
                      marginLeft: i === 0 ? 0 : -6,
                      zIndex: workspaceMembers.length - i,
                      border: '2px solid var(--dos-surface, #1a1a2e)',
                      borderRadius: '50%',
                      position: 'relative',
                      cursor: 'pointer',
                    }}
                  >
                    <UserAvatar userId={m.id} name={m.name} size={24} />
                  </div>
                ))}
              </div>
              <span className="text-[10px] text-dos-muted group-hover:text-dos-text transition-colors">
                {workspaceMembers.length} member{workspaceMembers.length !== 1 ? 's' : ''}
              </span>
            </button>

            {/* Member list popup */}
            {showMemberList && (
              <div className="absolute top-full left-0 mt-1.5 z-50 bg-dos-surface border border-dos-border rounded-xl shadow-xl overflow-hidden min-w-[220px]">
                <div className="flex items-center justify-between px-3 py-2 border-b border-dos-border">
                  <span className="text-[10px] font-semibold text-dos-text uppercase tracking-wider">Workspace Members</span>
                  <button onClick={() => setShowMemberList(false)} className="text-dos-muted hover:text-dos-text"><X size={11} /></button>
                </div>
                <div className="py-1 max-h-60 overflow-y-auto">
                  {workspaceMembers.map((m) => {
                    const myCards = displayColumns.flatMap((c) => c.cards).filter((card) => card.owner_id === m.id);
                    const blocked = myCards.filter((c) => c.status === 'blocked' || c.workflow_status === 'blocked').length;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => { setFilterAssignee(filterAssignee === m.id ? '' : m.id); setShowMemberList(false); setShowFilters(true); }}
                        className={`w-full flex items-center gap-2.5 px-3 py-2 hover:bg-dos-surface2 transition-colors text-left ${filterAssignee === m.id ? 'bg-dos-accent/8' : ''}`}
                      >
                        <UserAvatar userId={m.id} name={m.name} size={26} />
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-medium text-dos-text truncate">{m.name}</div>
                          <div className="text-[10px] text-dos-muted truncate">{m.job_title || m.role_type}</div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0 text-[10px]">
                          {blocked > 0 && <span className="text-dos-danger font-medium">{blocked} blocked</span>}
                          {myCards.length > 0 && <span className="text-dos-muted">{myCards.length}</span>}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Row 2: Search + filters + stats */}
        <div className="flex items-center gap-3 flex-wrap">
          {/* Search */}
          <div className="relative">
            <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-dos-muted" />
            <input
              className="bg-dos-surface2 border border-dos-border rounded-lg pl-7 pr-3 py-1.5 text-xs text-dos-text placeholder-dos-muted focus:outline-none focus:ring-1 focus:ring-dos-accent w-48"
              placeholder={`Search ${TsC.toLowerCase()}…`}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          {showFilters && (
            <>
              {/* Assignee filter — workspace members only */}
              <select
                className="bg-dos-surface2 border border-dos-border rounded-lg px-2.5 py-1.5 text-xs text-dos-text focus:outline-none focus:ring-1 focus:ring-dos-accent"
                value={filterAssignee}
                onChange={(e) => setFilterAssignee(e.target.value)}
              >
                <option value="">All assignees</option>
                {workspaceMembers.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>

              {/* Type filter */}
              <select
                className="bg-dos-surface2 border border-dos-border rounded-lg px-2.5 py-1.5 text-xs text-dos-text focus:outline-none focus:ring-1 focus:ring-dos-accent"
                value={filterType}
                onChange={(e) => setFilterType(e.target.value)}
              >
                <option value="">All types</option>
                <option value="task">Task</option>
                <option value="bug">Bug</option>
                <option value="feature">Feature</option>
                <option value="story">Story</option>
                <option value="epic">Epic</option>
              </select>

              {(filterAssignee || filterType) && (
                <button
                  type="button"
                  onClick={() => { setFilterAssignee(''); setFilterType(''); }}
                  className="text-xs text-dos-muted hover:text-dos-text transition-colors"
                >
                  Clear filters
                </button>
              )}
            </>
          )}

          {/* Stats */}
          <div className="ml-auto flex items-center gap-4 text-[11px] text-dos-muted">
            <span>{totalCards} {TsC.toLowerCase()}</span>
            {blockedCount > 0 && (
              <span className="flex items-center gap-1 text-dos-danger font-medium">
                <AlertTriangle size={10} /> {blockedCount} blocked
              </span>
            )}
            {totalCards > 0 && (
              <span className="flex items-center gap-1 text-dos-success">
                <CheckCircle size={10} /> {donePercent}% done
              </span>
            )}
          </div>
        </div>
      </div>

      {/* ── AI DAG suggestion banner ─────────────────────────────────────────── */}
      {dagSuggestion && dagSuggestion.suggestions.length > 0 && (
        <div className="mx-4 mb-2 bg-dos-accent/5 border border-dos-accent/20 rounded-xl px-4 py-3 flex items-start gap-3">
          <Sparkles size={14} className="text-dos-accent shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold text-dos-accent mb-2">AI suggests connecting this task</p>
            <div className="space-y-1.5">
              {dagSuggestion.suggestions.map((sug, idx) => (
                <div key={idx} className="flex items-center gap-2 text-xs text-dos-text">
                  <GitBranch size={10} className="text-dos-muted shrink-0" />
                  <span className="flex-1 min-w-0 truncate">
                    <span className="font-mono text-dos-muted">{sug.relationship}</span>
                    {' '}→ {sug.reason || `Connect to ${sug.from === dagSuggestion.nodeId ? sug.to : sug.from}`}
                  </span>
                  <span className="text-[10px] text-dos-muted shrink-0">{Math.round((sug.confidence || 0) * 100)}%</span>
                  <button
                    type="button"
                    onClick={async () => {
                      await fetchAuthJSON(`${API}/tasks/${dagSuggestion.nodeId}/dag-suggestions/accept`, {
                        method: 'POST', body: JSON.stringify({ suggestion_index: idx }),
                      });
                      setDagSuggestion(null);
                      qc.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
                    }}
                    className="px-2 py-0.5 rounded-md bg-dos-accent/15 text-dos-accent text-[10px] font-medium hover:bg-dos-accent/25 transition-colors shrink-0"
                  >
                    Apply
                  </button>
                </div>
              ))}
            </div>
          </div>
          <button
            type="button"
            onClick={async () => {
              await fetchAuthJSON(`${API}/tasks/${dagSuggestion.nodeId}/dag-suggestions/dismiss`, { method: 'POST' });
              setDagSuggestion(null);
            }}
            className="text-dos-muted hover:text-dos-text transition-colors shrink-0"
          >
            <X size={12} />
          </button>
        </div>
      )}

      {/* ── Board / List area ─────────────────────────────────────────────────── */}
      {isLoading ? (
        <div className="flex-1 flex items-center justify-center">
          <div className="text-xs text-dos-muted animate-pulse">Loading board…</div>
        </div>
      ) : !effectiveProjectId ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-3 text-dos-muted">
          <Kanban size={32} className="opacity-30" />
          <p className="text-sm">Select a project to view its board.</p>
          <Link to="/execution/projects" className="text-xs text-dos-accent hover:underline">Go to Projects</Link>
        </div>
      ) : view === 'board' ? (
        <div className="flex-1 overflow-x-auto overflow-y-hidden">
          <div
            className="flex h-full items-stretch gap-1.5 px-2 py-2"
            style={{ background: 'transparent' }}
          >
            {displayColumns.map((col, idx) => (
              <KanbanColumn
                key={col.id}
                column={col}
                cards={col.cards}
                onDrop={handleDrop}
                onDragOver={() => {}}
                onCardDragStart={handleCardDragStart}
                onCardDragEnd={handleCardDragEnd}
                draggedId={draggedId}
                onCardClick={handleCardClick}
                onCreateInColumn={handleCreateInColumn}
                isLast={idx === displayColumns.length - 1}
                canMoveCard={(card) => card.owner_id === currentUserId || isWorkspaceOwner}
                syncingCardIds={syncingCardIds}
                isSalesWorkspace={isSalesWorkspace}
              />
            ))}
          </div>
        </div>
      ) : view === 'gantt' && !isSalesWorkspace ? (
        <div className="flex-1 overflow-auto">
          <GanttView
            projectId={effectiveProjectId}
            workspaceMeta={boardData?.workspace_meta}
            onOpenTask={(id) => setSelectedNodeId(id)}
          />
        </div>
      ) : view === 'contacts' && isSalesWorkspace ? (
        <div className="flex-1 overflow-auto p-4">
          <SalesContactsTab projectId={effectiveProjectId} />
        </div>
      ) : view === 'conversions' && isSalesWorkspace ? (
        <div className="flex-1 overflow-auto p-4">
          <SalesConversionsTab projectId={effectiveProjectId} />
        </div>
      ) : (
        <div className="flex-1 overflow-auto p-4">
          <div className="bg-dos-surface border border-dos-border rounded-xl overflow-hidden">
            <ListView columns={displayColumns} members={members} onCardClick={handleCardClick} isSalesWorkspace={isSalesWorkspace} />
          </div>
        </div>
      )}

      {/* ── Modals / Panels ──────────────────────────────────────────────────── */}
      {showCreateModal && (
        <CreateTicketModal
          projectId={effectiveProjectId}
          defaultColumn={createDefaultColumn}
          members={members}
          workspaceMembers={workspaceMembers}
          currentUserId={currentUserId}
          onClose={() => setShowCreateModal(false)}
          onCreated={handleTicketCreated}
          isSalesWorkspace={isSalesWorkspace}
          contacts={contactsData?.contacts || []}
          salesProducts={boardData?.workspace_meta?.sales_products || []}
          salesCurrency={boardData?.workspace_meta?.sales_currency || 'USD'}
        />
      )}

      {selectedNodeId && (
        <TicketDetailPanel
          nodeId={selectedNodeId}
          members={members}
          mentionCandidates={workspaceMentionCandidates}
          currentUserId={currentUserId}
          isWorkspaceOwner={isWorkspaceOwner}
          workflowColumns={boardData?.columns}
          workspaceMeta={boardData?.workspace_meta}
          initialTab={initialDrawerTab}
          onClose={() => { setSelectedNodeId(null); setInitialDrawerTab(null); }}
        />
      )}

      {showEditColumns && displayColumns.length > 0 && (
        <EditColumnsModal
          columns={boardData.columns}
          projectId={effectiveProjectId}
          onClose={() => setShowEditColumns(false)}
          onSaved={() => { qc.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] }); refetchBoard(); }}
        />
      )}

      {/* Blocked → dependency suggestion */}
      {showBlockedModal && pendingDrop && (
        <BlockedSuggestionModal
          card={pendingDrop.card}
          members={members}
          projectId={effectiveProjectId}
          onCancel={() => {
            setShowBlockedModal(false);
            setPendingDrop(null);
          }}
          onSkip={() => {
            setShowBlockedModal(false);
            runOptimisticDrop({
              cardId: pendingDrop.cardId,
              fromColumnId: pendingDrop.fromColId,
              targetColumnId: pendingDrop.targetColId,
              card: pendingDrop.card,
            });
            setPendingDrop(null);
          }}
          onConfirm={({ reason, createDep, depTitle, depOwnerId }) => {
            setShowBlockedModal(false);
            runOptimisticDrop({
              cardId: pendingDrop.cardId,
              fromColumnId: pendingDrop.fromColId,
              targetColumnId: pendingDrop.targetColId,
              card: pendingDrop.card,
              extras: {
                blocking_note: reason,
                ...(createDep && depTitle ? { depTitle, depOwnerId } : {}),
              },
            });
            setPendingDrop(null);
          }}
        />
      )}

      {/* Late-stage transition → notify */}
      {showNotifyModal && pendingDrop && (
        <NotifyTransitionModal
          columnLabel={NOTIFY_COLS[pendingDrop.targetColId]}
          cardTitle={pendingDrop.card.title}
          members={members.filter((m) => m.id !== currentUserId)}
          defaultRecipients={[]}
          onCancel={() => {
            setShowNotifyModal(false);
            setPendingDrop(null);
          }}
          onSkip={() => {
            setShowNotifyModal(false);
            runOptimisticDrop({
              cardId: pendingDrop.cardId,
              fromColumnId: pendingDrop.fromColId,
              targetColumnId: pendingDrop.targetColId,
              card: pendingDrop.card,
            });
            setPendingDrop(null);
          }}
          onConfirm={(recipientIds) => {
            setShowNotifyModal(false);
            runOptimisticDrop({
              cardId: pendingDrop.cardId,
              fromColumnId: pendingDrop.fromColId,
              targetColumnId: pendingDrop.targetColId,
              card: pendingDrop.card,
              extras: { notify_user_ids: recipientIds },
            });
            setPendingDrop(null);
          }}
        />
      )}

      {/* Final pre-done → completion review submission */}
      {showCompletionReviewModal && pendingDrop && (
        <CompletionReviewModal
          columnLabel={pendingDrop.targetColId.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
          cardTitle={pendingDrop.card.title}
          onCancel={() => {
            setShowCompletionReviewModal(false);
            setPendingDrop(null);
          }}
          onConfirm={() => {
            setShowCompletionReviewModal(false);
            commitDrop(pendingDrop.cardId, pendingDrop.targetColId, {}, pendingDrop.card);
            setPendingDrop(null);
          }}
        />
      )}

      {/* Done column blocked for contributors */}
      {showDoneBlockedToast && (
        <DoneBlockedToast onClose={() => setShowDoneBlockedToast(false)} />
      )}
    </div>
  );
}
