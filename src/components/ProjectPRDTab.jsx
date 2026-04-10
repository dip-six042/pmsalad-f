// ============================================================================
// ProjectPRDTab — PRD / TRD Creation subsection inside Project Details
// Views: setup → preview/edit → library
// ============================================================================
import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  FileText, Cpu, Upload, X, Sparkles, ArrowLeft, BookOpen,
  Download, Trash2, Edit3, Eye, Save, RefreshCw, FilePlus,
  CheckCircle, AlertCircle, Loader,
} from 'lucide-react';
import { fetchAuthJSON, API } from '../lib/apiClient';

// ── Helpers ───────────────────────────────────────────────────────────────────
function formatBytes(bytes) {
  if (!bytes) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) +
    ' — ' + d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

function DocTypeBadge({ type }) {
  const isPRD = type === 'prd';
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold tracking-wider border ${
      isPRD
        ? 'bg-dos-accent/10 text-dos-accent border-dos-accent/20'
        : 'bg-purple-500/10 text-purple-400 border-purple-500/20'
    }`}>
      {isPRD ? 'PRD' : 'TRD'}
    </span>
  );
}

// ── Simple Markdown renderer ──────────────────────────────────────────────────
// Converts headings, bold, bullets, and paragraphs — no external dep needed.
function MarkdownPreview({ content }) {
  const lines = (content || '').split('\n');
  const elements = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (line.startsWith('# ')) {
      elements.push(<h1 key={i} className="text-xl font-bold text-dos-text mt-6 mb-3 pb-2 border-b border-dos-border">{line.slice(2)}</h1>);
    } else if (line.startsWith('## ')) {
      elements.push(<h2 key={i} className="text-base font-semibold text-dos-text mt-5 mb-2">{line.slice(3)}</h2>);
    } else if (line.startsWith('### ')) {
      elements.push(<h3 key={i} className="text-sm font-semibold text-dos-text/80 mt-4 mb-1.5">{line.slice(4)}</h3>);
    } else if (line.startsWith('#### ')) {
      elements.push(<h4 key={i} className="text-xs font-semibold text-dos-text/70 mt-3 mb-1 uppercase tracking-wider">{line.slice(5)}</h4>);
    } else if (line.startsWith('- ') || line.startsWith('* ')) {
      const text = line.slice(2).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\*(.+?)\*/g, '<em>$1</em>');
      elements.push(
        <li key={i} className="text-sm text-dos-text/85 leading-relaxed ml-4 list-disc"
          dangerouslySetInnerHTML={{ __html: text }} />
      );
    } else if (/^\d+\.\s/.test(line)) {
      const text = line.replace(/^\d+\.\s/, '').replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
      elements.push(
        <li key={i} className="text-sm text-dos-text/85 leading-relaxed ml-4 list-decimal"
          dangerouslySetInnerHTML={{ __html: text }} />
      );
    } else if (line.trim() === '') {
      elements.push(<div key={i} className="h-2" />);
    } else {
      const text = line.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\*(.+?)\*/g, '<em>$1</em>');
      elements.push(
        <p key={i} className="text-sm text-dos-text/85 leading-relaxed"
          dangerouslySetInnerHTML={{ __html: text }} />
      );
    }
    i++;
  }

  return <div className="space-y-0.5">{elements}</div>;
}

// ── Upload Zone ───────────────────────────────────────────────────────────────
function UploadZone({ files, onAdd, onRemove }) {
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef(null);

  async function processFiles(rawFiles) {
    const toAdd = [];
    for (const file of Array.from(rawFiles).slice(0, 3 - files.length)) {
      if (file.size > 4.5 * 1024 * 1024) continue;
      const content_base64 = await new Promise((res, rej) => {
        const reader = new FileReader();
        reader.onload = () => res(reader.result.split(',')[1]);
        reader.onerror = rej;
        reader.readAsDataURL(file);
      });
      toAdd.push({ filename: file.name, file_type: file.type, size: file.size, content_base64 });
    }
    if (toAdd.length) onAdd(toAdd);
  }

  return (
    <div className="mt-4">
      <p className="text-xs font-medium text-dos-text mb-2">Reference Documents (optional)</p>
      <div
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); processFiles(e.dataTransfer.files); }}
        onClick={() => files.length < 3 && inputRef.current?.click()}
        className={`relative border-2 border-dashed rounded-xl p-4 text-center cursor-pointer transition-all ${
          dragging ? 'border-dos-accent bg-dos-accent/5' : 'border-dos-border hover:border-dos-accent/40 hover:bg-dos-surface2/30'
        }`}
      >
        <Upload size={16} className="mx-auto mb-1.5 text-dos-muted" />
        <p className="text-xs text-dos-muted">Drop files here or click to upload</p>
        <p className="text-[10px] text-dos-muted/60 mt-0.5">PDF, DOCX, TXT, MD — max 4.5 MB each (up to 3 files)</p>
        <input ref={inputRef} type="file" multiple accept=".pdf,.docx,.txt,.md,.pptx"
          className="hidden" onChange={(e) => processFiles(e.target.files)} />
      </div>

      {files.length > 0 && (
        <ul className="mt-2 space-y-1.5">
          {files.map((f, idx) => (
            <li key={idx} className="flex items-center gap-2 px-3 py-2 bg-dos-surface2 rounded-lg border border-dos-border text-xs">
              <FileText size={12} className="text-dos-accent shrink-0" />
              <span className="flex-1 truncate text-dos-text">{f.filename}</span>
              <span className="text-dos-muted shrink-0">{formatBytes(f.size)}</span>
              <button onClick={(e) => { e.stopPropagation(); onRemove(idx); }}
                className="text-dos-muted hover:text-dos-danger transition-colors shrink-0">
                <X size={12} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────
export default function ProjectPRDTab({ projectId, project }) {
  const [view, setView] = useState('setup'); // 'setup' | 'preview' | 'library'
  const [docType, setDocType] = useState('prd');
  const [uploadedFiles, setUploadedFiles] = useState([]);
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState('');
  const [generatedContent, setGeneratedContent] = useState('');
  const [editMode, setEditMode] = useState(false);
  const [docTitle, setDocTitle] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [savedDocs, setSavedDocs] = useState([]);
  const [loadingDocs, setLoadingDocs] = useState(false);
  const [openDoc, setOpenDoc] = useState(null); // doc opened from library
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);

  const fetchDocs = useCallback(async () => {
    setLoadingDocs(true);
    try {
      const res = await fetchAuthJSON(`${API}/prd-trd/${projectId}`);
      setSavedDocs(res.docs || []);
    } catch {
      // ignore
    } finally {
      setLoadingDocs(false);
    }
  }, [projectId]);

  useEffect(() => { fetchDocs(); }, [fetchDocs]);

  async function handleGenerate() {
    if (generating) return;
    setGenerating(true);
    setGenError('');
    try {
      const res = await fetchAuthJSON(`${API}/prd-trd/${projectId}/generate`, {
        method: 'POST',
        body: JSON.stringify({ doc_type: docType, uploaded_files: uploadedFiles }),
      });
      if (res.error) throw new Error(res.message || 'Generation failed');
      setGeneratedContent(res.content || '');
      setDocTitle(`${docType.toUpperCase()} — ${project?.name || 'Project'}`);
      setEditMode(false);
      setView('preview');
    } catch (err) {
      setGenError(err.message || 'AI generation failed. Please try again.');
    } finally {
      setGenerating(false);
    }
  }

  async function handleSave() {
    if (saving || !generatedContent.trim()) return;
    setSaving(true);
    setSaveSuccess(false);
    try {
      await fetchAuthJSON(`${API}/prd-trd/${projectId}/save`, {
        method: 'POST',
        body: JSON.stringify({ title: docTitle, doc_type: docType, content: generatedContent }),
      });
      setSaveSuccess(true);
      await fetchDocs();
      setTimeout(() => {
        setSaveSuccess(false);
        setView('library');
      }, 1200);
    } catch {
      // ignore
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(docId) {
    try {
      await fetchAuthJSON(`${API}/prd-trd/${projectId}/${docId}`, { method: 'DELETE' });
      setSavedDocs((prev) => prev.filter((d) => d.id !== docId));
      setDeleteConfirmId(null);
    } catch {
      // ignore
    }
  }

  async function handleOpenDoc(doc) {
    try {
      const res = await fetchAuthJSON(`${API}/prd-trd/${projectId}/${doc.id}`);
      setOpenDoc(res.doc);
      setGeneratedContent(res.doc.content);
      setDocTitle(res.doc.title);
      setDocType(res.doc.doc_type);
      setEditMode(false);
      setView('preview');
    } catch {
      // ignore
    }
  }

  function handleDownload(doc, content) {
    const blob = new Blob([content || generatedContent], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(doc?.title || docTitle).replace(/[^a-z0-9]/gi, '_')}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  // ── Setup View ──────────────────────────────────────────────────────────────
  if (view === 'setup') {
    return (
      <div className="max-w-2xl space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-dos-text flex items-center gap-2">
              <Sparkles size={16} className="text-dos-accent" />
              PRD / TRD Creation
            </h2>
            <p className="text-xs text-dos-muted mt-0.5">Generate structured documentation using project context + AI</p>
          </div>
          <button
            onClick={() => { fetchDocs(); setView('library'); }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-dos-surface2 border border-dos-border text-xs text-dos-muted hover:text-dos-text hover:border-dos-accent/30 transition-all"
          >
            <BookOpen size={12} />
            View Library {savedDocs.length > 0 && `(${savedDocs.length})`}
          </button>
        </div>

        {/* Doc type selector */}
        <div>
          <p className="text-xs font-medium text-dos-text mb-3">Select Document Type</p>
          <div className="grid grid-cols-2 gap-3">
            {[
              {
                id: 'prd',
                icon: FileText,
                label: 'Product Requirements Document',
                short: 'PRD',
                desc: 'Goals, user stories, functional requirements, timelines',
                color: 'text-dos-accent',
                activeBg: 'bg-dos-accent/8 border-dos-accent/40',
              },
              {
                id: 'trd',
                icon: Cpu,
                label: 'Technical Requirements Document',
                short: 'TRD',
                desc: 'Architecture, APIs, infrastructure, security, deployment',
                color: 'text-purple-400',
                activeBg: 'bg-purple-500/8 border-purple-500/40',
              },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setDocType(t.id)}
                className={`relative text-left p-4 rounded-xl border-2 transition-all ${
                  docType === t.id
                    ? t.activeBg
                    : 'border-dos-border bg-dos-surface hover:border-dos-border/80 hover:bg-dos-surface2/30'
                }`}
              >
                {docType === t.id && (
                  <CheckCircle size={14} className={`absolute top-3 right-3 ${t.color}`} />
                )}
                <t.icon size={20} className={`${t.color} mb-2`} />
                <p className={`text-sm font-bold ${t.color}`}>{t.short}</p>
                <p className="text-[10px] font-medium text-dos-text mt-0.5">{t.label}</p>
                <p className="text-[10px] text-dos-muted mt-1 leading-relaxed">{t.desc}</p>
              </button>
            ))}
          </div>
        </div>

        {/* Upload zone */}
        <UploadZone
          files={uploadedFiles}
          onAdd={(newFiles) => setUploadedFiles((prev) => [...prev, ...newFiles].slice(0, 3))}
          onRemove={(idx) => setUploadedFiles((prev) => prev.filter((_, i) => i !== idx))}
        />

        {/* Context note */}
        <div className="flex items-start gap-2 px-3 py-2.5 rounded-lg bg-dos-surface2/50 border border-dos-border/50">
          <Sparkles size={12} className="text-dos-accent shrink-0 mt-0.5" />
          <p className="text-[11px] text-dos-muted leading-relaxed">
            The AI will also use existing project context — tasks, OKR plans, and uploaded content files — to produce a more accurate and grounded document.
          </p>
        </div>

        {/* Error */}
        {genError && (
          <div className="flex items-start gap-2 px-3 py-2.5 rounded-lg bg-dos-danger/8 border border-dos-danger/20">
            <AlertCircle size={12} className="text-dos-danger shrink-0 mt-0.5" />
            <p className="text-xs text-dos-danger">{genError}</p>
          </div>
        )}

        {/* Generate button */}
        <button
          onClick={handleGenerate}
          disabled={generating}
          className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-dos-accent text-white text-sm font-semibold hover:bg-dos-accent/90 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
        >
          {generating ? (
            <>
              <Loader size={14} className="animate-spin" />
              Generating {docType.toUpperCase()}…
            </>
          ) : (
            <>
              <Sparkles size={14} />
              Generate {docType.toUpperCase()} with AI
            </>
          )}
        </button>
      </div>
    );
  }

  // ── Preview / Edit View ─────────────────────────────────────────────────────
  if (view === 'preview') {
    return (
      <div className="max-w-4xl space-y-4">
        {/* Toolbar */}
        <div className="flex items-center gap-3 flex-wrap">
          <button
            onClick={() => { setOpenDoc(null); setView('setup'); }}
            className="flex items-center gap-1.5 text-xs text-dos-muted hover:text-dos-text transition-colors"
          >
            <ArrowLeft size={13} /> Back
          </button>
          <div className="flex-1 min-w-0">
            <input
              value={docTitle}
              onChange={(e) => setDocTitle(e.target.value)}
              className="w-full text-sm font-semibold bg-transparent text-dos-text border-b border-transparent hover:border-dos-border focus:border-dos-accent outline-none pb-0.5 transition-colors"
              placeholder="Document title…"
            />
          </div>
          <DocTypeBadge type={docType} />

          {/* Preview / Edit toggle */}
          <div className="flex items-center rounded-lg border border-dos-border overflow-hidden shrink-0">
            <button
              onClick={() => setEditMode(false)}
              className={`flex items-center gap-1 px-2.5 py-1.5 text-xs transition-colors ${!editMode ? 'bg-dos-accent/10 text-dos-accent' : 'text-dos-muted hover:text-dos-text'}`}
            >
              <Eye size={11} /> Preview
            </button>
            <button
              onClick={() => setEditMode(true)}
              className={`flex items-center gap-1 px-2.5 py-1.5 text-xs transition-colors border-l border-dos-border ${editMode ? 'bg-dos-accent/10 text-dos-accent' : 'text-dos-muted hover:text-dos-text'}`}
            >
              <Edit3 size={11} /> Edit
            </button>
          </div>

          <button
            onClick={() => handleDownload(null, generatedContent)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-dos-surface2 border border-dos-border text-xs text-dos-muted hover:text-dos-text transition-all"
            title="Download as .md"
          >
            <Download size={12} />
          </button>

          {!openDoc && (
            <button
              onClick={handleGenerate}
              disabled={generating}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-dos-surface2 border border-dos-border text-xs text-dos-muted hover:text-dos-text disabled:opacity-40 transition-all"
              title="Regenerate"
            >
              <RefreshCw size={12} className={generating ? 'animate-spin' : ''} />
            </button>
          )}

          <button
            onClick={handleSave}
            disabled={saving || saveSuccess}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-dos-accent text-white text-xs font-medium hover:bg-dos-accent/90 disabled:opacity-50 transition-all"
          >
            {saveSuccess ? (
              <><CheckCircle size={12} /> Saved!</>
            ) : saving ? (
              <><Loader size={12} className="animate-spin" /> Saving…</>
            ) : (
              <><Save size={12} /> Save</>
            )}
          </button>
        </div>

        {/* Document content */}
        <div className="bg-dos-surface border border-dos-border rounded-xl overflow-hidden">
          {editMode ? (
            <textarea
              value={generatedContent}
              onChange={(e) => setGeneratedContent(e.target.value)}
              className="w-full min-h-[600px] p-6 text-sm font-mono text-dos-text bg-transparent outline-none resize-none leading-relaxed"
              spellCheck={false}
            />
          ) : (
            <div className="p-6 min-h-[600px]">
              <MarkdownPreview content={generatedContent} />
            </div>
          )}
        </div>
      </div>
    );
  }

  // ── Library View ─────────────────────────────────────────────────────────────
  return (
    <div className="max-w-3xl space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-dos-text flex items-center gap-2">
            <BookOpen size={16} className="text-dos-accent" />
            Document Library
          </h2>
          <p className="text-xs text-dos-muted mt-0.5">{savedDocs.length} document{savedDocs.length !== 1 ? 's' : ''} saved for this project</p>
        </div>
        <button
          onClick={() => setView('setup')}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-dos-accent text-white text-xs font-medium hover:bg-dos-accent/90 transition-all"
        >
          <FilePlus size={12} />
          New Document
        </button>
      </div>

      {/* List */}
      {loadingDocs ? (
        <div className="flex items-center gap-2 py-12 justify-center text-dos-muted text-sm">
          <Loader size={14} className="animate-spin" /> Loading…
        </div>
      ) : savedDocs.length === 0 ? (
        <div className="text-center py-16 space-y-3">
          <FileText size={32} className="mx-auto text-dos-muted opacity-30" />
          <p className="text-sm text-dos-muted">No documents yet.</p>
          <button
            onClick={() => setView('setup')}
            className="text-xs text-dos-accent hover:underline"
          >
            Generate your first PRD or TRD
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          {savedDocs.map((doc) => (
            <div key={doc.id} className="group flex items-center gap-3 px-4 py-3.5 bg-dos-surface border border-dos-border rounded-xl hover:border-dos-border/80 hover:bg-dos-surface2/30 transition-all">
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                doc.doc_type === 'prd' ? 'bg-dos-accent/10' : 'bg-purple-500/10'
              }`}>
                {doc.doc_type === 'prd'
                  ? <FileText size={16} className="text-dos-accent" />
                  : <Cpu size={16} className="text-purple-400" />
                }
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-0.5">
                  <p className="text-sm font-medium text-dos-text truncate">{doc.title}</p>
                  <DocTypeBadge type={doc.doc_type} />
                </div>
                <p className="text-[11px] text-dos-muted">
                  Created: {formatDate(doc.created_at)} &nbsp;·&nbsp; Size: {formatBytes(doc.size_bytes)}
                </p>
              </div>

              <div className="flex items-center gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                <button
                  onClick={() => handleOpenDoc(doc)}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-dos-accent/10 text-dos-accent border border-dos-accent/20 text-xs font-medium hover:bg-dos-accent hover:text-white transition-all"
                >
                  <Eye size={11} /> Open
                </button>
                <button
                  onClick={async () => {
                    const res = await fetchAuthJSON(`${API}/prd-trd/${projectId}/${doc.id}`);
                    handleDownload(doc, res.doc?.content || '');
                  }}
                  className="p-1.5 rounded-lg bg-dos-surface2 border border-dos-border text-dos-muted hover:text-dos-text transition-all"
                  title="Download"
                >
                  <Download size={13} />
                </button>
                {deleteConfirmId === doc.id ? (
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => handleDelete(doc.id)}
                      className="px-2 py-1 rounded-lg bg-dos-danger/10 text-dos-danger border border-dos-danger/20 text-[10px] font-medium hover:bg-dos-danger hover:text-white transition-all"
                    >
                      Confirm
                    </button>
                    <button
                      onClick={() => setDeleteConfirmId(null)}
                      className="px-2 py-1 rounded-lg bg-dos-surface2 border border-dos-border text-dos-muted text-[10px] hover:text-dos-text transition-all"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => setDeleteConfirmId(doc.id)}
                    className="p-1.5 rounded-lg bg-dos-surface2 border border-dos-border text-dos-muted hover:text-dos-danger transition-all"
                    title="Delete"
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
