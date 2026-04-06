import React, { useState, useRef, useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Upload, FileText, BookOpen, Cpu, BarChart2, File, X, ChevronDown, ChevronUp } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { API } from '../data/useWorkspaceData';
import { fetchAuthJSON } from '../lib/apiClient';
import LogoActionOverlay from './LogoActionOverlay';
import DestructiveConfirmDialog from './DestructiveConfirmDialog';

const TYPE_CONFIG = {
  prd:          { label: 'PRD',          icon: BookOpen,   color: 'text-dos-blue',    bg: 'bg-dos-blue/15',    border: 'border-dos-blue/20' },
  trd:          { label: 'TRD',          icon: Cpu,        color: 'text-dos-accent',  bg: 'bg-dos-accent/15',  border: 'border-dos-accent/20' },
  architecture: { label: 'Architecture', icon: BarChart2,  color: 'text-dos-success', bg: 'bg-dos-success/15', border: 'border-dos-success/20' },
  strategy:     { label: 'Strategy',     icon: FileText,   color: 'text-dos-warning', bg: 'bg-dos-warning/15', border: 'border-dos-warning/20' },
  brd:          { label: 'BRD',          icon: FileText,   color: 'text-dos-muted',   bg: 'bg-dos-muted/10',   border: 'border-dos-border' },
  design:       { label: 'Design',       icon: File,       color: 'text-dos-muted',   bg: 'bg-dos-muted/10',   border: 'border-dos-border' },
  other:        { label: 'Doc',          icon: File,       color: 'text-dos-muted',   bg: 'bg-dos-muted/10',   border: 'border-dos-border' },
};

const INGESTION_STATUS = {
  pending:    { label: 'Queued',     dot: 'bg-dos-muted',    text: 'text-dos-muted' },
  processing: { label: 'Processing', dot: 'bg-dos-warning animate-pulse', text: 'text-dos-warning' },
  ready:      { label: 'Ready',      dot: 'bg-dos-success',  text: 'text-dos-success' },
  error:      { label: 'Error',      dot: 'bg-dos-danger',   text: 'text-dos-danger' },
};

function formatBytes(bytes) {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1048576) return `${(bytes/1024).toFixed(0)}KB`;
  return `${(bytes/1048576).toFixed(1)}MB`;
}

function FileCard({ file, onRequestDelete }) {
  const [expanded, setExpanded] = useState(false);
  const typeCfg = TYPE_CONFIG[file.type] || TYPE_CONFIG.other;
  const TypeIcon = typeCfg.icon;
  const statusCfg = INGESTION_STATUS[file.ingestion_status] || INGESTION_STATUS.pending;

  const uploadedDate = file.uploaded_at
    ? new Date(file.uploaded_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
    : '';

  return (
    <div className="border border-dos-border rounded-xl bg-dos-surface overflow-hidden hover:border-dos-accent/30 transition-all">
      <div className="p-4">
        <div className="flex items-start gap-3">
          {/* Type icon */}
          <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${typeCfg.bg} border ${typeCfg.border}`}>
            <TypeIcon size={16} className={typeCfg.color} />
          </div>

          {/* Content */}
          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-dos-text truncate">{file.display_title}</div>
                <div className="text-[10px] text-dos-muted mt-0.5 truncate">{file.filename}</div>
              </div>
              <button type="button" onClick={() => onRequestDelete(file)} className="text-dos-muted hover:text-dos-danger transition-colors shrink-0" aria-label="Remove document">
                <X size={12} />
              </button>
            </div>

            {/* Meta row */}
            <div className="flex items-center gap-3 mt-2 text-[10px] text-dos-muted flex-wrap">
              <span className={`px-1.5 py-0.5 rounded border text-[9px] font-bold uppercase ${typeCfg.color} ${typeCfg.bg} ${typeCfg.border}`}>
                {typeCfg.label}
              </span>
              {formatBytes(file.file_size_bytes) && <span>{formatBytes(file.file_size_bytes)}</span>}
              {file.page_count && <span>{file.page_count}p</span>}
              {file.line_count && <span>{file.line_count} lines</span>}
              <span>{uploadedDate}</span>
            </div>

            {/* Ingestion status + actions */}
            <div className="flex items-center justify-between mt-2.5">
              <div className="flex items-center gap-1.5">
                <span className={`w-1.5 h-1.5 rounded-full ${statusCfg.dot}`} />
                <span className={`text-[10px] ${statusCfg.text}`}>{statusCfg.label}</span>
              </div>
              <div className="flex items-center gap-2">
                {file.summary && (
                  <button
                    onClick={() => setExpanded(!expanded)}
                    className="flex items-center gap-1 text-[10px] text-dos-muted hover:text-dos-text transition-colors"
                  >
                    Summary
                    {expanded ? <ChevronUp size={9} /> : <ChevronDown size={9} />}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Expanded summary */}
        {expanded && file.summary && (
          <div className="mt-3 pt-3 border-t border-dos-border">
            <div className="text-[10px] text-dos-muted uppercase tracking-wider mb-1.5">AI Summary</div>
            <p className="text-xs text-dos-text/80 leading-relaxed">{file.summary}</p>
          </div>
        )}
      </div>
    </div>
  );
}

function UploadZone({ projectId, actorId, onUploadSuccess }) {
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const fileRef = useRef(null);

  const handleFiles = useCallback(async (files) => {
    if (!files.length) return;
    setUploading(true);
    setUploadError('');
    try {
      for (const file of Array.from(files)) {
        if (file.size > 4_500_000) { setUploadError(`${file.name} too large (max 4.5MB)`); continue; }
        const content_base64 = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve((reader.result).split(',')[1]);
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
        const body = {
          actor_id: actorId,
          filename: file.name,
          file_type: file.type,
          file_size_bytes: file.size,
          content_base64,
          display_title: file.name.replace(/\.[^/.]+$/, '').replace(/[_-]/g, ' '),
        };
        await fetchAuthJSON(`${API}/project-content/${projectId}/upload`, {
          method: 'POST',
          body: JSON.stringify(body),
        });
      }
      onUploadSuccess();
    } catch (err) {
      setUploadError(err.message);
    } finally {
      setUploading(false);
    }
  }, [projectId, actorId, onUploadSuccess]);

  return (
    <div>
      <LogoActionOverlay open={uploading} message="Uploading documents…" />
      <div
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); handleFiles(e.dataTransfer.files); }}
        onClick={() => !uploading && fileRef.current?.click()}
        className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-all ${
          dragging ? 'border-dos-accent bg-dos-accent/5' : 'border-dos-border hover:border-dos-accent/50 hover:bg-dos-surface2/50'
        } ${uploading ? 'pointer-events-none opacity-60' : ''}`}
      >
        <Upload size={20} className={`mx-auto mb-2 ${dragging ? 'text-dos-accent' : 'text-dos-muted'}`} />
        <div className="text-xs font-medium text-dos-text mb-0.5">
          {uploading ? 'Uploading…' : 'Drop documents here or click to browse'}
        </div>
        <div className="text-[10px] text-dos-muted">PRD, TRD, architecture docs, strategy docs, BRDs · Max 4.5MB</div>
      </div>
      <input ref={fileRef} type="file" multiple accept=".pdf,.docx,.md,.txt,.pptx" className="hidden" onChange={(e) => handleFiles(e.target.files)} />
      {uploadError && <div className="text-xs text-dos-danger mt-2">{uploadError}</div>}
    </div>
  );
}

export default function ProjectContentPanel({ projectId }) {
  const { currentUserId } = useApp();
  const queryClient = useQueryClient();
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deletingFile, setDeletingFile] = useState(false);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['project-content', projectId],
    queryFn: () => fetchAuthJSON(`${API}/project-content/${projectId}`),
    refetchInterval: (data) => {
      // Auto-refresh if any files are still processing
      const files = data?.files || [];
      return files.some((f) => f.ingestion_status === 'processing' || f.ingestion_status === 'pending') ? 3000 : false;
    },
  });

  const files = data?.files || [];

  async function confirmDeleteFile() {
    if (!deleteTarget?.id) return;
    setDeletingFile(true);
    try {
      await fetchAuthJSON(`${API}/project-content/${projectId}/file/${deleteTarget.id}`, { method: 'DELETE' });
      queryClient.invalidateQueries({ queryKey: ['project-content', projectId] });
      setDeleteTarget(null);
    } finally {
      setDeletingFile(false);
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-3 animate-pulse">
        {[1,2].map((i) => <div key={i} className="h-24 bg-dos-surface2 rounded-xl" />)}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <DestructiveConfirmDialog
        open={!!deleteTarget}
        title="Remove this document?"
        description="It will be removed from project context. This cannot be undone."
        highlight={deleteTarget?.display_title || deleteTarget?.filename}
        confirmLabel="Remove"
        loading={deletingFile}
        onConfirm={confirmDeleteFile}
        onCancel={() => !deletingFile && setDeleteTarget(null)}
      />
      {/* Upload zone */}
      <UploadZone
        projectId={projectId}
        actorId={currentUserId}
        onUploadSuccess={() => {
          queryClient.invalidateQueries({ queryKey: ['project-content', projectId] });
          setTimeout(() => refetch(), 2000);
        }}
      />

      {/* File grid */}
      {files.length > 0 ? (
        <div className="grid md:grid-cols-2 gap-4">
          {files.map((file) => (
            <FileCard key={file.id} file={file} onRequestDelete={setDeleteTarget} />
          ))}
        </div>
      ) : (
        <div className="text-center py-8">
          <FileText size={24} className="mx-auto text-dos-muted mb-2 opacity-40" />
          <div className="text-xs text-dos-muted">No project documents yet.</div>
          <div className="text-[10px] text-dos-muted/60 mt-1">Upload a PRD or TRD to help AI understand this project's context.</div>
        </div>
      )}
    </div>
  );
}
