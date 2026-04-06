// ============================================================================
// OrgChart — Collapsible org tree with department view
// Hierarchy uses manager_id field from TEAM_MEMBERS data
// ============================================================================
import React, { useState, useRef, useLayoutEffect, useEffect, useCallback, useMemo } from 'react';
import {
  ChevronDown,
  ChevronRight,
  AlertTriangle,
  Clock,
  Users,
  ZoomIn,
  ZoomOut,
  Maximize2,
  RotateCcw,
} from 'lucide-react';
import { useWorkspaceData } from '../data/useWorkspaceData';
import { PageHeader } from '../components/SharedComponents';
import AssistantFab from '../components/AssistantFab';
import { useWorkspacePersona } from '../hooks/useWorkspacePersona';
import { hasOrgWideScope, WORKSPACE_ROLE } from '../lib/workspaceRole';

// ── Dynamic dept accent colors ────────────────────────────────────────────────
function normalizeDeptName(dept) {
  return (dept || 'Other').trim();
}

function buildDepartmentColorMap(members) {
  const depts = [...new Set((members || []).map((m) => normalizeDeptName(m.department)))].sort((a, b) => a.localeCompare(b));
  const map = {};
  const used = new Set();
  const total = Math.max(depts.length, 1);

  depts.forEach((dept, i) => {
    // Evenly spread hues and add a golden-ratio offset to reduce near-neighbor clashes.
    let hue = Math.round((i * 360) / total);
    hue = (hue + Math.round(i * 137.508)) % 360;
    let candidate = `hsl(${hue} 72% 52%)`;
    let bump = 0;
    while (used.has(candidate) && bump < 8) {
      bump += 1;
      const bumped = (hue + bump * 17) % 360;
      candidate = `hsl(${bumped} 72% 52%)`;
    }
    used.add(candidate);
    map[dept] = candidate;
  });

  return map;
}

function deptColor(dept, colorMap) {
  const key = normalizeDeptName(dept);
  return colorMap[key] || 'hsl(220 8% 45%)';
}

// Days-ago from ISO string
function daysAgo(isoStr) {
  if (!isoStr) return 999;
  return Math.floor((Date.now() - new Date(isoStr)) / 86400000);
}

function activityDot(isoStr) {
  const d = daysAgo(isoStr);
  if (d > 7) return 'bg-dos-danger';
  if (d > 3) return 'bg-dos-warning';
  return 'bg-dos-success';
}

/** Stable string ids so manager_id ↔ member.id matches across Mongo/JSON/types. */
function strMemberId(v) {
  if (v == null || v === '') return '';
  return String(v);
}

// ── Person card ───────────────────────────────────────────────────────────────
function PersonCard({ member, nodes, hasReports, expanded, onToggle, canSeeProgress, deptColorMap }) {
  const initials = member.name.split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase();
  const myNodes = nodes.filter((n) => n.owner_id === member.id);
  const blocked = myNodes.filter((n) => n.status === 'blocked').length;
  const inProgress = myNodes.filter((n) => n.status === 'in_progress').length;
  const accent = deptColor(member.department, deptColorMap);
  const dot = activityDot(member.last_active_at);

  return (
    <div
      style={{
        background: 'rgb(var(--dos-surface2))',
        border: `1px solid ${accent}30`,
        borderTop: `2px solid ${accent}`,
        borderRadius: 10,
        width: 200,
        maxWidth: 200,
      }}
      className="shadow-md select-none mx-auto"
    >
      {/* Body */}
      <div className="px-3 pt-2.5 pb-2">
        <div className="flex items-center gap-2">
          {/* Avatar */}
          <div className="relative shrink-0">
            <div
              style={{
                width: 34, height: 34, borderRadius: '50%',
                background: `${accent}20`,
                border: `1.5px solid ${accent}50`,
                color: accent,
                fontSize: 11, fontWeight: 700,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}
            >
              {initials}
            </div>
            <div className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full border-2 border-dos-surface2 ${dot}`} />
          </div>

          {/* Info */}
          <div className="flex-1 min-w-0">
            <div className="text-xs font-semibold text-dos-text leading-tight truncate">{member.name}</div>
            <div className="text-[10px] text-dos-muted leading-tight truncate mt-0.5">{member.job_title}</div>
          </div>
        </div>

        {/* Dept + metrics */}
        <div className="flex items-center gap-1.5 mt-2 flex-wrap">
          <span
            style={{ background: `${accent}15`, color: accent, borderRadius: 4, fontSize: 9, fontWeight: 700, padding: '1px 6px', letterSpacing: '0.04em' }}
          >
            {member.department}
          </span>
          {canSeeProgress && blocked > 0 && (
            <span className="flex items-center gap-0.5 text-[9px] text-dos-danger">
              <AlertTriangle size={8} />{blocked}
            </span>
          )}
          {canSeeProgress && inProgress > 0 && (
            <span className="flex items-center gap-0.5 text-[9px] text-dos-blue">
              <Clock size={8} />{inProgress}
            </span>
          )}
          {canSeeProgress && myNodes.length > 0 && (
            <span className="text-[9px] text-dos-muted ml-auto">{myNodes.length} nodes</span>
          )}
        </div>
      </div>

      {/* Expand toggle */}
      {hasReports && (
        <button
          onClick={onToggle}
          style={{ borderTop: `1px solid ${accent}20` }}
          className="w-full flex items-center justify-center gap-1 py-1.5 text-[10px] text-dos-muted hover:text-dos-text hover:bg-dos-surface2 transition-colors rounded-b-[9px]"
        >
          {expanded
            ? <><ChevronDown size={10} /> collapse</>
            : <><ChevronRight size={10} /> {/* count shown below */}</>
          }
        </button>
      )}
    </div>
  );
}

// Connector geometry: fixed column width must match PersonCard (200px) + gap-8 (32px)
// so horizontal spans exactly from first child center → last child center.
const COL_GAP = 40; // horizontal gap between sibling columns (wider = less overlap when subtrees grow)
const LINE_COLOR = '#64748B';

/** Hierarchy zoom: scale tree for large orgs (layout box follows visual size). */
const ZOOM_MIN = 0.2;
const ZOOM_MAX = 2;
const ZOOM_STEP = 0.1;
const ZOOM_DEFAULT = 1;

function VerticalStem({ className = '' }) {
  return (
    <div
      className={`w-[2px] h-5 shrink-0 rounded-full ${className}`}
      style={{ background: LINE_COLOR }}
      aria-hidden
    />
  );
}

// ── Recursive tree node ───────────────────────────────────────────────────────
function TreeNode({ member, allMembers, nodes, depth, chartScale = 1, canSeeProgress, deptColorMap }) {
  const bossId = strMemberId(member.id);
  const reports = allMembers.filter(
    (m) => bossId && strMemberId(m.manager_id) === bossId,
  );
  const hasReports = reports.length > 0;
  const [expanded, setExpanded] = useState(depth < 2);
  const childrenRowRef = useRef(null);
  const [hline, setHline] = useState(null); // local CSS px { left, width } — divide viewport deltas by chartScale (transform)
  const reportIds = reports.map((r) => r.id).join('|');

  useLayoutEffect(() => {
    if (!expanded || !hasReports || reports.length < 2) {
      setHline(null);
      return;
    }
    const row = childrenRowRef.current;
    if (!row) return;

    const measure = () => {
      const cols = row.querySelectorAll('[data-org-chart-col]');
      if (cols.length < 2) {
        setHline(null);
        return;
      }
      // getBoundingClientRect is in viewport px (includes ancestor scale); absolute `left`/`width` are local layout px.
      const z = Math.max(0.001, chartScale);
      const rowRect = row.getBoundingClientRect();
      const fr = cols[0].getBoundingClientRect();
      const lr = cols[cols.length - 1].getBoundingClientRect();
      const left = (fr.left + fr.width / 2 - rowRect.left) / z;
      const right = (lr.left + lr.width / 2 - rowRect.left) / z;
      const width = Math.max(0, right - left);
      setHline(width > 0.5 ? { left, width } : null);
    };

    measure();
    const ro = new ResizeObserver(() => measure());
    ro.observe(row);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [expanded, hasReports, reports.length, reportIds, chartScale]);

  return (
    <div className="flex flex-col items-center relative isolate">
      <PersonCard
        member={member}
        nodes={nodes}
        hasReports={hasReports}
        expanded={expanded}
        onToggle={() => setExpanded((v) => !v)}
        canSeeProgress={canSeeProgress}
        deptColorMap={deptColorMap}
      />

      {hasReports && expanded && (
        <>
          {/* Vertical: parent card center → junction (horizontal or child) */}
          <div className="relative z-[2]">
            <VerticalStem />
          </div>

          {/* Children row — columns use min-w + w-max so wide subtrees don’t overlap siblings */}
          <div
            ref={childrenRowRef}
            className="relative z-[1] flex items-start shrink-0 self-center"
            style={{ gap: COL_GAP }}
          >
            {reports.length > 1 && hline && (
              <div
                className="absolute pointer-events-none z-0 rounded-full"
                style={{
                  top: 0,
                  height: 2,
                  background: LINE_COLOR,
                  left: hline.left,
                  width: hline.width,
                }}
                aria-hidden
              />
            )}

            {reports.map((child) => (
              <div
                key={child.id}
                data-org-chart-col
                className="flex flex-col items-center shrink-0 min-w-[200px] w-max max-w-none relative z-[1]"
              >
                <div className="relative z-[2]">
                  <VerticalStem />
                </div>
                <TreeNode
                  member={child}
                  allMembers={allMembers}
                  nodes={nodes}
                  depth={depth + 1}
                  chartScale={chartScale}
                  canSeeProgress={canSeeProgress}
                  deptColorMap={deptColorMap}
                />
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// ── Department grid view ──────────────────────────────────────────────────────
function DeptView({ members, nodes, canSeeProgress, deptColorMap }) {
  const deptMap = {};
  members.forEach((m) => {
    const dept = m.department || 'Other';
    if (!deptMap[dept]) deptMap[dept] = [];
    deptMap[dept].push(m);
  });

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
      {Object.entries(deptMap).map(([dept, deptMembers]) => {
        const accent = deptColor(dept, deptColorMap);
        const deptNodes = nodes.filter((n) => deptMembers.some((m) => m.id === n.owner_id));
        const deptBlocked = deptNodes.filter((n) => n.status === 'blocked').length;
        const deptResolved = deptNodes.filter((n) => n.status === 'resolved').length;
        const deptTotal = deptNodes.length;
        const pct = deptTotal ? Math.round((deptResolved / deptTotal) * 100) : 0;
        return (
          <div
            key={dept}
            className="card"
            style={{ borderTop: `2px solid ${accent}` }}
          >
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Users size={13} style={{ color: accent }} />
                <h3 className="text-sm font-semibold text-dos-text">{dept}</h3>
              </div>
              <div className="flex items-center gap-2">
                {canSeeProgress && deptBlocked > 0 && (
                  <span className="flex items-center gap-1 text-[10px] text-dos-danger">
                    <AlertTriangle size={9} />{deptBlocked} blocked
                  </span>
                )}
                <span className="text-[10px] text-dos-muted">{deptMembers.length} members</span>
              </div>
            </div>

            {canSeeProgress && (
              <div className="mb-4">
                <div className="flex items-center justify-between text-[10px] text-dos-muted mb-1">
                  <span>Progress</span>
                  <span className="font-mono">{pct}%</span>
                </div>
                <div className="h-1.5 bg-dos-surface2 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-700"
                    style={{ width: `${pct}%`, background: deptBlocked > 0 ? '#f59e0b' : accent }}
                  />
                </div>
                <div className="flex justify-between text-[10px] text-dos-muted mt-1">
                  <span>{deptResolved} done</span>
                  <span>{deptTotal} total nodes</span>
                </div>
              </div>
            )}

            <div className="space-y-2">
              {deptMembers.map((m) => {
                const ini = m.name.split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase();
                const myBlocked = nodes.filter((n) => n.owner_id === m.id && n.status === 'blocked').length;
                const myInProgress = nodes.filter((n) => n.owner_id === m.id && n.status === 'in_progress').length;
                const dot = activityDot(m.last_active_at);
                return (
                  <div key={m.id} className="flex items-center gap-2.5 py-1.5 px-2 rounded-lg hover:bg-dos-surface2/60 transition-colors">
                    <div className="relative shrink-0">
                      <div
                        style={{
                          width: 28, height: 28, borderRadius: '50%',
                          background: `${accent}18`,
                          border: `1.5px solid ${accent}40`,
                          color: accent,
                          fontSize: 10, fontWeight: 700,
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                        }}
                      >
                        {ini}
                      </div>
                      <div className={`absolute bottom-0 right-0 w-2 h-2 rounded-full border-2 border-dos-surface2 ${dot}`} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-medium text-dos-text truncate">{m.name}</div>
                      <div className="text-[10px] text-dos-muted truncate">{m.job_title}</div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {canSeeProgress && myBlocked > 0 && (
                        <span className="flex items-center gap-0.5 text-[9px] text-dos-danger">
                          <AlertTriangle size={8} />{myBlocked}
                        </span>
                      )}
                      {canSeeProgress && myInProgress > 0 && (
                        <span className="flex items-center gap-0.5 text-[9px] text-dos-blue">
                          <Clock size={8} />{myInProgress}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ── Measured zoom wrapper (transform scale + flow-sized box for scroll) ───────
function clampZoom(z) {
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function OrgChart() {
  const { data, refetch } = useWorkspaceData();
  const { workspaceRole, membershipRole } = useWorkspacePersona();
  const [view, setView] = useState('hierarchy');
  const [hierarchyZoom, setHierarchyZoom] = useState(ZOOM_DEFAULT);
  const hierarchyScrollRef = useRef(null);
  const hierarchyTreeRef = useRef(null);
  const [treeDims, setTreeDims] = useState({ w: 0, h: 0 });

  const members = data?.team_members || [];
  const nodes = data?.tasks || [];
  /** Hierarchy: org-wide scope (CEO, owner tier, workspace admin). */
  const canSeeProgress = hasOrgWideScope(workspaceRole);
  /** Departments tab: progress bar & execution metrics — CEO or workspace owner only. */
  const canSeeDeptExecution =
    workspaceRole === WORKSPACE_ROLE.CEO
    || workspaceRole === WORKSPACE_ROLE.OWNER
    || membershipRole === 'owner';
  const deptColorMap = useMemo(() => buildDepartmentColorMap(members), [members]);

  // Find roots: members whose manager_id is null or not found in the members list
  const memberIds = new Set(
    members.map((m) => strMemberId(m.id)).filter(Boolean),
  );
  const roots = members.filter((m) => {
    const mgr = strMemberId(m.manager_id);
    return !mgr || !memberIds.has(mgr);
  });

  const hasReportingLines = useMemo(() => {
    const ids = new Set(members.map((m) => strMemberId(m.id)).filter(Boolean));
    return members.some((m) => {
      const mgr = strMemberId(m.manager_id);
      return mgr && ids.has(mgr);
    });
  }, [members]);

  useEffect(() => {
    if (view === 'hierarchy') refetch();
  }, [view, refetch]);

  const deptCount = new Set(members.map((m) => m.department)).size;

  const rootsKey = roots.map((r) => strMemberId(r.id)).join('|');

  useLayoutEffect(() => {
    if (view !== 'hierarchy') return;
    const el = hierarchyTreeRef.current;
    if (!el) return;
    const measure = () => {
      setTreeDims({ w: el.offsetWidth, h: el.offsetHeight });
    };
    measure();
    const ro = new ResizeObserver(() => measure());
    ro.observe(el);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [view, rootsKey, members.length]);

  const zoomIn = useCallback(() => {
    setHierarchyZoom((z) => clampZoom(Math.round((z + ZOOM_STEP) * 100) / 100));
  }, []);
  const zoomOut = useCallback(() => {
    setHierarchyZoom((z) => clampZoom(Math.round((z - ZOOM_STEP) * 100) / 100));
  }, []);
  const zoomReset = useCallback(() => setHierarchyZoom(ZOOM_DEFAULT), []);

  const fitHierarchyWidth = useCallback(() => {
    const scroll = hierarchyScrollRef.current;
    const tree = hierarchyTreeRef.current;
    if (!scroll || !tree) return;
    const pad = 64; // matches horizontal padding + margin
    const avail = Math.max(200, scroll.clientWidth - pad);
    const naturalW = tree.offsetWidth;
    if (naturalW < 1) return;
    const next = clampZoom(avail / naturalW);
    setHierarchyZoom(Math.round(next * 100) / 100);
    requestAnimationFrame(() => {
      scroll.scrollLeft = Math.max(0, (scroll.scrollWidth - scroll.clientWidth) / 2);
    });
  }, []);

  useLayoutEffect(() => {
    if (view !== 'hierarchy') return;
    const el = hierarchyScrollRef.current;
    if (!el) return;
    const onWheel = (e) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const delta = e.deltaY > 0 ? -ZOOM_STEP : ZOOM_STEP;
      setHierarchyZoom((z) => clampZoom(Math.round((z + delta) * 100) / 100));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [view]);

  return (
    <div className="min-h-screen bg-dos-bg w-full min-w-0">
      <PageHeader
        title="Org Chart"
        subtitle={`${members.length} team members · ${deptCount} departments`}
      >
        <div className="flex gap-1 bg-dos-surface2 rounded-lg p-0.5">
          {[
            { key: 'hierarchy', label: 'Hierarchy' },
            { key: 'departments', label: 'Departments' },
          ].map((v) => (
            <button
              key={v.key}
              onClick={() => setView(v.key)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                view === v.key ? 'bg-dos-accent text-white' : 'text-dos-muted hover:text-dos-text'
              }`}
            >
              {v.label}
            </button>
          ))}
        </div>
      </PageHeader>

      <div className="p-6 lg:p-8 w-full min-w-0">
        {view === 'hierarchy' ? (
          <div
            ref={hierarchyScrollRef}
            className="overflow-x-auto overflow-y-visible pb-10 w-full min-w-0 scroll-px-6 sm:scroll-px-10 pl-6 pr-6 sm:pl-10 sm:pr-10 lg:pl-14 lg:pr-14"
          >
            {/* Legend + zoom (tree only scales; legend stays readable) */}
            <div className="flex flex-col gap-4 mb-6 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
              {members.length > 1 && !hasReportingLines && (
                <div className="w-full rounded-lg border border-dos-warning/35 bg-dos-warning/10 px-3 py-2 text-[11px] text-dos-text leading-relaxed">
                  <span className="font-semibold text-dos-warning">No reporting lines yet. </span>
                  As a workspace admin, open <strong>Settings → Organization</strong>, expand each person, and set{' '}
                  <strong>Reports to (org chart)</strong> (leave the top leader as &quot;None&quot;). This page refetches when you switch to Hierarchy.
                </div>
              )}
              <div className="flex flex-wrap gap-3 text-[10px] justify-center sm:justify-start">
                {Object.entries(deptColorMap).map(([dept, color]) => (
                  <div key={dept} className="flex items-center gap-1.5">
                    <div style={{ width: 8, height: 8, borderRadius: '50%', background: color }} />
                    <span className="text-dos-muted">{dept}</span>
                  </div>
                ))}
                <div className="flex items-center gap-3 ml-4">
                  <div className="flex items-center gap-1"><div className="w-2 h-2 rounded-full bg-dos-success" /><span className="text-dos-muted">Active (&lt;3d)</span></div>
                  <div className="flex items-center gap-1"><div className="w-2 h-2 rounded-full bg-dos-warning" /><span className="text-dos-muted">At risk (3–7d)</span></div>
                  <div className="flex items-center gap-1"><div className="w-2 h-2 rounded-full bg-dos-danger" /><span className="text-dos-muted">Inactive (&gt;7d)</span></div>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 shrink-0">
                <span className="text-[10px] text-dos-muted hidden sm:inline mr-1">Ctrl/⌘ + scroll to zoom</span>
                <div className="flex items-center rounded-lg border border-dos-border/60 bg-dos-surface2/80 p-0.5">
                  <button
                    type="button"
                    onClick={zoomOut}
                    disabled={hierarchyZoom <= ZOOM_MIN + 1e-6}
                    className="p-2 rounded-md text-dos-muted hover:text-dos-text hover:bg-dos-surface2 disabled:opacity-40 disabled:pointer-events-none"
                    title="Zoom out"
                    aria-label="Zoom out"
                  >
                    <ZoomOut size={16} />
                  </button>
                  <span className="tabular-nums text-xs font-medium text-dos-text min-w-[3rem] text-center px-1">
                    {Math.round(hierarchyZoom * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={zoomIn}
                    disabled={hierarchyZoom >= ZOOM_MAX - 1e-6}
                    className="p-2 rounded-md text-dos-muted hover:text-dos-text hover:bg-dos-surface2 disabled:opacity-40 disabled:pointer-events-none"
                    title="Zoom in"
                    aria-label="Zoom in"
                  >
                    <ZoomIn size={16} />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={fitHierarchyWidth}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-dos-border/60 bg-dos-surface2/80 px-2.5 py-1.5 text-xs font-medium text-dos-text hover:bg-dos-surface2"
                  title="Fit chart to visible width"
                >
                  <Maximize2 size={14} />
                  Fit width
                </button>
                <button
                  type="button"
                  onClick={zoomReset}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-dos-border/60 bg-dos-surface2/80 px-2.5 py-1.5 text-xs font-medium text-dos-muted hover:text-dos-text hover:bg-dos-surface2"
                  title="Reset zoom to 100%"
                >
                  <RotateCcw size={14} />
                  100%
                </button>
              </div>
            </div>

            {/* Flow box matches scaled visual size so scrolling fits large orgs */}
            <div
              className="mx-auto"
              style={{
                width: treeDims.w > 0 ? treeDims.w * hierarchyZoom : undefined,
                height: treeDims.h > 0 ? treeDims.h * hierarchyZoom : undefined,
                minHeight: treeDims.h > 0 ? treeDims.h * hierarchyZoom : undefined,
              }}
            >
              <div
                ref={hierarchyTreeRef}
                className="w-max max-w-none py-2 inline-block align-top"
                style={{
                  transform: `scale(${hierarchyZoom})`,
                  transformOrigin: 'top left',
                }}
              >
                <div className="flex flex-nowrap gap-16 justify-center shrink-0">
                  {roots.map((root) => (
                    <TreeNode
                      key={root.id}
                      member={root}
                      allMembers={members}
                      nodes={nodes}
                      depth={0}
                      chartScale={hierarchyZoom}
                      canSeeProgress={canSeeProgress}
                      deptColorMap={deptColorMap}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <DeptView members={members} nodes={nodes} canSeeProgress={canSeeDeptExecution} deptColorMap={deptColorMap} />
        )}
      </div>
      <AssistantFab />
    </div>
  );
}
