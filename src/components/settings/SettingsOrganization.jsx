import React, { useState, useMemo, useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  UserPlus,
  RefreshCw,
  Trash2,
  Save,
  Users,
  Upload,
  KeyRound,
  Copy,
  Check,
  X,
  Eye,
  EyeOff,
} from 'lucide-react';
import {
  fetchOrgOverview,
  putOrgDepartments,
  patchOrgMember,
  postOrgMember,
  postOrgMembersBatch,
  deleteOrgMember,
  postOrgMemberPasswordRecovery,
} from '../../lib/orgAdminApi';
import { useWorkspaceData, BOOTSTRAP_QUERY_KEY } from '../../data/useWorkspaceData';
import { getEffectiveTenantSlug, getAccessToken } from '../../lib/apiClient';
import DestructiveConfirmDialog from '../DestructiveConfirmDialog';

const ROLE_OPTIONS = [
  { value: 'owner', label: 'Owner' },
  { value: 'admin', label: 'Admin' },
  { value: 'manager', label: 'Manager' },
  { value: 'lead', label: 'Lead' },
  { value: 'contributor', label: 'Contributor' },
  { value: 'viewer', label: 'Viewer' },
];

function normalizeRbacTierFromCsv(raw) {
  if (raw == null || String(raw).trim() === '') return 'contributor';
  const s = String(raw).trim().toLowerCase();
  const aliases = {
    employee: 'contributor',
    contrib: 'contributor',
    hod: 'lead',
    'head of department': 'lead',
    dept: 'lead',
    pm: 'manager',
    'product manager': 'manager',
  };
  const mapped = aliases[s] || s;
  const allowed = ROLE_OPTIONS.map((r) => r.value);
  return allowed.includes(mapped) ? mapped : 'contributor';
}

function parseCsvLine(line) {
  const out = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"' && inQuotes && line[i + 1] === '"') {
      cur += '"';
      i += 1;
    } else if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out.map((v) => v.replace(/^"(.*)"$/, '$1').trim());
}

function parseFamilyCsv(text) {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length) return [];
  const [headerLine, ...rows] = lines;
  const headers = parseCsvLine(headerLine).map((h) => h.toLowerCase());
  const idx = {
    email: headers.indexOf('email'),
    name: headers.indexOf('name'),
    department: headers.indexOf('department'),
    role: headers.indexOf('role'),
  };
  // Optional hierarchy column — accept manager_email, manager, supervisor, or reports_to.
  const managerIdx = ['manager_email', 'manager', 'supervisor', 'reports_to']
    .map((h) => headers.indexOf(h))
    .find((i) => i >= 0);
  if (Object.values(idx).some((v) => v < 0)) {
    throw new Error('CSV must include headers: email,name,department,role (optional: manager_email)');
  }
  return rows
    .map((line) => parseCsvLine(line))
    .map((cols) => ({
      email: cols[idx.email] || '',
      fullName: cols[idx.name] || '',
      department: cols[idx.department] || '',
      rbac_tier: normalizeRbacTierFromCsv(cols[idx.role]),
      manager_email: managerIdx != null && managerIdx >= 0
        ? String(cols[managerIdx] || '').trim().toLowerCase()
        : '',
    }))
    .filter((r) => r.email);
}

function tierLabel(tier) {
  if (tier == null || tier === '') return '—';
  const key = String(tier).toLowerCase();
  return ROLE_OPTIONS.find((r) => r.value === key)?.label || tier;
}

function isOwnerOrAdminTier(tier) {
  const t = String(tier || '').toLowerCase();
  return t === 'owner' || t === 'admin';
}

export default function SettingsOrganization() {
  const queryClient = useQueryClient();
  const slug = getEffectiveTenantSlug();
  const token = getAccessToken();
  const { data: bootstrapData } = useWorkspaceData();

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['org-overview', slug, token?.slice(-8)],
    queryFn: async () => {
      const json = await fetchOrgOverview();
      return json.data;
    },
    enabled: !!token,
  });

  const [deptText, setDeptText] = useState('');
  const [deptDirty, setDeptDirty] = useState(false);

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['org-overview'] });
    queryClient.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
  };

  const copyText = useCallback(async (text, ackKey) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopyAckKey(ackKey);
      window.setTimeout(() => setCopyAckKey((k) => (k === ackKey ? null : k)), 2000);
    } catch {
      setAddMsg('Could not copy — select the password and copy manually.');
    }
  }, []);

  const saveDepts = useMutation({
    mutationFn: () => {
      const names = deptText.split('\n').map((s) => s.trim()).filter(Boolean);
      return putOrgDepartments(names);
    },
    onSuccess: () => {
      setDeptDirty(false);
      invalidateAll();
      refetch();
    },
  });

  const [addForm, setAddForm] = useState({
    email: '',
    fullName: '',
    department: '',
    rbac_tier: 'contributor',
    job_title: '',
  });
  const [addMsg, setAddMsg] = useState('');
  const [passwordBanner, setPasswordBanner] = useState(null);
  const [copyAckKey, setCopyAckKey] = useState(null);
  const [bulkRows, setBulkRows] = useState([]);
  const [bulkMsg, setBulkMsg] = useState('');
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [departmentFilter, setDepartmentFilter] = useState('all');
  const [expandedMemberIds, setExpandedMemberIds] = useState({});
  const [familyListExpanded, setFamilyListExpanded] = useState(true);
  const [bannerPwMasked, setBannerPwMasked] = useState(false);
  const [batchPwMasked, setBatchPwMasked] = useState({});

  React.useEffect(() => {
    if (!passwordBanner) return;
    setBannerPwMasked(false);
    setBatchPwMasked({});
  }, [passwordBanner]);

  const fallbackOverview = useMemo(() => {
    const team = bootstrapData?.team_members || [];
    if (!team.length) return null;
    const departments = [...new Set(team.map((m) => m.department).filter(Boolean))]
      .map((name, i) => ({ id: `dept_${i + 1}`, name }));
    const members = team.map((m) => ({
      id: m.id,
      email: m.email,
      name: m.name,
      department: m.department || '',
      rbac_tier: m.rbac_tier || 'contributor',
      job_title: m.job_title || '',
      role_type: m.role_type || null,
      manager_id: m.manager_id ?? null,
      userId: m.id,
    }));
    return { departments, members, pendingInvites: [] };
  }, [bootstrapData?.team_members]);

  const orgAdminAvailable = !!data;
  const overviewData = data || fallbackOverview;

  React.useEffect(() => {
    if (overviewData?.departments && !deptDirty) {
      setDeptText(overviewData.departments.map((d) => d.name).join('\n'));
    }
  }, [overviewData?.departments, deptDirty]);

  const addMember = useMutation({
    mutationFn: () =>
      postOrgMember({
        email: addForm.email.trim(),
        fullName: addForm.fullName.trim(),
        department: addForm.department.trim(),
        rbac_tier: addForm.rbac_tier,
        job_title: addForm.job_title.trim() || undefined,
      }),
    onSuccess: (res) => {
      const d = res?.data ?? {};
      const tp = typeof d.temporaryPassword === 'string' ? d.temporaryPassword : '';
      const email = typeof d.member?.email === 'string' ? d.member.email : '';
      if (tp && email) {
        setPasswordBanner({ kind: 'single', email, password: tp });
        setAddMsg('Member added. Copy the temporary password below — it will not be shown again.');
      } else {
        setPasswordBanner(null);
        setAddMsg('Member added.');
      }
      setAddForm((s) => ({ ...s, email: '', fullName: '', job_title: '' }));
      invalidateAll();
      refetch();
    },
    onError: (e) => {
      setAddMsg(e instanceof Error ? e.message : 'Could not add member');
    },
  });

  const bulkAdd = useMutation({
    mutationFn: () => postOrgMembersBatch(bulkRows),
    onSuccess: (json) => {
      const d = json?.data || json || {};
      const { success = 0, failed = 0, errors = [], issuedPasswords = [] } = d;
      const errHint = errors.length ? ` ${errors[0]?.message || ''}` : '';
      const rows = Array.isArray(issuedPasswords)
        ? issuedPasswords.filter((x) => x?.email && x?.temporaryPassword)
        : [];
      if (rows.length) {
        setPasswordBanner({ kind: 'batch', rows });
      }
      setBulkMsg(
        `Added ${success} member(s).${failed ? ` ${failed} failed.${errHint}` : ''}${
          rows.length ? ' Copy temporary passwords from the highlighted box below.' : ''
        }`,
      );
      if (success) setBulkRows([]);
      invalidateAll();
      refetch();
    },
    onError: (e) => {
      setBulkMsg(e instanceof Error ? e.message : 'Batch add failed');
    },
  });

  const deptNames = useMemo(() => (overviewData?.departments || []).map((d) => d.name), [overviewData?.departments]);
  const roleValues = useMemo(() => ['all', ...ROLE_OPTIONS.map((r) => r.value)], []);
  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const rows = overviewData?.members || [];
    return rows.filter((m) => {
      const matchesSearch = !q
        || m.name?.toLowerCase().includes(q)
        || m.email?.toLowerCase().includes(q)
        || (m.department || '').toLowerCase().includes(q);
      const matchesRole = roleFilter === 'all' || normalizeRbacTierFromCsv(m.rbac_tier) === roleFilter;
      const matchesDepartment = departmentFilter === 'all' || (m.department || '') === departmentFilter;
      return matchesSearch && matchesRole && matchesDepartment;
    });
  }, [overviewData?.members, search, roleFilter, departmentFilter]);

  if (isLoading && !overviewData) {
    return (
      <div className="card p-8 text-center text-sm text-dos-muted flex items-center justify-center gap-2">
        <RefreshCw size={16} className="animate-spin" /> Loading organization…
      </div>
    );
  }

  if (error && !overviewData) {
    return (
      <div className="card border-dos-border bg-dos-surface2/40 p-4 text-sm text-dos-muted flex items-center gap-3">
        <RefreshCw size={14} className="shrink-0" />
        <span>Could not load organization data. Check your connection and try again.</span>
        <button type="button" onClick={() => refetch()} className="ml-auto text-xs text-dos-accent hover:underline shrink-0">Retry</button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {!orgAdminAvailable && (
        <div className="card border-dos-border bg-dos-surface2/40 p-3 text-xs text-dos-muted">
          Organization admin API is unavailable on this backend. Showing team data from bootstrap in read-only mode.
        </div>
      )}

      {passwordBanner && orgAdminAvailable && (
        <div
          className="card border-2 border-amber-500/45 bg-amber-500/[0.07] ring-1 ring-amber-500/15"
          role="status"
          aria-live="polite"
        >
          <div className="flex items-start justify-between gap-3 mb-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-dos-text">
              <KeyRound size={16} className="text-amber-600 shrink-0" aria-hidden />
              Temporary sign-in password{passwordBanner.kind === 'batch' ? 's' : ''}
            </div>
            <button
              type="button"
              onClick={() => {
                setPasswordBanner(null);
                setCopyAckKey(null);
              }}
              className="p-1 rounded-lg text-dos-muted hover:text-dos-text hover:bg-dos-surface2/80"
              aria-label="Dismiss password notice"
            >
              <X size={16} />
            </button>
          </div>
          <p className="text-[11px] text-dos-muted mb-3 leading-relaxed">
            {passwordBanner.kind === 'recovery'
              ? 'Share this temporary password securely with the member. Their previous password no longer works. They must set a new password on next sign-in. It is not stored in plain text and cannot be shown again.'
              : 'Give this to the new member securely. They must change it on first login. It is not stored in plain text and cannot be shown again.'}
          </p>
          {passwordBanner.kind === 'single' || passwordBanner.kind === 'recovery' ? (
            <div className="space-y-2">
              <div className="text-xs font-medium text-dos-text break-all">{passwordBanner.email}</div>
              <div className="flex flex-col sm:flex-row items-stretch gap-2">
                <div className="relative flex-1 min-w-0">
                  <code className="block w-full rounded-lg border border-dos-border bg-dos-surface px-3 py-2.5 pr-10 text-sm font-mono text-dos-text break-all">
                    {bannerPwMasked
                      ? '\u2022'.repeat(Math.max(String(passwordBanner.password || '').length, 8))
                      : passwordBanner.password}
                  </code>
                  <button
                    type="button"
                    onClick={() => setBannerPwMasked((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-dos-muted hover:bg-dos-surface2 hover:text-dos-text"
                    aria-label={bannerPwMasked ? 'Show password' : 'Hide password'}
                    aria-pressed={!bannerPwMasked}
                  >
                    {bannerPwMasked ? <Eye size={16} strokeWidth={2} aria-hidden /> : <EyeOff size={16} strokeWidth={2} aria-hidden />}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => copyText(
                    passwordBanner.password,
                    passwordBanner.kind === 'recovery' ? 'recovery' : 'single',
                  )}
                  className="shrink-0 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-dos-accent text-white text-xs font-semibold hover:bg-dos-accent/90"
                >
                  {copyAckKey === (passwordBanner.kind === 'recovery' ? 'recovery' : 'single') ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
                  {copyAckKey === (passwordBanner.kind === 'recovery' ? 'recovery' : 'single') ? 'Copied' : 'Copy password'}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
              {passwordBanner.rows.map((row, i) => {
                const ack = `b-${i}`;
                const rowMasked = batchPwMasked[i] === true;
                const pw = row.temporaryPassword || '';
                return (
                  <div
                    key={`${row.email}-${i}`}
                    className="flex flex-col gap-2 border-b border-dos-border/50 pb-3 last:border-0 last:pb-0"
                  >
                    <div className="text-xs font-medium text-dos-text truncate" title={row.email}>
                      {row.email}
                    </div>
                    <div className="flex flex-col sm:flex-row items-stretch gap-2">
                      <div className="relative flex-1 min-w-0">
                        <code className="block w-full rounded-lg border border-dos-border bg-dos-surface px-2.5 py-2 pr-9 text-xs font-mono text-dos-text break-all">
                          {rowMasked ? '\u2022'.repeat(Math.max(String(pw).length, 8)) : pw}
                        </code>
                        <button
                          type="button"
                          onClick={() => setBatchPwMasked((prev) => ({ ...prev, [i]: !rowMasked }))}
                          className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-dos-muted hover:bg-dos-surface2 hover:text-dos-text"
                          aria-label={rowMasked ? 'Show password' : 'Hide password'}
                          aria-pressed={!rowMasked}
                        >
                          {rowMasked ? <Eye size={14} strokeWidth={2} aria-hidden /> : <EyeOff size={14} strokeWidth={2} aria-hidden />}
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => copyText(row.temporaryPassword, ack)}
                        className="shrink-0 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-dos-border text-xs font-semibold text-dos-text hover:bg-dos-surface2"
                      >
                        {copyAckKey === ack ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
                        {copyAckKey === ack ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  </div>
                );
              })}
              <button
                type="button"
                onClick={() =>
                  copyText(
                    passwordBanner.rows.map((r) => `${r.email}\t${r.temporaryPassword}`).join('\n'),
                    'batch-all',
                  )
                }
                className="text-xs font-semibold text-dos-accent hover:underline"
              >
                {copyAckKey === 'batch-all' ? 'Copied all (TSV)' : 'Copy all (email + tab + password per line)'}
              </button>
            </div>
          )}
        </div>
      )}

      <div className="card">
        <div className="flex items-center gap-2 mb-3 pb-3 border-b border-dos-border">
          <Building2 size={16} className="text-dos-accent" />
          <h3 className="text-sm font-semibold text-dos-text">Departments</h3>
        </div>
        <p className="text-xs text-dos-muted mb-3">
          One department per line. Used for assignments and reporting. Saving replaces the list (existing member department strings are not auto-updated).
        </p>
        <textarea
          value={deptText}
          onChange={(e) => {
            setDeptText(e.target.value);
            setDeptDirty(true);
          }}
          rows={6}
          className="input-field w-full font-mono text-xs bg-white/80"
          placeholder="Engineering&#10;Product&#10;Operations"
        />
        <button
          type="button"
          disabled={saveDepts.isPending || !orgAdminAvailable}
          onClick={() => saveDepts.mutate()}
          className="btn-primary mt-3 inline-flex items-center gap-2"
        >
          <Save size={14} />
          {saveDepts.isPending ? 'Saving…' : 'Save departments'}
        </button>
      </div>

      <div className="card">
        <div className="flex items-center gap-2 mb-3 pb-3 border-b border-dos-border">
          <UserPlus size={16} className="text-dos-accent" />
          <h3 className="text-sm font-semibold text-dos-text">Add member</h3>
        </div>
        <p className="text-xs text-dos-muted mb-3">
          Creates an account in this workspace immediately (no email invite). A random temporary password is shown once after you save — the member must set a new password on first login.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-[10px] font-medium text-dos-muted uppercase tracking-wider">Work email</label>
            <input
              type="email"
              value={addForm.email}
              onChange={(e) => setAddForm((s) => ({ ...s, email: e.target.value }))}
              className="input-field mt-1 bg-white/80"
              placeholder="colleague@company.com"
            />
          </div>
          <div>
            <label className="text-[10px] font-medium text-dos-muted uppercase tracking-wider">Full name</label>
            <input
              value={addForm.fullName}
              onChange={(e) => setAddForm((s) => ({ ...s, fullName: e.target.value }))}
              className="input-field mt-1 bg-white/80"
              placeholder="Jane Doe"
            />
          </div>
          <div>
            <label className="text-[10px] font-medium text-dos-muted uppercase tracking-wider">Department</label>
            <input
              list="settings-add-dept"
              value={addForm.department}
              onChange={(e) => setAddForm((s) => ({ ...s, department: e.target.value }))}
              className="input-field mt-1 bg-white/80"
              placeholder="Pick or type a department"
            />
            <datalist id="settings-add-dept">
              {deptNames.map((n) => (
                <option key={n} value={n} />
              ))}
            </datalist>
          </div>
          <div>
            <label className="text-[10px] font-medium text-dos-muted uppercase tracking-wider">Access role</label>
            <select
              value={addForm.rbac_tier}
              onChange={(e) => setAddForm((s) => ({ ...s, rbac_tier: e.target.value }))}
              className="input-field mt-1 bg-white/80"
            >
              {ROLE_OPTIONS.map((r) => (
                <option key={r.value} value={r.value}>{r.label}</option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="text-[10px] font-medium text-dos-muted uppercase tracking-wider">Job title (optional)</label>
            <input
              value={addForm.job_title}
              onChange={(e) => setAddForm((s) => ({ ...s, job_title: e.target.value }))}
              className="input-field mt-1 bg-white/80"
              placeholder="e.g. Senior Analyst"
            />
          </div>
        </div>
        {addMsg && (
          <p className="text-xs mt-2 text-dos-muted break-words whitespace-pre-wrap">{addMsg}</p>
        )}
        <button
          type="button"
          disabled={
            addMember.isPending
            || !addForm.email.trim()
            || !addForm.fullName.trim()
            || !addForm.department.trim()
            || !orgAdminAvailable
          }
          onClick={() => {
            setAddMsg('');
            addMember.mutate();
          }}
          className="btn-primary mt-3 inline-flex items-center gap-2"
        >
          <UserPlus size={14} />
          {addMember.isPending ? 'Adding…' : 'Add member'}
        </button>
      </div>

      <div className="card">
        <div className="flex items-center gap-2 mb-3 pb-3 border-b border-dos-border">
          <Upload size={16} className="text-dos-accent" />
          <h3 className="text-sm font-semibold text-dos-text">Add members from CSV</h3>
        </div>
        <p className="text-xs text-dos-muted mb-3">
          CSV headers: <span className="font-mono">email,name,department,role</span>.
          Optional hierarchy column: <span className="font-mono">manager_email</span> (the email of this person&apos;s supervisor — used to build the Org Chart tree).
          Roles: <span className="font-mono">owner, admin, manager, lead, contributor, viewer</span> (aliases like employee → contributor).
        </p>
        <input
          type="file"
          accept=".csv,text/csv"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            try {
              const text = await file.text();
              const parsed = parseFamilyCsv(text);
              setBulkRows(parsed);
              setBulkMsg(`Loaded ${parsed.length} row(s) from ${file.name}.`);
            } catch (err) {
              setBulkRows([]);
              setBulkMsg(err instanceof Error ? err.message : 'Could not parse CSV');
            }
          }}
          className="text-xs"
        />
        {!!bulkRows.length && (
          <div className="mt-3 max-h-36 overflow-auto rounded-lg border border-dos-border bg-dos-surface2/40 p-2 text-[11px]">
            {bulkRows.slice(0, 8).map((r, i) => (
              <div key={`${r.email}-${i}`} className="flex items-center justify-between gap-2 py-0.5">
                <span className="font-mono">{r.email}</span>
                <span>{r.fullName || '—'}</span>
                <span>{r.department || '—'}</span>
                <span>{tierLabel(r.rbac_tier)}</span>
                <span className="font-mono text-dos-muted">↗ {r.manager_email || '—'}</span>
              </div>
            ))}
            {bulkRows.length > 8 && (
              <div className="pt-1 text-dos-muted">…and {bulkRows.length - 8} more</div>
            )}
          </div>
        )}
        {bulkMsg && <p className="text-xs mt-2 text-dos-muted break-words whitespace-pre-wrap">{bulkMsg}</p>}
        <button
          type="button"
          disabled={bulkAdd.isPending || !bulkRows.length || !orgAdminAvailable}
          onClick={() => bulkAdd.mutate()}
          className="btn-primary mt-3 inline-flex items-center gap-2"
        >
          <Upload size={14} />
          {bulkAdd.isPending ? 'Adding…' : 'Add members from CSV'}
        </button>
      </div>

      <div className="card">
        <div className="flex items-center justify-between mb-3 pb-3 border-b border-dos-border">
          <div className="flex items-center gap-2">
            <Users size={16} className="text-dos-accent" />
            <h3 className="text-sm font-semibold text-dos-text">Family list</h3>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setFamilyListExpanded((v) => !v)}
              className="text-[10px] text-dos-accent hover:underline"
            >
              {familyListExpanded ? 'Collapse' : 'Expand'}
            </button>
            <button
              type="button"
              onClick={() => refetch()}
              className="text-[10px] text-dos-accent hover:underline inline-flex items-center gap-1"
            >
              <RefreshCw size={12} /> Refresh
            </button>
          </div>
        </div>
        {familyListExpanded && (
          <>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2 mb-3">
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="input-field text-xs bg-white/80"
                placeholder="Search by name, email, department"
              />
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="input-field text-xs bg-white/80"
              >
                {roleValues.map((r) => (
                  <option key={r} value={r}>
                    {r === 'all' ? 'All roles' : tierLabel(r)}
                  </option>
                ))}
              </select>
              <select
                value={departmentFilter}
                onChange={(e) => setDepartmentFilter(e.target.value)}
                className="input-field text-xs bg-white/80"
              >
                <option value="all">All departments</option>
                {deptNames.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>
            <div className="flex gap-2 mb-3">
              <button
                type="button"
                onClick={() => setExpandedMemberIds(Object.fromEntries(filteredMembers.map((m) => [m.id, true])))}
                className="text-[10px] text-dos-accent hover:underline"
              >
                Expand all
              </button>
              <button
                type="button"
                onClick={() => setExpandedMemberIds({})}
                className="text-[10px] text-dos-muted hover:underline"
              >
                Collapse all
              </button>
            </div>
            <MemberRows
              members={filteredMembers}
              allMembers={overviewData?.members || []}
              departments={deptNames}
              onSaved={invalidateAll}
              readOnly={!orgAdminAvailable}
              expandedMemberIds={expandedMemberIds}
              setExpandedMemberIds={setExpandedMemberIds}
              onPasswordRecovered={(email, temporaryPassword) => {
                setPasswordBanner({ kind: 'recovery', email, password: temporaryPassword });
                setCopyAckKey(null);
                invalidateAll();
                refetch();
              }}
            />
          </>
        )}
      </div>
    </div>
  );
}

function MemberRows({
  members,
  allMembers,
  departments,
  onSaved,
  expandedMemberIds,
  setExpandedMemberIds,
  readOnly,
  onPasswordRecovered,
}) {
  const queryClient = useQueryClient();
  const afterSave = () => {
    onSaved();
    queryClient.invalidateQueries({ queryKey: ['org-overview'] });
  };

  return (
    <div className="space-y-4">
      {members.map((m) => (
        <MemberRow
          key={m.id}
          member={m}
          allMembers={allMembers}
          departments={departments}
          onSaved={afterSave}
          readOnly={readOnly}
          onPasswordRecovered={onPasswordRecovered}
          expanded={!!expandedMemberIds[m.id]}
          setExpanded={(next) => setExpandedMemberIds((prev) => ({ ...prev, [m.id]: next }))}
        />
      ))}
      {members.length === 0 && (
        <p className="text-xs text-dos-muted">No matching family members.</p>
      )}
    </div>
  );
}

function MemberRow({
  member, allMembers, departments, onSaved, onPasswordRecovered, expanded, setExpanded, readOnly,
}) {
  const queryClient = useQueryClient();
  const [department, setDepartment] = useState(member.department || '');
  const [rbac_tier, setRbacTier] = useState(() => normalizeRbacTierFromCsv(member.rbac_tier));
  const [job_title, setJobTitle] = useState(member.job_title || '');
  const [name, setName] = useState(member.name || '');
  const [manager_id, setManagerId] = useState(member.manager_id ? String(member.manager_id) : '');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const [removeOpen, setRemoveOpen] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const [recovering, setRecovering] = useState(false);

  const managerOptions = useMemo(() => {
    const list = Array.isArray(allMembers) ? allMembers : [];
    return [...list]
      .filter((x) => x.id !== member.id)
      .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), undefined, { sensitivity: 'base' }));
  }, [allMembers, member.id]);

  React.useEffect(() => {
    setDepartment(member.department || '');
    setRbacTier(normalizeRbacTierFromCsv(member.rbac_tier));
    setJobTitle(member.job_title || '');
    setName(member.name || '');
    setManagerId(member.manager_id ? String(member.manager_id) : '');
  }, [member]);

  const tierLocked = isOwnerOrAdminTier(member.rbac_tier);
  const isCeo = member.role_type === 'ceo';
  const savedManagerId = member.manager_id ? String(member.manager_id) : '';
  const dirty =
    department !== (member.department || '')
    || (!tierLocked && rbac_tier !== normalizeRbacTierFromCsv(member.rbac_tier))
    || job_title !== (member.job_title || '')
    || name !== (member.name || '')
    || manager_id !== savedManagerId;

  async function save() {
    setSaving(true);
    setErr('');
    try {
      const body = {
        name,
        job_title,
        department,
        manager_id: manager_id || null,
      };
      if (!tierLocked) body.rbac_tier = rbac_tier;
      await patchOrgMember(member.id, body);
      onSaved();
      queryClient.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  async function confirmPasswordRecovery() {
    setRecovering(true);
    setErr('');
    try {
      const json = await postOrgMemberPasswordRecovery(member.id);
      const d = json?.data ?? {};
      const tp = typeof d.temporaryPassword === 'string' ? d.temporaryPassword : '';
      const em = typeof d.email === 'string' ? d.email : member.email;
      if (tp && onPasswordRecovered) {
        onPasswordRecovered(em, tp);
      }
      setRecoveryOpen(false);
      queryClient.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Password recovery failed');
    } finally {
      setRecovering(false);
    }
  }

  async function confirmRemove() {
    setRemoving(true);
    setErr('');
    try {
      await deleteOrgMember(member.id);
      setRemoveOpen(false);
      onSaved();
      queryClient.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Remove failed');
    } finally {
      setRemoving(false);
    }
  }

  const status = member.userId ? (
    <span className="text-[10px] font-semibold text-dos-success">Active</span>
  ) : (
    <span className="text-[10px] font-semibold text-amber-700">Pending</span>
  );

  return (
    <div className="rounded-xl border border-dos-border p-4 bg-dos-surface2/30 space-y-3">
      <DestructiveConfirmDialog
        open={recoveryOpen}
        title="Reset password?"
        description="Their current password will stop working immediately. A new temporary password will be shown once — copy it and share it securely. They must set a new password on next sign-in."
        highlight={member.email}
        confirmLabel="Reset password"
        loading={recovering}
        onConfirm={confirmPasswordRecovery}
        onCancel={() => !recovering && setRecoveryOpen(false)}
      />
      <DestructiveConfirmDialog
        open={removeOpen}
        title="Remove member?"
        description="They will lose access to this workspace. This cannot be undone."
        highlight={member.email}
        confirmLabel="Remove member"
        loading={removing}
        onConfirm={confirmRemove}
        onCancel={() => !removing && setRemoveOpen(false)}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="font-mono text-[10px] text-dos-muted">{member.email}</div>
        <div className="flex items-center gap-2 flex-wrap justify-end">
          {status}
          {!readOnly && member.userId && (
            <button
              type="button"
              onClick={() => setRecoveryOpen(true)}
              className="text-[10px] font-medium text-dos-accent hover:underline inline-flex items-center gap-1"
            >
              <KeyRound size={12} aria-hidden />
              Password recovery
            </button>
          )}
          <button type="button" className="text-[10px] text-dos-accent hover:underline" onClick={() => setExpanded(!expanded)}>
            {expanded ? 'Collapse' : 'Expand'}
          </button>
        </div>
      </div>
      {err && <p className="text-[10px] text-red-600">{err}</p>}
      {expanded && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            <div>
              <label className="text-[9px] text-dos-muted uppercase">Name</label>
              <input value={name} onChange={(e) => setName(e.target.value)} className="input-field mt-0.5 text-xs bg-white/80" />
            </div>
            <div>
              <label className="text-[9px] text-dos-muted uppercase">Title</label>
              <input value={job_title} onChange={(e) => setJobTitle(e.target.value)} className="input-field mt-0.5 text-xs bg-white/80" />
            </div>
            <div>
              <label className="text-[9px] text-dos-muted uppercase">Department</label>
              <select value={department} onChange={(e) => setDepartment(e.target.value)} className="input-field mt-0.5 text-xs bg-white/80">
                <option value="">—</option>
                {departments.map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[9px] text-dos-muted uppercase">Role</label>
              {tierLocked ? (
                <div className="input-field mt-0.5 text-xs bg-dos-surface2 text-dos-muted py-2">
                  {tierLabel(member.rbac_tier)} (workspace owner/admin — not editable here)
                </div>
              ) : (
                <select value={rbac_tier} onChange={(e) => setRbacTier(e.target.value)} className="input-field mt-0.5 text-xs bg-white/80">
                  {ROLE_OPTIONS.map((r) => (
                    <option key={r.value} value={r.value}>{r.label}</option>
                  ))}
                </select>
              )}
            </div>
            <div className="sm:col-span-2 lg:col-span-4">
              <label className="text-[9px] text-dos-muted uppercase">Reports to (org chart)</label>
              <select
                value={manager_id}
                onChange={(e) => setManagerId(e.target.value)}
                disabled={readOnly}
                className="input-field mt-0.5 text-xs bg-white/80 max-w-xl"
              >
                <option value="">— None (root of chart) —</option>
                {managerOptions.map((opt) => (
                  <option key={opt.id} value={String(opt.id)}>
                    {opt.name || opt.email}
                    {opt.job_title ? ` · ${opt.job_title}` : ''}
                  </option>
                ))}
              </select>
              <p className="text-[10px] text-dos-muted mt-1 leading-relaxed">
                Sets who this person reports to on People → Org Chart. Leave empty for a top-level role (e.g. CEO).
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!dirty || saving || readOnly}
              onClick={save}
              className="text-xs font-medium px-3 py-1.5 rounded-lg bg-dos-accent text-white disabled:opacity-40"
            >
              {saving ? 'Saving…' : 'Save changes'}
            </button>
            {!readOnly && !isCeo && (
              <button
                type="button"
                onClick={() => setRemoveOpen(true)}
                className="text-xs font-medium px-3 py-1.5 rounded-lg border border-dos-danger/40 text-dos-danger hover:bg-dos-danger/10 inline-flex items-center gap-1"
              >
                <Trash2 size={12} />
                Remove
              </button>
            )}
          </div>
        </>
      )}
      {!expanded && (
        <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-2 text-xs text-dos-muted">
          <div>{member.name || '—'}</div>
          <div>{member.department || '—'}</div>
          <div>{tierLabel(member.rbac_tier) || '—'}</div>
          <div>{member.job_title || '—'}</div>
          <div className="truncate" title="Reports to (org chart)">
            <span className="text-[9px] uppercase tracking-wider text-dos-muted/80 mr-1">Reports to</span>
            {(() => {
              const mgrId = member.manager_id ? String(member.manager_id) : '';
              if (!mgrId) return '—';
              const mgr = (allMembers || []).find((x) => String(x.id) === mgrId);
              return mgr?.name || mgr?.email || '—';
            })()}
          </div>
        </div>
      )}
    </div>
  );
}
