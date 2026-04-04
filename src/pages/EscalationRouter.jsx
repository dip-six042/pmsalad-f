import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useDummyData, apiPost } from '../data/useDummyData';
import { usePageState } from '../data/usePageState';
import { useApp } from '../context/AppContext';
import { PageHeader, AILabel, NodeChip } from '../components/SharedComponents';
import LoadingPhases from '../components/LoadingPhases';
import { Copy, Mail, Check } from 'lucide-react';
import AssistantFab from '../components/AssistantFab';
import { useWorkspaceViewScope, useLeadershipCapabilities, deptMatches } from '../hooks/useWorkspaceScope';
import WorkspaceScopeToggle from '../components/WorkspaceScopeToggle';

function ActivityIndicator({ status, daysSince }) {
  const colors = {
    active: 'bg-dos-success',
    at_risk: 'bg-dos-warning',
    inactive: 'bg-dos-danger',
  };
  const labels = {
    active: 'Active',
    at_risk: 'At risk',
    inactive: 'Inactive',
  };

  return (
    <div className="flex items-center gap-2">
      <span className={`w-2 h-2 rounded-full ${colors[status]}`} />
      <span className={`text-xs ${status === 'inactive' ? 'text-dos-danger font-medium' : 'text-dos-muted'}`}>
        {labels[status]} · {daysSince}d ago
      </span>
    </div>
  );
}

export default function EscalationRouter() {
  const location = useLocation();
  const routerPrefillConsumed = useRef(null);
  const { data } = useDummyData();
  const { currentUserId } = useApp();
  const [viewScope, setViewScope] = useWorkspaceViewScope();
  const { canBroadenScope, broadScopeTarget } = useLeadershipCapabilities();
  const [selectedNode, setSelectedNode] = usePageState('escalation_node', '');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = usePageState('escalation_result', null);
  const [error, setError] = useState(null);
  const [editSubject, setEditSubject] = useState('');
  const [editMessage, setEditMessage] = useState('');
  const [copied, setCopied] = useState(false);
  const [autoComputePending, setAutoComputePending] = useState(false);

  useEffect(() => {
    if (result?.escalation_message) {
      setEditSubject(result.escalation_message.subject || '');
      setEditMessage(result.escalation_message.message || '');
    }
  }, [result]);

  // Handoff from map/drawer: React Router state (NodeDrawer) or localStorage (ExecutionMap).
  useEffect(() => {
    const nid = location.state?.prefill?.node_id;
    if (nid) {
      const key = `${location.key || ''}:${nid}`;
      if (routerPrefillConsumed.current !== key) {
        routerPrefillConsumed.current = key;
        setSelectedNode(String(nid));
        setAutoComputePending(true);
      }
    }
  }, [location.state, location.key, setSelectedNode]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem('dos:escalation_node');
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed) {
        setSelectedNode(String(parsed));
        setAutoComputePending(true);
      }
      localStorage.removeItem('dos:escalation_node');
    } catch {
      localStorage.removeItem('dos:escalation_node');
    }
  }, [setSelectedNode]);

  const blockedOrOverdueAll = useMemo(() => {
    const t = new Date();
    return (data?.nodes || []).filter(
      (n) => n.status === 'blocked' || (n.status !== 'resolved' && n.due_date && new Date(n.due_date) < t)
    );
  }, [data?.nodes]);

  const members = data?.team_members || [];

  const blockedOrOverdue = useMemo(() => {
    if (!canBroadenScope) return blockedOrOverdueAll.filter((n) => n.owner_id === currentUserId);
    if (viewScope === 'organization') return blockedOrOverdueAll;
    if (viewScope === 'department') {
      const me = members.find((m) => m.id === currentUserId);
      const d = me?.department;
      if (!d) return blockedOrOverdueAll.filter((n) => n.owner_id === currentUserId);
      return blockedOrOverdueAll.filter((n) => {
        const owner = members.find((m) => m.id === n.owner_id);
        return deptMatches(d, owner?.department);
      });
    }
    return blockedOrOverdueAll.filter((n) => n.owner_id === currentUserId);
  }, [blockedOrOverdueAll, canBroadenScope, viewScope, currentUserId, members]);

  async function computeEscalation() {
    if (!selectedNode) return;
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const res = await apiPost('/escalation/compute', { node_id: selectedNode });
      setResult(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!autoComputePending || !selectedNode || loading) return;
    setAutoComputePending(false);
    computeEscalation();
  }, [autoComputePending, selectedNode, loading]);

  function openEmailClient() {
    const to = result?.primary_target?.email || '';
    const subject = encodeURIComponent(editSubject);
    const body = encodeURIComponent(editMessage);
    window.location.href = `mailto:${to}?subject=${subject}&body=${body}`;
  }

  async function copyMessage() {
    await navigator.clipboard?.writeText(editMessage || '');
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="min-h-screen bg-dos-bg text-dos-text w-full min-w-0">
      <PageHeader
        title="Escalation Intelligence"
        subtitle={
          canBroadenScope && viewScope === 'personal'
            ? 'Nodes you own that are blocked or overdue'
            : canBroadenScope && viewScope === 'department'
              ? 'Blocked or overdue nodes owned by people in your department'
              : canBroadenScope && viewScope === 'organization'
                ? 'Blocked or overdue nodes across the organization'
                : 'Compute escalation paths using org chart, activity signals, and AI-drafted messages'
        }
      >
        <div className="flex flex-wrap items-center gap-2 justify-end">
          <WorkspaceScopeToggle
            value={viewScope}
            onChange={setViewScope}
            canShow={canBroadenScope}
            broadScopeTarget={broadScopeTarget}
          />
          <AILabel />
        </div>
      </PageHeader>

      <div className="p-6 lg:p-8 w-full max-w-none min-w-0">
        {/* Node selector */}
        <div className="card mb-6">
          <div className="text-xs text-dos-muted uppercase tracking-wider mb-2">Select blocked or overdue node</div>
          <div className="flex gap-3">
            <select
              className="input-field flex-1"
              value={selectedNode}
              onChange={(e) => setSelectedNode(e.target.value)}
            >
              <option value="">Choose a node...</option>
              {blockedOrOverdue.map((n) => (
                <option key={n.id} value={n.id}>
                  [{n.status}] {n.title}
                </option>
              ))}
            </select>
            <button className="btn-primary" onClick={computeEscalation} disabled={loading || !selectedNode}>
              Compute Path
            </button>
          </div>
          {blockedOrOverdue.length === 0 && (
            <div className="text-xs text-dos-muted mt-2 flex items-center gap-1.5">
              <span className="text-dos-warning">?</span>
              No blocked or overdue nodes found — all items are on track.
            </div>
          )}
        </div>

        <LoadingPhases
          phases={['Traversing org chart', 'Checking activity signals', 'Drafting escalation message']}
          active={loading}
        />

        {error && (
          <div className="card border-dos-danger/40 mb-6">
            <div className="text-dos-danger text-sm">{error}</div>
          </div>
        )}

        {result && (
          <div className="space-y-4">
            {/* Node info */}
            <div className="card">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-medium">{result.node.title}</div>
                  <div className="text-xs text-dos-muted mt-1">
                    Status: <span className="text-dos-danger">{result.node.status}</span>
                    {result.node.days_overdue > 0 && (
                      <span className="text-dos-danger ml-2">· {result.node.days_overdue} days overdue</span>
                    )}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs text-dos-muted">Owner</div>
                  <div className="text-sm font-medium">{result.owner?.name}</div>
                  <div className="text-xs text-dos-muted">{result.owner?.role}</div>
                </div>
              </div>
            </div>

            {/* Inactive warning */}
            {result.inactive_warning && (
              <div className="card border-dos-danger/40 bg-dos-danger/5">
                <div className="flex items-center gap-2 text-dos-danger text-sm font-medium mb-1">
                  <span>⚠</span> Primary escalation target is inactive
                </div>
                <div className="text-xs text-dos-muted">
                  {result.primary_target?.name} has been inactive for {result.primary_target?.days_since_active} days.
                  {result.alternative_target && (
                    <span> Consider escalating to <strong className="text-dos-accent">{result.alternative_target.name}</strong> ({result.alternative_target.role}) instead.</span>
                  )}
                </div>
              </div>
            )}

            {/* Escalation chain */}
            <div className="card">
              <div className="text-xs text-dos-muted uppercase tracking-wider mb-4">Escalation Chain</div>
              <div className="space-y-3">
                {result.escalation_chain?.map((person, i) => (
                  <div key={person.id} className="flex items-center gap-4">
                    {/* Connector line */}
                    <div className="flex flex-col items-center w-6">
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                        i === 0 ? 'bg-dos-accent text-white' :
                        person.activity_status === 'inactive' ? 'bg-dos-danger/20 text-dos-danger border border-dos-danger/40' :
                        'bg-dos-surface2 text-dos-muted border border-dos-border'
                      }`}>
                        {i + 1}
                      </div>
                      {i < result.escalation_chain.length - 1 && (
                        <div className="w-px h-4 bg-dos-border" />
                      )}
                    </div>
                    <div className="flex-1 flex items-center justify-between p-3 rounded-lg bg-dos-surface2/60">
                      <div>
                        <div className="text-sm font-medium">{person.name}</div>
                        <div className="text-xs text-dos-muted">{person.role} · {person.department}</div>
                      </div>
                      <ActivityIndicator status={person.activity_status} daysSince={person.days_since_active} />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Downstream impact */}
            {result.downstream_impact?.length > 0 && (
              <div className="card">
                <div className="text-xs text-dos-muted uppercase tracking-wider mb-3">
                  Downstream Impact ({result.downstream_impact.length} nodes affected)
                </div>
                <div className="flex flex-wrap gap-2">
                  {result.downstream_impact.map((n) => (
                    <NodeChip key={n.id} id={n.id} title={n.title} status={n.status} />
                  ))}
                </div>
              </div>
            )}

            {/* Escalation message compose */}
            <div className="card border-dos-accent/20 space-y-3">
              <div className="flex items-center gap-2">
                <Mail size={14} className="text-dos-accent" />
                <span className="text-sm font-medium">Compose Escalation Email</span>
                <span className="text-[10px] text-dos-muted ml-auto">AI-drafted · edit before sending</span>
              </div>

              {result.primary_target?.email && (
                <div className="text-xs text-dos-muted">
                  To: <span className="text-dos-text font-medium">{result.primary_target.name}</span>
                  <span className="text-dos-muted/60 ml-1">&lt;{result.primary_target.email}&gt;</span>
                </div>
              )}

              <div>
                <div className="text-[10px] text-dos-muted uppercase tracking-wider mb-1">Subject</div>
                <input
                  value={editSubject}
                  onChange={(e) => setEditSubject(e.target.value)}
                  className="input-field text-sm"
                  placeholder="Subject line..."
                />
              </div>

              <div>
                <div className="text-[10px] text-dos-muted uppercase tracking-wider mb-1">Message</div>
                <textarea
                  value={editMessage}
                  onChange={(e) => setEditMessage(e.target.value)}
                  rows={8}
                  className="input-field text-sm resize-none leading-relaxed"
                  placeholder="Message body..."
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button className="btn-primary flex items-center gap-1.5 text-xs" onClick={openEmailClient}>
                  <Mail size={12} />
                  Open in Email Client
                </button>
                <button
                  className="btn-secondary flex items-center gap-1.5 text-xs"
                  onClick={copyMessage}
                >
                  {copied ? <Check size={12} className="text-dos-success" /> : <Copy size={12} />}
                  {copied ? 'Copied!' : 'Copy message'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
      <AssistantFab />
    </div>
  );
}
