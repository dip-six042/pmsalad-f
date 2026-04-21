// ============================================================================
// SalesContactsTab — Company cards, 3 status sections, manual add, bulk import
// ============================================================================
import React, { useState, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Plus, X, Check, ChevronDown, ChevronRight, Search, Upload,
  Building2, Phone, Mail, Globe, ExternalLink, Edit2, Trash2, Users,
} from 'lucide-react';
import { fetchAuthJSON, API } from '../lib/apiClient';
import apolloLogo from '../assets/custom-icons/apollo.png';
import linkedinLogo from '../assets/custom-icons/linkedin sales nav.jpeg';
import gmailLogo from '../assets/custom-icons/gmail.png';

const CATEGORY_CONFIG = {
  startup:    { label: 'Startup',     color: '#3B82F6' },
  smb:        { label: 'SMB',         color: '#22C55E' },
  mid_market: { label: 'Mid-market',  color: '#F59E0B' },
  enterprise: { label: 'Enterprise',  color: '#8B5CF6' },
};

const SECTIONS = [
  { key: 'active_prospect', label: 'Active Prospects',  color: '#3B82F6' },
  { key: 'onboarded',       label: 'Onboarded',         color: '#22C55E' },
  { key: 'closed_lost',     label: 'Closed Lost',       color: '#EF4444' },
];

function CompanyInitials({ name, size = 40 }) {
  const initials = (name || '').split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
  return (
    <div
      className="rounded-lg bg-dos-accent/15 text-dos-accent flex items-center justify-center font-bold"
      style={{ width: size, height: size, fontSize: size * 0.35 }}
    >
      {initials || '?'}
    </div>
  );
}

// ── Add/Edit Contact Modal ─────────────────────────────────────────────────
function ContactFormModal({ contact, projectId, onClose, onSaved }) {
  const isEdit = !!contact;
  const [form, setForm] = useState({
    company_name: contact?.company_name || '',
    logo_url: contact?.logo_url || '',
    primary_contact_name: contact?.primary_contact_name || '',
    primary_contact_email: contact?.primary_contact_email || '',
    phone: contact?.phone || '',
    category: contact?.category || 'smb',
    url: contact?.url || '',
    description: contact?.description || '',
    icp_match: contact?.icp_match || '',
    notes: contact?.notes || '',
  });
  const [saving, setSaving] = useState(false);
  const [logoUploading, setLogoUploading] = useState(false);
  const logoInputRef = React.useRef(null);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  function handleLogoFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setLogoUploading(true);
    const reader = new FileReader();
    reader.onload = (ev) => {
      set('logo_url', ev.target.result);
      setLogoUploading(false);
    };
    reader.readAsDataURL(file);
  }

  async function handleSave() {
    if (!form.company_name.trim()) return;
    setSaving(true);
    try {
      if (isEdit) {
        await fetchAuthJSON(`${API}/contacts/${contact.id}`, {
          method: 'PATCH',
          body: JSON.stringify(form),
        });
      } else {
        await fetchAuthJSON(`${API}/contacts`, {
          method: 'POST',
          body: JSON.stringify({ ...form, project_id: projectId }),
        });
      }
      onSaved();
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ pointerEvents: 'none' }}>
      <div className="absolute inset-0 bg-black/30 backdrop-blur-[2px]" style={{ pointerEvents: 'auto' }} onClick={onClose} />
      <div className="relative bg-dos-surface border border-dos-border rounded-2xl shadow-2xl w-full max-w-lg max-h-[85vh] overflow-y-auto" style={{ pointerEvents: 'auto' }}>
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-dos-border">
          <h3 className="text-sm font-semibold text-dos-text">{isEdit ? 'Edit Company' : 'Add Company'}</h3>
          <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-dos-surface2 text-dos-muted"><X size={14} /></button>
        </div>
        <div className="px-5 py-4 space-y-3">
          <div>
            <label className="text-[10px] text-dos-muted uppercase tracking-wider font-semibold block mb-1">Company Name *</label>
            <input className="w-full bg-dos-surface2 border border-dos-border rounded-lg px-3 py-2 text-sm text-dos-text focus:outline-none focus:ring-1 focus:ring-dos-accent" value={form.company_name} onChange={(e) => set('company_name', e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[10px] text-dos-muted uppercase tracking-wider font-semibold block mb-1">Contact Name</label>
              <input className="w-full bg-dos-surface2 border border-dos-border rounded-lg px-3 py-2 text-sm text-dos-text focus:outline-none focus:ring-1 focus:ring-dos-accent" value={form.primary_contact_name} onChange={(e) => set('primary_contact_name', e.target.value)} />
            </div>
            <div>
              <label className="text-[10px] text-dos-muted uppercase tracking-wider font-semibold block mb-1">Contact Email</label>
              <input type="email" className="w-full bg-dos-surface2 border border-dos-border rounded-lg px-3 py-2 text-sm text-dos-text focus:outline-none focus:ring-1 focus:ring-dos-accent" value={form.primary_contact_email} onChange={(e) => set('primary_contact_email', e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[10px] text-dos-muted uppercase tracking-wider font-semibold block mb-1">Phone</label>
              <input className="w-full bg-dos-surface2 border border-dos-border rounded-lg px-3 py-2 text-sm text-dos-text focus:outline-none focus:ring-1 focus:ring-dos-accent" value={form.phone} onChange={(e) => set('phone', e.target.value)} />
            </div>
            <div>
              <label className="text-[10px] text-dos-muted uppercase tracking-wider font-semibold block mb-1">Category</label>
              <select className="w-full bg-dos-surface2 border border-dos-border rounded-lg px-3 py-2 text-sm text-dos-text focus:outline-none" value={form.category} onChange={(e) => set('category', e.target.value)}>
                {Object.entries(CATEGORY_CONFIG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className="text-[10px] text-dos-muted uppercase tracking-wider font-semibold block mb-1">Website URL</label>
            <input className="w-full bg-dos-surface2 border border-dos-border rounded-lg px-3 py-2 text-sm text-dos-text focus:outline-none focus:ring-1 focus:ring-dos-accent" value={form.url} onChange={(e) => set('url', e.target.value)} placeholder="https://" />
          </div>
          <div>
            <label className="text-[10px] text-dos-muted uppercase tracking-wider font-semibold block mb-1">Logo</label>
            <div className="flex gap-2 items-start">
              <div className="flex-1">
                <input className="w-full bg-dos-surface2 border border-dos-border rounded-lg px-3 py-2 text-sm text-dos-text focus:outline-none focus:ring-1 focus:ring-dos-accent" value={form.logo_url} onChange={(e) => set('logo_url', e.target.value)} placeholder="https://..." />
              </div>
              <button
                type="button"
                onClick={() => logoInputRef.current?.click()}
                disabled={logoUploading}
                title="Upload logo image"
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-dos-surface2 border border-dos-border rounded-lg text-dos-muted hover:text-dos-accent hover:border-dos-accent/40 transition-colors disabled:opacity-50 shrink-0"
              >
                <Upload size={13} />
                {logoUploading ? 'Loading…' : 'Upload'}
              </button>
              <input ref={logoInputRef} type="file" accept="image/*" className="hidden" onChange={handleLogoFileChange} />
            </div>
            {form.logo_url && form.logo_url.startsWith('data:') && (
              <div className="mt-2 flex items-center gap-2">
                <img src={form.logo_url} alt="Logo preview" className="w-8 h-8 rounded object-cover border border-dos-border" />
                <span className="text-[10px] text-dos-muted">Uploaded image</span>
              </div>
            )}
          </div>
          <div>
            <label className="text-[10px] text-dos-muted uppercase tracking-wider font-semibold block mb-1">Description</label>
            <textarea className="w-full bg-dos-surface2 border border-dos-border rounded-lg px-3 py-2 text-sm text-dos-text resize-none focus:outline-none focus:ring-1 focus:ring-dos-accent" rows={2} value={form.description} onChange={(e) => set('description', e.target.value)} />
          </div>
          <div>
            <label className="text-[10px] text-dos-muted uppercase tracking-wider font-semibold block mb-1">ICP Match</label>
            <input className="w-full bg-dos-surface2 border border-dos-border rounded-lg px-3 py-2 text-sm text-dos-text focus:outline-none focus:ring-1 focus:ring-dos-accent" value={form.icp_match} onChange={(e) => set('icp_match', e.target.value)} placeholder="How does this match your ICP?" />
          </div>
          <div>
            <label className="text-[10px] text-dos-muted uppercase tracking-wider font-semibold block mb-1">Notes</label>
            <textarea className="w-full bg-dos-surface2 border border-dos-border rounded-lg px-3 py-2 text-sm text-dos-text resize-none focus:outline-none focus:ring-1 focus:ring-dos-accent" rows={3} value={form.notes} onChange={(e) => set('notes', e.target.value)} />
          </div>
        </div>
        <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-dos-border">
          <button type="button" onClick={onClose} className="px-4 py-2 text-xs font-medium text-dos-muted hover:text-dos-text rounded-lg">Cancel</button>
          <button type="button" onClick={handleSave} disabled={saving || !form.company_name.trim()} className="px-4 py-2 text-xs font-medium bg-dos-accent text-white rounded-lg hover:bg-dos-accent/90 disabled:opacity-50">
            {saving ? 'Saving...' : isEdit ? 'Save Changes' : 'Add Company'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Bulk Import Modal ──────────────────────────────────────────────────────
function BulkImportModal({ projectId, onClose, onImported }) {
  const [source, setSource] = useState(null); // apollo | linkedin | email
  const [pasteData, setPasteData] = useState('');
  const [importing, setImporting] = useState(false);
  const [emailScanning, setEmailScanning] = useState(false);

  async function handleImport() {
    if (!pasteData.trim()) return;
    setImporting(true);
    try {
      const lines = pasteData.trim().split('\n').filter(Boolean);
      const contacts = lines.map((line) => {
        const parts = line.split(/[,\t]/).map(s => s.trim());
        return {
          company_name: parts[0] || '',
          primary_contact_name: parts[1] || '',
          primary_contact_email: parts[2] || '',
          phone: parts[3] || '',
        };
      });
      await fetchAuthJSON(`${API}/contacts/bulk-import`, {
        method: 'POST',
        body: JSON.stringify({ project_id: projectId, source: source || 'manual', contacts }),
      });
      onImported();
      onClose();
    } finally {
      setImporting(false);
    }
  }

  function simulateEmailScan() {
    setEmailScanning(true);
    setTimeout(() => {
      setPasteData('Acme Corp,John Smith,john@acme.com,+1-555-0101\nGlobex Inc,Jane Doe,jane@globex.io,+1-555-0202\nInitech,Bob Wilson,bob@initech.com,');
      setEmailScanning(false);
      setSource('email');
    }, 2500);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ pointerEvents: 'none' }}>
      <div className="absolute inset-0 bg-black/30 backdrop-blur-[2px]" style={{ pointerEvents: 'auto' }} onClick={onClose} />
      <div className="relative bg-dos-surface border border-dos-border rounded-2xl shadow-2xl w-full max-w-lg" style={{ pointerEvents: 'auto' }}>
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-dos-border">
          <h3 className="text-sm font-semibold text-dos-text">Bulk Import Contacts</h3>
          <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-dos-surface2 text-dos-muted"><X size={14} /></button>
        </div>

        {!source ? (
          <div className="px-5 py-6 space-y-3">
            <p className="text-xs text-dos-muted mb-4">Choose an import source:</p>
            <button onClick={() => setSource('apollo')} className="w-full flex items-center gap-3 p-3 rounded-xl border border-dos-border hover:border-dos-accent/40 hover:bg-dos-surface2 transition-colors text-left">
              <img src={apolloLogo} alt="Apollo" className="w-10 h-10 rounded-lg object-contain" />
              <div><div className="text-sm font-medium text-dos-text">Apollo</div><div className="text-[10px] text-dos-muted">Paste exported CSV data</div></div>
            </button>
            <button onClick={() => setSource('linkedin')} className="w-full flex items-center gap-3 p-3 rounded-xl border border-dos-border hover:border-dos-accent/40 hover:bg-dos-surface2 transition-colors text-left">
              <img src={linkedinLogo} alt="LinkedIn Sales Navigator" className="w-10 h-10 rounded-lg object-contain" />
              <div><div className="text-sm font-medium text-dos-text">LinkedIn</div><div className="text-[10px] text-dos-muted">Paste exported connections data</div></div>
            </button>
            <button onClick={simulateEmailScan} className="w-full flex items-center gap-3 p-3 rounded-xl border border-dos-border hover:border-dos-accent/40 hover:bg-dos-surface2 transition-colors text-left">
              <img src={gmailLogo} alt="Gmail" className="w-10 h-10 rounded-lg object-contain" />
              <div>
                <div className="text-sm font-medium text-dos-text">Email</div>
                <div className="text-[10px] text-dos-muted">Scan email threads for contacts</div>
              </div>
              {emailScanning && <div className="ml-auto"><div className="w-4 h-4 border-2 border-dos-accent border-t-transparent rounded-full animate-spin" /></div>}
            </button>
          </div>
        ) : (
          <div className="px-5 py-4 space-y-3">
            <div className="flex items-center gap-2">
              <button onClick={() => { setSource(null); setPasteData(''); }} className="text-xs text-dos-muted hover:text-dos-text">&larr; Back</button>
              <span className="text-xs font-medium text-dos-text capitalize">{source} Import</span>
            </div>
            <p className="text-[10px] text-dos-muted">Paste data below, one contact per line. Format: Company, Contact Name, Email, Phone</p>
            <textarea
              className="w-full bg-dos-surface2 border border-dos-border rounded-lg px-3 py-2 text-xs text-dos-text font-mono resize-none focus:outline-none focus:ring-1 focus:ring-dos-accent"
              rows={8}
              placeholder="Acme Corp, John Doe, john@acme.com, +1-555-0100"
              value={pasteData}
              onChange={(e) => setPasteData(e.target.value)}
            />
            <div className="flex items-center justify-end gap-2">
              <button type="button" onClick={onClose} className="px-4 py-2 text-xs font-medium text-dos-muted hover:text-dos-text rounded-lg">Cancel</button>
              <button
                type="button"
                onClick={handleImport}
                disabled={importing || !pasteData.trim()}
                className="px-4 py-2 text-xs font-medium bg-dos-accent text-white rounded-lg hover:bg-dos-accent/90 disabled:opacity-50"
              >
                {importing ? 'Importing...' : `Import ${pasteData.trim().split('\n').filter(Boolean).length} contacts`}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Contact Detail Panel ───────────────────────────────────────────────────
function ContactDetailPanel({ contact, onClose, onSaved, onDelete }) {
  const [editing, setEditing] = useState(false);
  const [notes, setNotes] = useState(contact.notes || '');
  const [savingNotes, setSavingNotes] = useState(false);
  const cat = CATEGORY_CONFIG[contact.category] || CATEGORY_CONFIG.smb;

  async function saveNotes() {
    setSavingNotes(true);
    try {
      await fetchAuthJSON(`${API}/contacts/${contact.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ notes }),
      });
      onSaved();
    } finally {
      setSavingNotes(false);
    }
  }

  async function handleDelete() {
    await fetchAuthJSON(`${API}/contacts/${contact.id}`, { method: 'DELETE' });
    onDelete();
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-end" style={{ pointerEvents: 'none' }}>
      <div className="absolute inset-0 bg-black/30 backdrop-blur-[2px]" style={{ pointerEvents: 'auto' }} onClick={onClose} />
      <div className="relative flex flex-col h-full bg-dos-surface border-l border-dos-border shadow-2xl overflow-y-auto" style={{ width: 480, maxWidth: '95vw', pointerEvents: 'auto' }}>
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-dos-border shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            {contact.logo_url ? (
              <img src={contact.logo_url} alt="" className="w-6 h-6 rounded object-cover" />
            ) : (
              <CompanyInitials name={contact.company_name} size={24} />
            )}
            <span className="text-sm font-semibold text-dos-text truncate">{contact.company_name}</span>
            <span style={{ background: `${cat.color}18`, color: cat.color, borderRadius: 4, padding: '1px 7px', fontSize: 10, fontWeight: 600 }}>{cat.label}</span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button type="button" onClick={() => setEditing(true)} className="p-1.5 rounded-lg hover:bg-dos-surface2 text-dos-muted hover:text-dos-text"><Edit2 size={13} /></button>
            <button type="button" onClick={handleDelete} className="p-1.5 rounded-lg hover:bg-dos-surface2 text-dos-muted hover:text-dos-danger"><Trash2 size={13} /></button>
            <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-dos-surface2 text-dos-muted hover:text-dos-text"><X size={14} /></button>
          </div>
        </div>

        <div className="px-5 py-4 space-y-4 flex-1">
          {/* Contact info */}
          <div className="space-y-2">
            {contact.primary_contact_name && (
              <div className="flex items-center gap-2 text-xs">
                <Users size={12} className="text-dos-muted shrink-0" />
                <span className="text-dos-text">{contact.primary_contact_name}</span>
              </div>
            )}
            {contact.primary_contact_email && (
              <div className="flex items-center gap-2 text-xs">
                <Mail size={12} className="text-dos-muted shrink-0" />
                <a href={`mailto:${contact.primary_contact_email}`} className="text-dos-accent hover:underline">{contact.primary_contact_email}</a>
              </div>
            )}
            {contact.phone && (
              <div className="flex items-center gap-2 text-xs">
                <Phone size={12} className="text-dos-muted shrink-0" />
                <span className="text-dos-text">{contact.phone}</span>
              </div>
            )}
            {contact.url && (
              <div className="flex items-center gap-2 text-xs">
                <Globe size={12} className="text-dos-muted shrink-0" />
                <a href={contact.url.startsWith('http') ? contact.url : `https://${contact.url}`} target="_blank" rel="noopener noreferrer" className="text-dos-accent hover:underline flex items-center gap-1">
                  {contact.url} <ExternalLink size={10} />
                </a>
              </div>
            )}
          </div>

          {/* Description */}
          {contact.description && (
            <div>
              <div className="text-[10px] text-dos-muted uppercase tracking-wider font-semibold mb-1">Description</div>
              <p className="text-xs text-dos-text leading-relaxed">{contact.description}</p>
            </div>
          )}

          {/* ICP Match */}
          {contact.icp_match && (
            <div>
              <div className="text-[10px] text-dos-muted uppercase tracking-wider font-semibold mb-1">ICP Match</div>
              <p className="text-xs text-dos-text leading-relaxed">{contact.icp_match}</p>
            </div>
          )}

          {/* Notes */}
          <div>
            <div className="text-[10px] text-dos-muted uppercase tracking-wider font-semibold mb-1">Notes</div>
            <textarea
              className="w-full bg-dos-surface2 border border-dos-border rounded-lg px-3 py-2 text-xs text-dos-text resize-none focus:outline-none focus:ring-1 focus:ring-dos-accent"
              rows={4}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Add notes about this company..."
            />
            {notes !== (contact.notes || '') && (
              <button
                type="button"
                onClick={saveNotes}
                disabled={savingNotes}
                className="mt-1.5 px-3 py-1 text-[10px] font-medium bg-dos-accent text-white rounded-md hover:bg-dos-accent/90 disabled:opacity-50"
              >
                {savingNotes ? 'Saving...' : 'Save Notes'}
              </button>
            )}
          </div>

          {/* Status */}
          <div>
            <div className="text-[10px] text-dos-muted uppercase tracking-wider font-semibold mb-1">Status</div>
            <div className="text-xs text-dos-text capitalize">{(contact.status || '').replace(/_/g, ' ')}</div>
          </div>

          {/* Timestamps */}
          <div className="text-[10px] text-dos-muted pt-2 border-t border-dos-border">
            Created {new Date(contact.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
            {contact.import_source && ` via ${contact.import_source}`}
          </div>
        </div>

        {editing && (
          <ContactFormModal
            contact={contact}
            projectId={contact.project_id}
            onClose={() => setEditing(false)}
            onSaved={() => { setEditing(false); onSaved(); }}
          />
        )}
      </div>
    </div>
  );
}

// ── Main Tab Component ─────────────────────────────────────────────────────
export default function SalesContactsTab({ projectId }) {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['contacts', projectId],
    queryFn: () => fetchAuthJSON(`${API}/contacts?project_id=${projectId}`),
    enabled: !!projectId,
    staleTime: 30_000,
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [showBulkImport, setShowBulkImport] = useState(false);
  const [selectedContact, setSelectedContact] = useState(null);
  const [collapsedSections, setCollapsedSections] = useState(new Set());

  const contacts = data?.contacts || [];

  const filteredContacts = useMemo(() => {
    if (!searchQuery.trim()) return contacts;
    const q = searchQuery.toLowerCase();
    return contacts.filter((c) =>
      c.company_name.toLowerCase().includes(q) ||
      (c.primary_contact_name || '').toLowerCase().includes(q) ||
      (c.primary_contact_email || '').toLowerCase().includes(q)
    );
  }, [contacts, searchQuery]);

  const grouped = useMemo(() => ({
    active_prospect: filteredContacts.filter((c) => c.status === 'active_prospect'),
    onboarded: filteredContacts.filter((c) => c.status === 'onboarded'),
    closed_lost: filteredContacts.filter((c) => c.status === 'closed_lost'),
  }), [filteredContacts]);

  function toggleSection(key) {
    setCollapsedSections((prev) => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });
  }

  function invalidate() {
    qc.invalidateQueries({ queryKey: ['contacts', projectId] });
  }

  if (isLoading) {
    return <div className="flex items-center justify-center py-16 text-dos-muted text-sm">Loading contacts...</div>;
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <h2 className="text-sm font-semibold text-dos-text">Contacts</h2>
          <span className="text-xs text-dos-muted">{contacts.length} total</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-dos-muted" />
            <input
              className="bg-dos-surface2 border border-dos-border rounded-lg pl-7 pr-3 py-1.5 text-xs text-dos-text w-48 focus:outline-none focus:ring-1 focus:ring-dos-accent"
              placeholder="Search companies..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          <button
            type="button"
            onClick={() => setShowBulkImport(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-dos-border text-xs font-medium text-dos-muted hover:text-dos-text hover:border-dos-accent/40 transition-colors"
          >
            <Upload size={12} /> Bulk Import
          </button>
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-dos-accent text-white text-xs font-medium hover:bg-dos-accent/90 transition-colors"
          >
            <Plus size={12} /> Add Company
          </button>
        </div>
      </div>

      {/* Sections */}
      {SECTIONS.map(({ key, label, color }) => {
        const items = grouped[key] || [];
        const collapsed = collapsedSections.has(key);
        return (
          <div key={key} className="bg-dos-surface border border-dos-border rounded-xl overflow-hidden">
            <button
              type="button"
              onClick={() => toggleSection(key)}
              className="w-full flex items-center gap-2.5 px-4 py-3 text-left hover:bg-dos-surface2 transition-colors"
            >
              {collapsed ? <ChevronRight size={14} className="text-dos-muted" /> : <ChevronDown size={14} className="text-dos-muted" />}
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: color }} />
              <span className="text-xs font-semibold text-dos-text">{label}</span>
              <span className="text-[10px] text-dos-muted ml-1">{items.length}</span>
            </button>
            {!collapsed && items.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 px-4 pb-4">
                {items.map((c) => {
                  const cat = CATEGORY_CONFIG[c.category] || CATEGORY_CONFIG.smb;
                  return (
                    <div
                      key={c.id}
                      onClick={() => setSelectedContact(c)}
                      className="bg-dos-surface2 border border-dos-border/60 rounded-xl p-3.5 cursor-pointer hover:border-dos-accent/40 hover:-translate-y-px transition-all"
                    >
                      <div className="flex items-start gap-2.5 mb-2">
                        {c.logo_url ? (
                          <img src={c.logo_url} alt="" className="w-8 h-8 rounded-lg object-cover shrink-0" />
                        ) : (
                          <CompanyInitials name={c.company_name} size={32} />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold text-dos-text truncate">{c.company_name}</div>
                          {c.primary_contact_name && (
                            <div className="text-[10px] text-dos-muted truncate">{c.primary_contact_name}</div>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          {c.phone && (
                            <span className="flex items-center gap-0.5 text-[9px] text-dos-muted">
                              <Phone size={8} /> {c.phone}
                            </span>
                          )}
                        </div>
                        <span style={{ background: `${cat.color}18`, color: cat.color, borderRadius: 3, padding: '1px 5px', fontSize: 9, fontWeight: 600 }}>
                          {cat.label}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            {!collapsed && items.length === 0 && (
              <div className="px-4 pb-4 text-xs text-dos-muted italic">No companies in this category.</div>
            )}
          </div>
        );
      })}

      {/* Modals */}
      {showAddModal && (
        <ContactFormModal
          projectId={projectId}
          onClose={() => setShowAddModal(false)}
          onSaved={invalidate}
        />
      )}
      {showBulkImport && (
        <BulkImportModal
          projectId={projectId}
          onClose={() => setShowBulkImport(false)}
          onImported={invalidate}
        />
      )}
      {selectedContact && (
        <ContactDetailPanel
          contact={selectedContact}
          onClose={() => setSelectedContact(null)}
          onSaved={() => { invalidate(); setSelectedContact(null); }}
          onDelete={invalidate}
        />
      )}
    </div>
  );
}
