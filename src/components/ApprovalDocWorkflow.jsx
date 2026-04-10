import React, { useState, useRef, useEffect, useCallback } from 'react';
import { API } from '../data/useWorkspaceData';
import { fetchAuthJSON } from '../lib/apiClient';
import LogoActionOverlay from './LogoActionOverlay';
import MentionTextarea from './MentionTextarea';
import { extractMentionUserIds, parseCommentTextToParts } from '../lib/mentions';
import {
  Upload, MessageSquare, CheckCircle, XCircle, AlertTriangle,
  Clock, FileText, ChevronDown, ChevronUp, Shield, Send, Plus, History, Eye, Download, X,
} from 'lucide-react';

function canPreviewInBrowser(file_name, file_type) {
  const ft = (file_type || '').toLowerCase();
  const name = file_name || '';
  return (
    ft.startsWith('image/') ||
    ft === 'application/pdf' ||
    /\.(png|jpe?g|gif|webp|svg|pdf)$/i.test(name)
  );
}

function blobFromBase64(content_base64, file_type) {
  const bin = atob(content_base64);
  const len = bin.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: file_type || 'application/octet-stream' });
}

function downloadBase64File({ file_name, file_type, content_base64 }) {
  if (!content_base64) {
    alert('No file content available.');
    return;
  }
  const href = URL.createObjectURL(blobFromBase64(content_base64, file_type));
  const a = document.createElement('a');
  a.href = href;
  a.download = file_name || 'document';
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(href);
}

const STAGE_LABELS = {
  requested: 'Requested',
  docs_required: 'Docs Required',
  awaiting_submitter_update: 'Awaiting Update',
  submitted_for_review: 'Under Review',
  changes_requested: 'Changes Requested',
  ready_for_signoff: 'Ready for Sign-off',
  approved: 'Approved',
  rejected: 'Rejected',
};

function VersionBadge({ status }) {
  const colors = {
    template: 'text-dos-muted bg-dos-muted/10 border-dos-border',
    draft: 'text-dos-blue bg-dos-blue/10 border-dos-blue/20',
    under_review: 'text-dos-warning bg-dos-warning/10 border-dos-warning/20',
    changes_requested: 'text-dos-danger bg-dos-danger/10 border-dos-danger/20',
    approved: 'text-dos-success bg-dos-success/10 border-dos-success/20',
  };
  return (
    <span className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded border ${colors[status] || colors.draft}`}>
      {status?.replace('_', ' ')}
    </span>
  );
}

function CommentThread({ comments, members }) {
  const TYPE_ICON = {
    instruction: '📋',
    submitter_note: '📝',
    changes_requested: '🔄',
    general: '💬',
  };
  return (
    <div className="space-y-2.5">
      {comments.map((c) => {
        const author = members.find((m) => m.id === c.author_id);
        const ini = author ? author.name.split(' ').map((p) => p[0]).join('').slice(0,2).toUpperCase() : '??';
        return (
          <div key={c.id} className="flex items-start gap-2.5">
            <div className="w-6 h-6 rounded-full bg-dos-surface2 border border-dos-border flex items-center justify-center text-[9px] font-bold text-dos-muted shrink-0 mt-0.5">
              {ini}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-0.5">
                <span className="text-[10px] font-medium text-dos-text">{author?.name || 'Unknown'}</span>
                <span className="text-[9px] text-dos-muted">{TYPE_ICON[c.type] || '💬'} {c.type?.replace('_', ' ')}</span>
                <span className="text-[9px] text-dos-muted ml-auto">
                  {new Date(c.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                </span>
              </div>
              <p className={`text-xs leading-relaxed rounded-lg px-2.5 py-1.5 whitespace-pre-wrap ${
                c.type === 'changes_requested' ? 'bg-dos-danger/8 text-dos-danger border border-dos-danger/20' :
                c.type === 'instruction' ? 'bg-dos-accent/8 text-dos-text border border-dos-accent/15' :
                'bg-dos-surface2 text-dos-text'
              }`}>
                {parseCommentTextToParts(c.text).map((p, j) =>
                  p.type === 'mention' ? (
                    <span key={j} className="text-blue-600 dark:text-blue-400 font-medium">@{p.label}</span>
                  ) : (
                    <span key={j}>{p.text}</span>
                  ))}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function AuditLog({ events, members }) {
  const EVENT_ICON = {
    workflow_initialized: '◇',
    stage_transition: '→',
    document_uploaded: '📤',
    document_returned: '↩',
    document_accessed: '👁',
    document_access_denied: '🚫',
    document_signed: '✍',
    comment_added: '💬',
    changes_requested: '🔄',
    document_approved: '✓',
    final_approved: '✅',
    final_rejected: '❌',
    mfa_failed: '⚠',
  };
  return (
    <div className="space-y-1.5 max-h-48 overflow-y-auto">
      {events.map((e) => (
        <div key={e.id} className="flex items-start gap-2 text-[10px]">
          <span className="shrink-0 w-4 text-center">{EVENT_ICON[e.event_type] || '·'}</span>
          <div className="flex-1 min-w-0">
            <span className="text-dos-text">{e.actor_name}</span>
            <span className="text-dos-muted"> · {e.event_type.replace(/_/g, ' ')}</span>
            {e.details && <span className="text-dos-muted/70"> — {e.details.slice(0, 60)}</span>}
          </div>
          <span className="text-dos-muted shrink-0">
            {new Date(e.timestamp).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
          </span>
        </div>
      ))}
      {events.length === 0 && <div className="text-dos-muted text-[10px]">No audit events yet.</div>}
    </div>
  );
}

export default function ApprovalDocWorkflow({
  nodeId,
  workflow,
  documents,
  auditEvents,
  members,
  currentUserId,
  onUpdate,
  /** When API omits approver_id, gate node's owner_id is the designated approver */
  gateOwnerId,
  /** CEO / Owner-style org visibility — may act on any approval workflow */
  canOverrideApprove,
}) {
  const [commentText, setCommentText] = useState('');
  const [commentType, setCommentType] = useState('general');
  const [showAudit, setShowAudit] = useState(false);
  const [showRejectDialog, setShowRejectDialog] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [requireDocLabel, setRequireDocLabel] = useState('');
  const [requireDocInstructions, setRequireDocInstructions] = useState('');
  const [requireDocFrom, setRequireDocFrom] = useState('');
  const [showRequireDocForm, setShowRequireDocForm] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [actionLoading, setActionLoading] = useState('');
  const [brandedBusy, setBrandedBusy] = useState(null);
  const [fileActionKey, setFileActionKey] = useState('');
  const [filePreview, setFilePreview] = useState(null);
  const previewUrlRef = useRef(null);
  const fileRef = useRef(null);

  const closeFilePreview = useCallback(() => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setFilePreview(null);
  }, []);

  useEffect(() => () => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!filePreview) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') closeFilePreview();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [filePreview, closeFilePreview]);

  function openFilePreviewFromMeta({ file_name, file_type, content_base64 }) {
    if (!content_base64) {
      alert('No file content available.');
      return;
    }
    if (!canPreviewInBrowser(file_name, file_type)) {
      alert('This file type can’t be previewed in the browser. Use Download instead.');
      return;
    }
    closeFilePreview();
    const url = URL.createObjectURL(blobFromBase64(content_base64, file_type));
    previewUrlRef.current = url;
    const ft = (file_type || '').toLowerCase();
    const name = file_name || '';
    const kind =
      ft === 'application/pdf' || /\.pdf$/i.test(name) ? 'pdf' : 'image';
    setFilePreview({ url, title: name || 'Document', kind });
  }

  const stage = workflow?.stage || 'requested';
  const currentMember = members.find((m) => m.id === currentUserId);
  const effectiveApproverId = workflow?.approver_id || gateOwnerId || null;
  const isApprover =
    !!canOverrideApprove ||
    ['Owner', 'Admin'].includes(currentMember?.rbac_tier) ||
    (!!effectiveApproverId && effectiveApproverId === currentUserId);
  const canSeeAuditLog = currentMember?.role_type === 'ceo';
  const isTerminal = ['approved','rejected','expired'].includes(stage);
  const hasDocRequiredFromMe =
    (workflow?.required_documents || []).some((rd) => !rd.required_from || rd.required_from === currentUserId);
  const canSubmitBack =
    !isTerminal &&
    ['docs_required', 'awaiting_submitter_update', 'changes_requested', 'submitted_for_review'].includes(stage) &&
    (!isApprover || hasDocRequiredFromMe || workflow?.initiated_by === currentUserId);

  async function postAction(path, body) {
    try {
      return await fetchAuthJSON(`${API}/approvals/${nodeId}${path}`, {
        method: 'POST',
        body: JSON.stringify({ actor_id: currentUserId, ...body }),
      });
    } catch (e) {
      throw new Error(e instanceof Error ? e.message : 'Action failed');
    }
  }

  async function handleRequireDoc() {
    if (!requireDocLabel.trim()) return;
    setActionLoading('require-doc');
    setBrandedBusy('Updating workflow…');
    try {
      await postAction('/require-document', { label: requireDocLabel, instructions: requireDocInstructions, required_from: requireDocFrom || null });
      setShowRequireDocForm(false);
      setRequireDocLabel('');
      setRequireDocInstructions('');
      onUpdate();
    } catch (err) { alert(err.message); }
    finally { setBrandedBusy(null); setActionLoading(''); }
  }

  async function handleUploadDoc(files) {
    if (!files.length) return;
    setUploading(true);
    setBrandedBusy('Uploading documents…');
    setUploadError('');
    try {
      for (const file of Array.from(files)) {
        if (file.size > 4_500_000) { setUploadError(`${file.name} too large`); continue; }
        const content_base64 = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result.split(',')[1]);
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
        await postAction('/documents', { title: file.name, file_name: file.name, file_type: file.type, file_size_bytes: file.size, content_base64 });
      }
      onUpdate();
    } catch (err) { setUploadError(err.message); }
    finally { setBrandedBusy(null); setUploading(false); }
  }

  async function handleAddVersion(docId, files) {
    if (!files.length) return;
    setBrandedBusy('Uploading new version…');
    try {
      const file = files[0];
      const content_base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result.split(',')[1]);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      await fetchAuthJSON(`${API}/approvals/${nodeId}/documents/${docId}/versions`, {
        method: 'POST',
        body: JSON.stringify({ actor_id: currentUserId, file_name: file.name, file_type: file.type, file_size_bytes: file.size, content_base64 }),
      });
      onUpdate();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setBrandedBusy(null);
    }
  }

  async function handleComment() {
    if (!commentText.trim()) return;
    setActionLoading('comment');
    setBrandedBusy('Posting comment…');
    try {
      const mentions = extractMentionUserIds(commentText);
      await postAction('/comments', { text: commentText, type: commentType, mentions });
      setCommentText('');
      onUpdate();
    } catch (err) { alert(err.message); }
    finally { setBrandedBusy(null); setActionLoading(''); }
  }

  async function handleApproveDoc(docId) {
    setActionLoading('approve-doc');
    setBrandedBusy('Approving document…');
    try {
      await postAction('/approve-document', { doc_id: docId });
      onUpdate();
    } catch (err) { alert(err.message); }
    finally { setBrandedBusy(null); setActionLoading(''); }
  }

  async function runDocumentFileAction(docId, versionNumber, mode) {
    if (!currentUserId) {
      alert('Sign in to load documents.');
      return;
    }
    const key = `${docId}-v${versionNumber}`;
    setFileActionKey(key);
    try {
      const qs = new URLSearchParams({
        requesting_user: currentUserId,
        version: String(versionNumber),
      });
      const payload = await fetchAuthJSON(
        `${API}/approvals/${encodeURIComponent(nodeId)}/documents/${encodeURIComponent(docId)}/download?${qs}`,
      );
      const meta = {
        file_name: payload.file_name,
        file_type: payload.file_type,
        content_base64: payload.content_base64,
      };
      if (mode === 'view') openFilePreviewFromMeta(meta);
      else downloadBase64File(meta);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Could not load document');
    } finally {
      setFileActionKey('');
    }
  }

  async function handleGrant() {
    const name = currentMember?.name?.trim();
    if (!name) {
      alert('Your profile name is required to grant approval.');
      return;
    }
    setActionLoading('grant');
    setBrandedBusy('Granting final approval…');
    try {
      await postAction('/grant', { confirm_name: name });
      onUpdate();
    } catch (err) { alert(err.message); }
    finally { setBrandedBusy(null); setActionLoading(''); }
  }

  async function handleQuickApprove() {
    const name = currentMember?.name?.trim();
    if (!name) {
      alert('Your profile name is required to confirm approval.');
      return;
    }
    setActionLoading('quick-approve');
    setBrandedBusy('Approving…');
    try {
      await postAction('/quick-approve', { confirm_name: name });
      onUpdate();
    } catch (err) { alert(err.message); }
    finally { setBrandedBusy(null); setActionLoading(''); }
  }

  async function handleReject() {
    setActionLoading('reject');
    setBrandedBusy('Submitting rejection…');
    try {
      await postAction('/reject', { reason: rejectReason });
      setShowRejectDialog(false);
      setRejectReason('');
      onUpdate();
    } catch (err) { alert(err.message); }
    finally { setBrandedBusy(null); setActionLoading(''); }
  }

  const showQuickApprove =
    isApprover &&
    !isTerminal &&
    stage === 'requested' &&
    documents.length === 0 &&
    !(workflow?.required_documents?.length);

  return (
    <div className="space-y-5">
      <LogoActionOverlay open={!!brandedBusy} message={brandedBusy || ''} />
      {showQuickApprove && (
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between pb-4 border-b border-dos-border">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleQuickApprove}
              disabled={actionLoading === 'quick-approve'}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-dos-success/15 border border-dos-success/35 text-dos-success text-xs font-bold hover:bg-dos-success/25 transition-all disabled:opacity-50"
            >
              <CheckCircle size={13} />
              {actionLoading === 'quick-approve' ? 'Saving…' : 'Approve'}
            </button>
            <span className="text-[10px] text-dos-muted max-w-xs">
              Confirms this gate with your profile name (same as final sign-off). Or require a document first.
            </span>
          </div>
        </div>
      )}

      {/* Required documents section */}
      {workflow?.required_documents?.length > 0 && (
        <div>
          <div className="text-[10px] text-dos-muted uppercase tracking-wider mb-3 flex items-center gap-1.5">
            <FileText size={10} /> Required Documents
          </div>
          <div className="space-y-2">
            {workflow.required_documents.map((req) => {
              const submitter = members.find((m) => m.id === req.required_from);
              return (
                <div key={req.doc_id} className="p-3 rounded-lg bg-dos-surface2/60 border border-dos-border">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-dos-text">{req.label}</div>
                      {req.instructions && <div className="text-[10px] text-dos-muted mt-1 leading-relaxed">{req.instructions}</div>}
                      {submitter && <div className="text-[10px] text-dos-muted mt-1">Required from: <span className="text-dos-text">{submitter.name}</span></div>}
                      {req.deadline && <div className="text-[10px] text-dos-muted">Deadline: {req.deadline}</div>}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Document versions */}
      {documents.length > 0 && (
        <div>
          <div className="text-[10px] text-dos-muted uppercase tracking-wider mb-3 flex items-center gap-1.5">
            <History size={10} /> Document Versions
          </div>
          <div className="space-y-3">
            {documents.map((doc) => (
              <div key={doc.id} className="border border-dos-border rounded-xl overflow-hidden">
                <div className="flex items-start justify-between gap-2 px-4 py-3 bg-dos-surface2/30">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-dos-text">{doc.title}</div>
                    <div className="text-[10px] text-dos-muted mt-0.5">
                      v{doc.current_version} · {doc.versions.length} version{doc.versions.length !== 1 ? 's' : ''}
                      {doc.signed_at && <span className="text-dos-success ml-2">✍ Signed</span>}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0">
                    {isApprover && stage === 'submitted_for_review' && (
                      <button
                        type="button"
                        onClick={() => handleApproveDoc(doc.id)}
                        disabled={actionLoading === 'approve-doc'}
                        className="text-xs px-2.5 py-1.5 rounded-lg bg-dos-success/15 border border-dos-success/30 text-dos-success hover:bg-dos-success/25 transition-all"
                      >
                        <CheckCircle size={11} className="inline mr-1" />
                        Approve Doc
                      </button>
                    )}
                  </div>
                </div>

                {/* Version history */}
                <div className="divide-y divide-dos-border">
                  {doc.versions.map((v) => (
                    <div key={v.version_number} className="flex items-center justify-between gap-2 px-4 py-2.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-[10px] font-mono text-dos-muted">v{v.version_number}</span>
                        <span className="text-xs text-dos-text truncate">{v.file_name}</span>
                        <VersionBadge status={v.status} />
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {canPreviewInBrowser(v.file_name, v.file_type) && (
                          <button
                            type="button"
                            onClick={() => runDocumentFileAction(doc.id, v.version_number, 'view')}
                            disabled={!!fileActionKey}
                            className="text-[10px] px-2 py-1 rounded-md border border-dos-accent/30 text-dos-accent hover:bg-dos-accent/10 transition-colors inline-flex items-center gap-0.5 disabled:opacity-50"
                            title="Preview in popup"
                          >
                            {fileActionKey === `${doc.id}-v${v.version_number}` ? (
                              <Clock size={10} className="animate-pulse" />
                            ) : (
                              <Eye size={10} />
                            )}
                            View
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => runDocumentFileAction(doc.id, v.version_number, 'download')}
                          disabled={!!fileActionKey}
                          className="text-[10px] px-2 py-1 rounded-md border border-dos-border text-dos-text hover:bg-dos-surface2 transition-colors inline-flex items-center gap-0.5 disabled:opacity-50"
                          title="Download this version"
                        >
                          {fileActionKey === `${doc.id}-v${v.version_number}` ? (
                            <Clock size={10} className="animate-pulse" />
                          ) : (
                            <Download size={10} />
                          )}
                          Download
                        </button>
                        <div className="flex flex-col items-end text-[10px] text-dos-muted">
                          <span>{members.find((m)=>m.id===v.uploaded_by)?.name?.split(' ')[0]}</span>
                          <span>{new Date(v.uploaded_at).toLocaleDateString('en-GB', { day:'numeric', month:'short' })}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Upload new version button */}
                {canSubmitBack && (
                  <div className="px-4 py-2.5 border-t border-dos-border">
                    <label className="flex items-center gap-1.5 text-xs text-dos-accent hover:underline cursor-pointer">
                      <Upload size={11} /> Upload filled / updated version
                      <input type="file" className="hidden" onChange={(e) => handleAddVersion(doc.id, e.target.files)} />
                    </label>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Upload new document (submitter) */}
      {canSubmitBack && (
        <div>
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); handleUploadDoc(e.dataTransfer.files); }}
            onClick={() => fileRef.current?.click()}
            className="border-2 border-dashed border-dos-border rounded-xl p-4 text-center cursor-pointer hover:border-dos-accent/50 hover:bg-dos-surface2/30 transition-all"
          >
            <Upload size={16} className="mx-auto mb-1.5 text-dos-muted" />
            <div className="text-xs text-dos-muted">{uploading ? 'Uploading…' : 'Upload filled document — drag or click'}</div>
            <div className="mt-1 text-[10px] text-dos-muted">Uploading here sends it back to the approver for review.</div>
          </div>
          <input ref={fileRef} type="file" className="hidden" onChange={(e) => handleUploadDoc(e.target.files)} />
          {uploadError && <div className="text-xs text-dos-danger mt-1.5">{uploadError}</div>}
        </div>
      )}

      {/* Require document form (approver) */}
      {isApprover && !isTerminal && stage === 'requested' && (
        <div>
          {!showRequireDocForm ? (
            <button onClick={() => setShowRequireDocForm(true)} className="flex items-center gap-1.5 text-xs text-dos-accent hover:underline">
              <Plus size={11} /> Require document from submitter
            </button>
          ) : (
            <div className="border border-dos-border rounded-xl p-4 bg-dos-surface2/30 space-y-3">
              <div className="text-xs font-semibold text-dos-text">Require Document</div>
              <input value={requireDocLabel} onChange={(e) => setRequireDocLabel(e.target.value)} className="input-field text-xs" placeholder="Document label (e.g. DPIA Form v2.1)" />
              <textarea value={requireDocInstructions} onChange={(e) => setRequireDocInstructions(e.target.value)} rows={2} className="input-field text-xs resize-none" placeholder="Instructions for the submitter…" />
              <select value={requireDocFrom} onChange={(e) => setRequireDocFrom(e.target.value)} className="input-field text-xs">
                <option value="">Required from (anyone)</option>
                {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
              <div className="flex gap-2">
                <button onClick={handleRequireDoc} disabled={!requireDocLabel.trim() || actionLoading === 'require-doc'} className="btn-primary text-xs px-3 py-1.5">
                  {actionLoading === 'require-doc' ? 'Saving…' : 'Add Requirement'}
                </button>
                <button onClick={() => setShowRequireDocForm(false)} className="text-xs text-dos-muted hover:text-dos-text">Cancel</button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Comments */}
      <div>
        <div className="text-[10px] text-dos-muted uppercase tracking-wider mb-3 flex items-center gap-1.5">
          <MessageSquare size={10} /> Comments ({(workflow?.comments || []).length})
        </div>
        {(workflow?.comments || []).length > 0 && (
          <div className="mb-4">
            <CommentThread comments={workflow.comments} members={members} />
          </div>
        )}

        {!isTerminal && (
          <div className="flex flex-col gap-1.5 sm:flex-row sm:items-stretch">
            <select
              value={commentType}
              onChange={(e) => setCommentType(e.target.value)}
              className="input-field w-full shrink-0 py-1.5 text-[11px] sm:w-36"
              aria-label="Comment type"
            >
              <option value="general">Comment</option>
              <option value="submitter_note">Submitter Note</option>
              <option value="instruction">Instruction</option>
              <option value="changes_requested">Request Changes</option>
            </select>
            <div className="flex min-w-0 flex-1 gap-1.5">
              <MentionTextarea
                value={commentText}
                onChange={setCommentText}
                candidates={members}
                rows={3}
                className="!rounded-lg !text-[11px] !leading-snug !py-2"
                placeholder="Comment… Enter send · Shift+Enter line"
                aria-label="Approval comment"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleComment();
                  }
                }}
              />
              <button
                type="button"
                onClick={handleComment}
                disabled={!commentText.trim() || actionLoading === 'comment'}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center self-end rounded-md bg-dos-accent text-white transition-all hover:bg-dos-accent/90 disabled:opacity-40 sm:h-auto sm:w-9 sm:self-stretch"
                title="Send comment"
              >
                {actionLoading === 'comment' ? (
                  <span className="text-[9px] font-medium">…</span>
                ) : (
                  <Send size={12} aria-hidden />
                )}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Action buttons */}
      {!isTerminal && (
        <div className="flex items-center gap-2 pt-2 border-t border-dos-border flex-wrap">
          {/* Grant Final Approval */}
          {isApprover && stage === 'ready_for_signoff' && (
            <button
              type="button"
              onClick={handleGrant}
              disabled={actionLoading === 'grant'}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-dos-success/15 border border-dos-success/30 text-dos-success text-xs font-bold hover:bg-dos-success/25 transition-all disabled:opacity-50"
            >
              <Shield size={12} />
              {actionLoading === 'grant' ? 'Granting…' : 'Grant Final Approval'}
            </button>
          )}

          {/* Reject */}
          {isApprover && !showRejectDialog && (
            <button onClick={() => setShowRejectDialog(true)} className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-dos-danger/10 border border-dos-danger/20 text-dos-danger text-xs hover:bg-dos-danger/20 transition-all">
              <XCircle size={12} /> Reject
            </button>
          )}

          {/* Reject dialog */}
          {showRejectDialog && (
            <div className="w-full bg-dos-surface2/80 border border-dos-danger/20 rounded-xl p-4 space-y-3">
              <div className="text-xs font-bold text-dos-danger">Reject Approval</div>
              <textarea value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} rows={2} className="input-field text-xs resize-none" placeholder="Reason for rejection (optional)…" />
              <div className="flex gap-2">
                <button onClick={handleReject} disabled={actionLoading === 'reject'} className="px-4 py-1.5 rounded-lg bg-dos-danger text-white text-xs font-bold hover:bg-dos-danger/80">
                  {actionLoading === 'reject' ? 'Processing…' : 'Confirm Rejection'}
                </button>
                <button onClick={() => setShowRejectDialog(false)} className="text-xs text-dos-muted hover:text-dos-text">Cancel</button>
              </div>
            </div>
          )}
        </div>
      )}

      {canSeeAuditLog && (
        <div>
          <button type="button" onClick={() => setShowAudit(!showAudit)} className="flex items-center gap-1.5 text-[10px] text-dos-muted hover:text-dos-text transition-colors">
            <History size={10} /> Audit Trail ({auditEvents.length})
            {showAudit ? <ChevronUp size={9} /> : <ChevronDown size={9} />}
          </button>
          {showAudit && (
            <div className="mt-3 border border-dos-border rounded-lg p-3 bg-dos-surface2/30">
              <AuditLog events={auditEvents} members={members} />
            </div>
          )}
        </div>
      )}

      {filePreview && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Document preview"
          onClick={closeFilePreview}
        >
          <div
            className="relative flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-dos-border bg-dos-surface shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-dos-border px-4 py-3">
              <div className="min-w-0 truncate text-sm font-semibold text-dos-text" title={filePreview.title}>
                {filePreview.title}
              </div>
              <button
                type="button"
                onClick={closeFilePreview}
                className="rounded-lg p-1.5 text-dos-muted transition-colors hover:bg-dos-surface2 hover:text-dos-text"
                aria-label="Close preview"
              >
                <X size={18} />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-auto bg-dos-surface2 p-3">
              {filePreview.kind === 'pdf' ? (
                <iframe
                  src={filePreview.url}
                  title={filePreview.title}
                  className="h-[min(75vh,800px)] w-full min-h-[50vh] rounded-md border-0 bg-white"
                />
              ) : (
                <div className="flex justify-center">
                  <img
                    src={filePreview.url}
                    alt=""
                    className="max-h-[min(75vh,800px)] max-w-full object-contain"
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
