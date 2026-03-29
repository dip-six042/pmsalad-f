import React, { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Building2, Mail, UserPlus, RefreshCw, Trash2, Save, Users,
} from 'lucide-react';
import {
  fetchOrgOverview,
  putOrgDepartments,
  patchOrgMember,
  postOrgInvite,
  deleteOrgInvite,
} from '../../lib/orgAdminApi';
import { useDummyData } from '../../data/useDummyData';
import { getEffectiveTenantSlug, getAccessToken } from '../../lib/apiClient';

// Matches TEAM_MEMBERS.rbac_tier in pmsalad-b/data/dummy.js (owner | admin | manager | lead | contributor | viewer)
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
  if (Object.values(idx).some((v) => v < 0)) {
    throw new Error('CSV must include headers: email,name,department,role');
  }
  return rows
    .map((line) => parseCsvLine(line))
    .map((cols) => ({
      email: cols[idx.email] || '',
      fullName: cols[idx.name] || '',
      department: cols[idx.department] || '',
      rbac_tier: normalizeRbacTierFromCsv(cols[idx.role]),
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
  const { data: bootstrapData } = useDummyData();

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
    queryClient.invalidateQueries({ queryKey: ['bootstrap'] });
  };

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

  const [invite, setInvite] = useState({
    email: '',
    fullName: '',
    department: '',
    rbac_tier: 'contributor',
    sendEmail: true,
  });
  const [inviteMsg, setInviteMsg] = useState('');
  const [bulkRows, setBulkRows] = useState([]);
  const [bulkMsg, setBulkMsg] = useState('');
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [departmentFilter, setDepartmentFilter] = useState('all');
  const [expandedMemberIds, setExpandedMemberIds] = useState({});
  const [familyListExpanded, setFamilyListExpanded] = useState(true);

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

  const sendInvite = useMutation({
    mutationFn: () =>
      postOrgInvite({
        email: invite.email.trim(),
        fullName: invite.fullName.trim(),
        department: invite.department,
        rbac_tier: invite.rbac_tier,
        headOfDepartment: invite.rbac_tier === 'lead',
        sendEmail: invite.sendEmail,
      }),
    onSuccess: (json) => {
      setInviteMsg(
        json?.data?.inviteLink
          ? `Invite created (email off). Link: ${json.data.inviteLink}`
          : 'Invitation sent.'
      );
      setInvite((s) => ({ ...s, email: '', fullName: '' }));
      invalidateAll();
      refetch();
    },
    onError: (e) => {
      setInviteMsg(e instanceof Error ? e.message : 'Invite failed');
    },
  });

  const revoke = useMutation({
    mutationFn: (email) => deleteOrgInvite(email),
    onSuccess: () => {
      invalidateAll();
      refetch();
    },
  });

  const bulkInvite = useMutation({
    mutationFn: async () => {
      const results = await Promise.allSettled(
        bulkRows.map((r) =>
          postOrgInvite({
            email: r.email.trim(),
            fullName: r.fullName.trim(),
            department: r.department,
            rbac_tier: r.rbac_tier,
            headOfDepartment: r.rbac_tier === 'lead',
            sendEmail: true,
          })
        )
      );
      const success = results.filter((r) => r.status === 'fulfilled').length;
      const failed = results.length - success;
      return { success, failed };
    },
    onSuccess: ({ success, failed }) => {
      setBulkMsg(`Batch upload complete: ${success} sent, ${failed} failed.`);
      invalidateAll();
      refetch();
    },
    onError: (e) => {
      setBulkMsg(e instanceof Error ? e.message : 'Batch upload failed');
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
        <button onClick={() => refetch()} className="ml-auto text-xs text-dos-accent hover:underline shrink-0">Retry</button>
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
      {/* Departments */}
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

      {/* Invite */}
      <div className="card">
        <div className="flex items-center gap-2 mb-3 pb-3 border-b border-dos-border">
          <UserPlus size={16} className="text-dos-accent" />
          <h3 className="text-sm font-semibold text-dos-text">Add family member</h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-[10px] font-medium text-dos-muted uppercase tracking-wider">Work email</label>
            <input
              type="email"
              value={invite.email}
              onChange={(e) => setInvite((s) => ({ ...s, email: e.target.value }))}
              className="input-field mt-1 bg-white/80"
              placeholder="colleague@company.com"
            />
          </div>
          <div>
            <label className="text-[10px] font-medium text-dos-muted uppercase tracking-wider">Full name</label>
            <input
              value={invite.fullName}
              onChange={(e) => setInvite((s) => ({ ...s, fullName: e.target.value }))}
              className="input-field mt-1 bg-white/80"
              placeholder="Jane Doe"
            />
          </div>
          <div>
            <label className="text-[10px] font-medium text-dos-muted uppercase tracking-wider">Department</label>
            <input
              list="settings-invite-dept"
              value={invite.department}
              onChange={(e) => setInvite((s) => ({ ...s, department: e.target.value }))}
              className="input-field mt-1 bg-white/80"
              placeholder="Pick or type a department"
            />
            <datalist id="settings-invite-dept">
              {deptNames.map((n) => (
                <option key={n} value={n} />
              ))}
            </datalist>
          </div>
          <div>
            <label className="text-[10px] font-medium text-dos-muted uppercase tracking-wider">Role</label>
            <select
              value={invite.rbac_tier}
              onChange={(e) => setInvite((s) => ({ ...s, rbac_tier: e.target.value }))}
              className="input-field mt-1 bg-white/80"
            >
              {ROLE_OPTIONS.map((r) => (
                <option key={r.value} value={r.value}>{r.label}</option>
              ))}
            </select>
          </div>
        </div>
        <label className="flex items-center gap-2 mt-3 text-xs text-dos-text cursor-pointer">
          <input
            type="checkbox"
            checked={invite.sendEmail}
            onChange={(e) => setInvite((s) => ({ ...s, sendEmail: e.target.checked }))}
          />
          Send invitation email (if Resend is configured; otherwise check server logs for the link)
        </label>
        {inviteMsg && (
          <p className="text-xs mt-2 text-dos-muted break-all">{inviteMsg}</p>
        )}
        <button
          type="button"
          disabled={sendInvite.isPending || !invite.email.trim() || !orgAdminAvailable}
          onClick={() => {
            setInviteMsg('');
            sendInvite.mutate();
          }}
          className="btn-primary mt-3 inline-flex items-center gap-2"
        >
          <Mail size={14} />
          {sendInvite.isPending ? 'Sending…' : 'Send invite'}
        </button>
      </div>

      <div className="card">
        <div className="flex items-center gap-2 mb-3 pb-3 border-b border-dos-border">
          <Mail size={16} className="text-dos-accent" />
          <h3 className="text-sm font-semibold text-dos-text">Batch upload family members via CSV</h3>
        </div>
        <p className="text-xs text-dos-muted mb-3">
          Upload a CSV with headers: <span className="font-mono">email,name,department,role</span>.
          Role values: <span className="font-mono">owner, admin, manager, lead, contributor, viewer</span> (or aliases like employee → contributor).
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
              </div>
            ))}
            {bulkRows.length > 8 && (
              <div className="pt-1 text-dos-muted">…and {bulkRows.length - 8} more</div>
            )}
          </div>
        )}
        {bulkMsg && <p className="text-xs mt-2 text-dos-muted break-all">{bulkMsg}</p>}
        <button
          type="button"
          disabled={bulkInvite.isPending || !bulkRows.length || !orgAdminAvailable}
          onClick={() => bulkInvite.mutate()}
          className="btn-primary mt-3 inline-flex items-center gap-2"
        >
          <Mail size={14} />
          {bulkInvite.isPending ? 'Uploading…' : 'Send batch invites'}
        </button>
      </div>

      {/* Pending invites */}
      {(overviewData?.pendingInvites?.length > 0) && (
        <div className="card">
          <div className="flex items-center gap-2 mb-3 pb-3 border-b border-dos-border">
            <Mail size={16} className="text-dos-accent" />
            <h3 className="text-sm font-semibold text-dos-text">Pending invitations</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-dos-muted border-b border-dos-border">
                  <th className="py-2 pr-2">Email</th>
                  <th className="py-2 pr-2">Name</th>
                  <th className="py-2 pr-2">Dept</th>
                  <th className="py-2 pr-2">Role</th>
                  <th className="py-2 w-20" />
                </tr>
              </thead>
              <tbody>
                {overviewData.pendingInvites.map((p) => (
                  <tr key={p.email} className="border-b border-dos-border/60">
                    <td className="py-2 pr-2 font-mono">{p.email}</td>
                    <td className="py-2 pr-2">{p.fullName || '—'}</td>
                    <td className="py-2 pr-2">{p.department || '—'}</td>
                    <td className="py-2 pr-2">{tierLabel(p.rbac_tier)}</td>
                    <td className="py-2">
                      <button
                        type="button"
                        title="Remove invite"
                        disabled={revoke.isPending}
                        onClick={() => revoke.mutate(p.email)}
                        className="px-2 py-1 text-[10px] rounded-md text-dos-muted hover:text-red-600 hover:bg-red-50 inline-flex items-center gap-1"
                      >
                        <Trash2 size={12} />
                        Remove invite
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Team members */}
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

              </button>
              <button
                type="button"
                onClick={() => setExpandedMemberIds({})}
                className="text-[10px] text-dos-muted hover:underline"
              >
              </button>
            </div>
            <MemberRows
              members={filteredMembers}
              departments={deptNames}
              onSaved={invalidateAll}
              readOnly={!orgAdminAvailable}
              expandedMemberIds={expandedMemberIds}
              setExpandedMemberIds={setExpandedMemberIds}
            />
          </>
        )}
      </div>
    </div>
  );
}

function MemberRows({ members, departments, onSaved, expandedMemberIds, setExpandedMemberIds, readOnly }) {
  return (
    <div className="space-y-4">
      {members.map((m) => (
        <MemberRow
          key={m.id}
          member={m}
          departments={departments}
          onSaved={onSaved}
          readOnly={readOnly}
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

function MemberRow({ member, departments, onSaved, expanded, setExpanded, readOnly }) {
  const [department, setDepartment] = useState(member.department || '');
  const [rbac_tier, setRbacTier] = useState(() => normalizeRbacTierFromCsv(member.rbac_tier));
  const [job_title, setJobTitle] = useState(member.job_title || '');
  const [name, setName] = useState(member.name || '');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  React.useEffect(() => {
    setDepartment(member.department || '');
    setRbacTier(normalizeRbacTierFromCsv(member.rbac_tier));
    setJobTitle(member.job_title || '');
    setName(member.name || '');
  }, [member]);

  const tierLocked = isOwnerOrAdminTier(member.rbac_tier);
  const dirty =
    department !== (member.department || '')
    || (!tierLocked && rbac_tier !== normalizeRbacTierFromCsv(member.rbac_tier))
    || job_title !== (member.job_title || '')
    || name !== (member.name || '');

  async function save() {
    setSaving(true);
    setErr('');
    try {
      const body = { name, job_title, department };
      if (!tierLocked) body.rbac_tier = rbac_tier;
      await patchOrgMember(member.id, body);
      onSaved();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  const status = member.userId ? (
    <span className="text-[10px] font-semibold text-dos-success">Active</span>
  ) : (
    <span className="text-[10px] font-semibold text-amber-700">Invited</span>
  );

  return (
    <div className="rounded-xl border border-dos-border p-4 bg-dos-surface2/30 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="font-mono text-[10px] text-dos-muted">{member.email}</div>
        <div className="flex items-center gap-2">
          {status}
          <button type="button" className="text-[10px] text-dos-accent hover:underline" onClick={() => setExpanded(!expanded)}>
            {expanded ? 'Collapse' : 'Expand'}
          </button>
        </div>
      </div>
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
              {isOwnerOrAdminTier(member.rbac_tier) ? (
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
          </div>
          {err && <p className="text-[10px] text-red-600">{err}</p>}
          <button
            type="button"
            disabled={!dirty || saving || readOnly}
            onClick={save}
            className="text-xs font-medium px-3 py-1.5 rounded-lg bg-dos-accent text-white disabled:opacity-40"
          >
            {saving ? 'Saving…' : 'Save changes'}
          </button>
        </>
      )}
      {!expanded && (
        <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-4 gap-2 text-xs text-dos-muted">
          <div>{member.name || '—'}</div>
          <div>{member.department || '—'}</div>
          <div>{tierLabel(member.rbac_tier) || '—'}</div>
          <div>{member.job_title || '—'}</div>
        </div>
      )}
    </div>
  );
}
