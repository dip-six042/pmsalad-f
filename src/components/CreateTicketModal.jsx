// ============================================================================
// CreateTicketModal — shared popup for creating AND editing tasks.
// When editMode=true, fields are pre-filled from initialValues and submit
// calls PATCH /api/tasks/:taskId instead of POST /api/tasks.
// When isSalesWorkspace=true, shows sales-specific fields (company, deal value,
// product, expected close) and hides engineering fields (type, priority, points).
// ============================================================================
import React, { useState, useMemo } from 'react';
import { X, Search } from 'lucide-react';
import { fetchAuthJSON, API } from '../lib/apiClient';
import { useTerminology } from '../hooks/useTerminology';

export default function CreateTicketModal({
  // Create mode
  projectId,
  defaultColumn,
  // Edit mode
  editMode = false,
  taskId = null,
  initialValues = null,
  // Shared
  members = [],
  workspaceMembers = [],
  currentUserId,
  onClose,
  onCreated,   // called after create: (newTaskId) => void
  onSaved,     // called after edit: () => void
  // Sales-specific
  isSalesWorkspace = false,
  contacts = [],
  salesProducts = [],
  salesCurrency = 'USD',
}) {
  const { TC } = useTerminology();
  const assigneeChoices = workspaceMembers.length > 0 ? workspaceMembers : members;

  // Shared fields
  const [title, setTitle]           = useState(initialValues?.title || '');
  const [ownerId, setOwnerId]       = useState(initialValues?.owner_id || '');
  const [labels, setLabels]         = useState(
    Array.isArray(initialValues?.labels) ? initialValues.labels.join(', ') : (initialValues?.labels || '')
  );
  const [saving, setSaving]       = useState(false);
  const [submitError, setSubmitError] = useState('');

  // Engineering fields
  const [ticketType, setTicketType] = useState(initialValues?.ticket_type || 'task');
  const [priority, setPriority]     = useState(initialValues?.priority || 'medium');
  const [dueDate, setDueDate]       = useState(initialValues?.due_date?.slice(0, 10) || '');
  const [storyPoints, setStoryPoints] = useState(
    initialValues?.story_points != null ? String(initialValues.story_points) : ''
  );

  // Sales fields
  const [companyId, setCompanyId]         = useState(initialValues?.company_id || '');
  const [companyQuery, setCompanyQuery]   = useState('');
  const [showCompanyDropdown, setShowCompanyDropdown] = useState(false);
  const [productSold, setProductSold]     = useState(initialValues?.product_sold || '');
  const [dealValue, setDealValue]         = useState(initialValues?.deal_value != null ? String(initialValues.deal_value) : '');
  const [expectedClose, setExpectedClose] = useState(initialValues?.expected_close_date?.slice(0, 10) || '');

  const activeContacts = useMemo(
    () => contacts.filter((c) => c.status === 'active_prospect'),
    [contacts],
  );
  const filteredContacts = useMemo(() => {
    if (!companyQuery.trim()) return activeContacts;
    const q = companyQuery.toLowerCase();
    return activeContacts.filter((c) => c.company_name.toLowerCase().includes(q));
  }, [activeContacts, companyQuery]);
  const selectedCompany = contacts.find((c) => c.id === companyId);

  const salesLabel = isSalesWorkspace ? 'Opportunity' : TC;

  async function submit(e) {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    setSubmitError('');
    try {
      let body;
      if (isSalesWorkspace) {
        body = {
          title: title.trim(),
          ticket_type: 'opportunity',
          priority: 'medium',
          owner_id: ownerId || null,
          due_date: expectedClose || null,
          labels: labels ? labels.split(',').map((l) => l.trim()).filter(Boolean) : [],
          user_id: currentUserId || undefined,
          // Sales fields
          company_id: companyId || null,
          product_sold: productSold || null,
          deal_value: dealValue ? Number(dealValue) : null,
          deal_currency: salesCurrency,
          expected_close_date: expectedClose || null,
        };
      } else {
        body = {
          title: title.trim(),
          ticket_type: ticketType,
          priority,
          owner_id: ownerId || null,
          due_date: dueDate || null,
          labels: labels ? labels.split(',').map((l) => l.trim()).filter(Boolean) : [],
          story_points: storyPoints ? parseInt(storyPoints, 10) : null,
          user_id: currentUserId || undefined,
        };
      }

      if (editMode && taskId) {
        await fetchAuthJSON(`${API}/tasks/${taskId}`, {
          method: 'PATCH',
          body: JSON.stringify(body),
        });
        onSaved?.();
      } else {
        const res = await fetchAuthJSON(`${API}/tasks`, {
          method: 'POST',
          body: JSON.stringify({
            ...body,
            type: 'internal',
            project_id: projectId,
            workflow_status: defaultColumn || (isSalesWorkspace ? 'backlog' : 'todo'),
          }),
        });
        onCreated?.(res?.task?.id || null);
      }
    } catch (err) {
      setSubmitError(err?.message || (editMode ? 'Could not save.' : 'Could not create.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-md bg-dos-surface border border-dos-border rounded-2xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-dos-border">
          <h3 className="text-sm font-semibold text-dos-text">
            {editMode ? `Edit ${salesLabel}` : `New ${salesLabel}`}
          </h3>
          <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-dos-surface2 text-dos-muted">
            <X size={14} />
          </button>
        </div>
        <form onSubmit={submit} className="p-5 space-y-4">
          {/* Title */}
          <input
            autoFocus
            required
            className="w-full bg-dos-surface2 border border-dos-border rounded-lg px-3 py-2.5 text-sm text-dos-text placeholder-dos-muted focus:outline-none focus:ring-1 focus:ring-dos-accent focus:border-dos-accent"
            placeholder={isSalesWorkspace ? 'Opportunity title…' : `${TC} title…`}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />

          {isSalesWorkspace ? (
            <>
              {/* Company — searchable dropdown */}
              <div>
                <label className="block text-[10px] text-dos-muted uppercase tracking-wider mb-1">Company</label>
                <div className="relative">
                  <div
                    className="w-full bg-dos-surface2 border border-dos-border rounded-lg px-2.5 py-2 text-xs text-dos-text cursor-pointer flex items-center gap-2"
                    onClick={() => setShowCompanyDropdown((v) => !v)}
                  >
                    <Search size={12} className="text-dos-muted shrink-0" />
                    {selectedCompany ? (
                      <span className="truncate">{selectedCompany.company_name}</span>
                    ) : (
                      <span className="text-dos-muted">Search company…</span>
                    )}
                  </div>
                  {showCompanyDropdown && (
                    <div className="absolute z-10 top-full mt-1 left-0 right-0 bg-dos-surface border border-dos-border rounded-lg shadow-xl max-h-48 overflow-hidden flex flex-col">
                      <div className="p-2 border-b border-dos-border">
                        <input
                          autoFocus
                          className="w-full bg-dos-surface2 border border-dos-border rounded-md px-2 py-1.5 text-xs text-dos-text placeholder-dos-muted focus:outline-none"
                          placeholder="Type company name…"
                          value={companyQuery}
                          onChange={(e) => setCompanyQuery(e.target.value)}
                        />
                      </div>
                      <ul className="overflow-y-auto max-h-36 py-1">
                        {companyId && (
                          <li>
                            <button type="button" onClick={() => { setCompanyId(''); setShowCompanyDropdown(false); }} className="w-full text-left px-3 py-1.5 text-xs text-dos-muted hover:bg-dos-surface2">
                              Clear selection
                            </button>
                          </li>
                        )}
                        {filteredContacts.length === 0 ? (
                          <li className="px-3 py-3 text-center text-xs text-dos-muted">No companies found</li>
                        ) : filteredContacts.map((c) => (
                          <li key={c.id}>
                            <button
                              type="button"
                              onClick={() => { setCompanyId(c.id); setShowCompanyDropdown(false); setCompanyQuery(''); }}
                              className={`w-full text-left px-3 py-2 text-xs hover:bg-dos-accent/10 transition-colors ${c.id === companyId ? 'bg-dos-accent/5 text-dos-accent' : 'text-dos-text'}`}
                            >
                              <div className="font-medium truncate">{c.company_name}</div>
                              {c.primary_contact_name && <div className="text-[10px] text-dos-muted truncate">{c.primary_contact_name}</div>}
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {/* Product being sold */}
                <div>
                  <label className="block text-[10px] text-dos-muted uppercase tracking-wider mb-1">Product</label>
                  {salesProducts.length > 0 ? (
                    <select
                      className="w-full bg-dos-surface2 border border-dos-border rounded-lg px-2.5 py-2 text-xs text-dos-text focus:outline-none focus:ring-1 focus:ring-dos-accent"
                      value={productSold}
                      onChange={(e) => setProductSold(e.target.value)}
                    >
                      <option value="">Select product…</option>
                      {salesProducts.map((p) => <option key={p} value={p}>{p}</option>)}
                    </select>
                  ) : (
                    <input
                      className="w-full bg-dos-surface2 border border-dos-border rounded-lg px-2.5 py-2 text-xs text-dos-text placeholder-dos-muted focus:outline-none focus:ring-1 focus:ring-dos-accent"
                      placeholder="e.g. API, SaaS Pro"
                      value={productSold}
                      onChange={(e) => setProductSold(e.target.value)}
                    />
                  )}
                </div>
                {/* Deal Value (MRR) */}
                <div>
                  <label className="block text-[10px] text-dos-muted uppercase tracking-wider mb-1">Deal Value ({salesCurrency})</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className="w-full bg-dos-surface2 border border-dos-border rounded-lg px-2.5 py-2 text-xs text-dos-text placeholder-dos-muted focus:outline-none focus:ring-1 focus:ring-dos-accent"
                    placeholder="Monthly recurring…"
                    value={dealValue}
                    onChange={(e) => setDealValue(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {/* Expected Close Date */}
                <div>
                  <label className="block text-[10px] text-dos-muted uppercase tracking-wider mb-1">Expected Close</label>
                  <input
                    type="date"
                    className="w-full bg-dos-surface2 border border-dos-border rounded-lg px-2.5 py-2 text-xs text-dos-text focus:outline-none focus:ring-1 focus:ring-dos-accent"
                    value={expectedClose}
                    onChange={(e) => setExpectedClose(e.target.value)}
                  />
                </div>
                {/* Assignee */}
                <div>
                  <label className="block text-[10px] text-dos-muted uppercase tracking-wider mb-1">Assignee</label>
                  {assigneeChoices.length > 0 ? (
                    <select
                      className="w-full bg-dos-surface2 border border-dos-border rounded-lg px-2.5 py-2 text-xs text-dos-text focus:outline-none focus:ring-1 focus:ring-dos-accent"
                      value={ownerId}
                      onChange={(e) => setOwnerId(e.target.value)}
                    >
                      <option value="">Unassigned</option>
                      {assigneeChoices.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                    </select>
                  ) : (
                    <div className="w-full bg-dos-surface2 border border-dos-border rounded-lg px-2.5 py-2 text-xs text-dos-muted">
                      No workspace members
                    </div>
                  )}
                </div>
              </div>

              {/* Labels */}
              <div>
                <label className="block text-[10px] text-dos-muted uppercase tracking-wider mb-1">Labels (comma-sep)</label>
                <input
                  className="w-full bg-dos-surface2 border border-dos-border rounded-lg px-2.5 py-2 text-xs text-dos-text placeholder-dos-muted focus:outline-none focus:ring-1 focus:ring-dos-accent"
                  placeholder="enterprise, upsell"
                  value={labels}
                  onChange={(e) => setLabels(e.target.value)}
                />
              </div>
            </>
          ) : (
            <>
              {/* Engineering mode — original fields */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] text-dos-muted uppercase tracking-wider mb-1">Type</label>
                  <select
                    className="w-full bg-dos-surface2 border border-dos-border rounded-lg px-2.5 py-2 text-xs text-dos-text focus:outline-none focus:ring-1 focus:ring-dos-accent"
                    value={ticketType}
                    onChange={(e) => setTicketType(e.target.value)}
                  >
                    <option value="task">Task</option>
                    <option value="bug">Bug</option>
                    <option value="feature">Feature</option>
                    <option value="story">Story</option>
                    <option value="epic">Epic</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] text-dos-muted uppercase tracking-wider mb-1">Priority</label>
                  <select
                    className="w-full bg-dos-surface2 border border-dos-border rounded-lg px-2.5 py-2 text-xs text-dos-text focus:outline-none focus:ring-1 focus:ring-dos-accent"
                    value={priority}
                    onChange={(e) => setPriority(e.target.value)}
                  >
                    <option value="urgent">Urgent</option>
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] text-dos-muted uppercase tracking-wider mb-1">Assignee</label>
                  {assigneeChoices.length > 0 ? (
                    <select
                      className="w-full bg-dos-surface2 border border-dos-border rounded-lg px-2.5 py-2 text-xs text-dos-text focus:outline-none focus:ring-1 focus:ring-dos-accent"
                      value={ownerId}
                      onChange={(e) => setOwnerId(e.target.value)}
                    >
                      <option value="">Unassigned</option>
                      {assigneeChoices.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                    </select>
                  ) : (
                    <div className="w-full bg-dos-surface2 border border-dos-border rounded-lg px-2.5 py-2 text-xs text-dos-muted">
                      No workspace members — task will be unassigned
                    </div>
                  )}
                </div>
                <div>
                  <label className="block text-[10px] text-dos-muted uppercase tracking-wider mb-1">Due Date</label>
                  <input
                    type="date"
                    className="w-full bg-dos-surface2 border border-dos-border rounded-lg px-2.5 py-2 text-xs text-dos-text focus:outline-none focus:ring-1 focus:ring-dos-accent"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] text-dos-muted uppercase tracking-wider mb-1">Labels (comma-sep)</label>
                  <input
                    className="w-full bg-dos-surface2 border border-dos-border rounded-lg px-2.5 py-2 text-xs text-dos-text placeholder-dos-muted focus:outline-none focus:ring-1 focus:ring-dos-accent"
                    placeholder="backend, payments"
                    value={labels}
                    onChange={(e) => setLabels(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-dos-muted uppercase tracking-wider mb-1">Story Points</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    className="w-full bg-dos-surface2 border border-dos-border rounded-lg px-2.5 py-2 text-xs text-dos-text placeholder-dos-muted focus:outline-none focus:ring-1 focus:ring-dos-accent"
                    placeholder="1, 2, 3, 5, 8…"
                    value={storyPoints}
                    onChange={(e) => setStoryPoints(e.target.value)}
                  />
                </div>
              </div>
            </>
          )}

          {submitError && (
            <div className="text-[11px] text-dos-danger bg-dos-danger/10 border border-dos-danger/25 rounded-lg px-2.5 py-1.5">
              {submitError}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button type="button" onClick={onClose} className="px-4 py-2 text-xs text-dos-muted hover:text-dos-text transition-colors">
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || !title.trim()}
              className="px-4 py-2 bg-dos-accent text-white rounded-lg text-xs font-medium hover:bg-dos-accent/90 transition-colors disabled:opacity-50"
            >
              {saving ? (editMode ? 'Saving…' : 'Creating…') : (editMode ? `Save ${salesLabel}` : `Create ${salesLabel}`)}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
