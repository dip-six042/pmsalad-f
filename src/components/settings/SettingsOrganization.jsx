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
import { getEffectiveTenantSlug, getAccessToken } from '../../lib/apiClient';

const ROLE_OPTIONS = [
  { value: 'Contributor', label: 'Employee' },
  { value: 'Viewer', label: 'Viewer (read-only)' },
  { value: 'Lead', label: 'Head of department' },
  { value: 'Manager', label: 'Manager' },
];

function tierLabel(tier) {
  return ROLE_OPTIONS.find((r) => r.value === tier)?.label || tier;
}

export default function SettingsOrganization() {
  const queryClient = useQueryClient();
  const slug = getEffectiveTenantSlug();
  const token = getAccessToken();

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

  React.useEffect(() => {
    if (data?.departments && !deptDirty) {
      setDeptText(data.departments.map((d) => d.name).join('\n'));
    }
  }, [data?.departments, deptDirty]);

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
    rbac_tier: 'Contributor',
    sendEmail: true,
  });
  const [inviteMsg, setInviteMsg] = useState('');

  const sendInvite = useMutation({
    mutationFn: () =>
      postOrgInvite({
        email: invite.email.trim(),
        fullName: invite.fullName.trim(),
        department: invite.department,
        rbac_tier: invite.rbac_tier,
        headOfDepartment: invite.rbac_tier === 'Lead',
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

  const deptNames = useMemo(() => (data?.departments || []).map((d) => d.name), [data?.departments]);

  if (isLoading && !data) {
    return (
      <div className="card p-8 text-center text-sm text-dos-muted flex items-center justify-center gap-2">
        <RefreshCw size={16} className="animate-spin" /> Loading organization…
      </div>
    );
  }

  if (error) {
    return (
      <div className="card border-red-200 bg-red-50/50 p-4 text-sm text-red-800">
        {error instanceof Error ? error.message : 'Could not load organization.'}
        {' '}
        Only <strong>owners</strong> and <strong>admins</strong> can manage the org. If you are an employee, this is expected.
      </div>
    );
  }

  return (
    <div className="space-y-6">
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
          disabled={saveDepts.isPending}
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
          <h3 className="text-sm font-semibold text-dos-text">Invite teammate</h3>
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
          disabled={sendInvite.isPending || !invite.email.trim()}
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

      {/* Pending invites */}
      {(data?.pendingInvites?.length > 0) && (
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
                {data.pendingInvites.map((p) => (
                  <tr key={p.email} className="border-b border-dos-border/60">
                    <td className="py-2 pr-2 font-mono">{p.email}</td>
                    <td className="py-2 pr-2">{p.fullName || '—'}</td>
                    <td className="py-2 pr-2">{p.department || '—'}</td>
                    <td className="py-2 pr-2">{tierLabel(p.rbac_tier)}</td>
                    <td className="py-2">
                      <button
                        type="button"
                        title="Revoke invite"
                        disabled={revoke.isPending}
                        onClick={() => revoke.mutate(p.email)}
                        className="p-1.5 rounded-md text-dos-muted hover:text-red-600 hover:bg-red-50"
                      >
                        <Trash2 size={14} />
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
            <h3 className="text-sm font-semibold text-dos-text">Team members</h3>
          </div>
          <button
            type="button"
            onClick={() => refetch()}
            className="text-[10px] text-dos-accent hover:underline inline-flex items-center gap-1"
          >
            <RefreshCw size={12} /> Refresh
          </button>
        </div>
        <MemberRows members={data?.members || []} departments={deptNames} onSaved={invalidateAll} />
      </div>
    </div>
  );
}

function MemberRows({ members, departments, onSaved }) {
  return (
    <div className="space-y-4">
      {members.map((m) => (
        <MemberRow key={m.id} member={m} departments={departments} onSaved={onSaved} />
      ))}
      {members.length === 0 && (
        <p className="text-xs text-dos-muted">No members yet.</p>
      )}
    </div>
  );
}

function MemberRow({ member, departments, onSaved }) {
  const [department, setDepartment] = useState(member.department || '');
  const [rbac_tier, setRbacTier] = useState(member.rbac_tier || 'Contributor');
  const [job_title, setJobTitle] = useState(member.job_title || '');
  const [name, setName] = useState(member.name || '');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  React.useEffect(() => {
    setDepartment(member.department || '');
    setRbacTier(member.rbac_tier || 'Contributor');
    setJobTitle(member.job_title || '');
    setName(member.name || '');
  }, [member]);

  const tierLocked = ['Owner', 'Admin'].includes(member.rbac_tier);
  const dirty =
    department !== (member.department || '')
    || (!tierLocked && rbac_tier !== (member.rbac_tier || 'Contributor'))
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
        {status}
      </div>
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
          {['Owner', 'Admin'].includes(member.rbac_tier) ? (
            <div className="input-field mt-0.5 text-xs bg-dos-surface2 text-dos-muted py-2">
              {member.rbac_tier} (workspace owner/admin — not editable here)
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
        disabled={!dirty || saving}
        onClick={save}
        className="text-xs font-medium px-3 py-1.5 rounded-lg bg-dos-accent text-white disabled:opacity-40"
      >
        {saving ? 'Saving…' : 'Save changes'}
      </button>
    </div>
  );
}
