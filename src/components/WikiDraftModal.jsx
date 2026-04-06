// ============================================================================
// WikiDraftModal — generate / view structured wiki for a node
// ============================================================================
import React, { useState } from 'react';
import { X, FileText, Sparkles } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { fetchAuthJSON, API } from '../lib/apiClient';
import { BOOTSTRAP_QUERY_KEY } from '../data/useWorkspaceData';

export const WIKI_SECTION_LABELS = {
  summary: 'Summary',
  context: 'Context',
  decisions: 'Decisions',
  action_items: 'Action Items',
  risks: 'Risks',
  next_steps: 'Next Steps',
};

/** True when wiki has displayable content (non-empty string or object with any non-empty section). */
export function hasWikiContent(wiki) {
  if (wiki == null) return false;
  if (typeof wiki === 'string') return wiki.trim().length > 0;
  if (typeof wiki === 'object' && !Array.isArray(wiki)) {
    return Object.values(wiki).some((v) => {
      if (v == null) return false;
      if (Array.isArray(v)) return v.some((x) => x != null && String(x).trim() !== '');
      if (typeof v === 'string') return v.trim().length > 0;
      return true;
    });
  }
  return false;
}

export default function WikiDraftModal({ node, meetings, onClose, onSaved }) {
  const queryClient = useQueryClient();
  const [selectedMeeting, setSelectedMeeting] = useState('');
  const [wiki, setWiki] = useState(node?.wiki_content || null);
  const [generating, setGenerating] = useState(false);

  const relevantMeetings = (meetings || []).filter(
    (m) => !node?.project_id || !m.project_id || m.project_id === node.project_id
  );

  async function generate() {
    if (!node) return;
    setGenerating(true);
    try {
      const res = await fetchAuthJSON(`${API}/wiki/draft`, {
        method: 'POST',
        body: JSON.stringify({ node_id: node.id, meeting_id: selectedMeeting || undefined }),
      });
      const draft = res.wiki || res;
      setWiki(draft);
      await fetchAuthJSON(`${API}/tasks/${node.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ wiki_content: draft }),
      });
      queryClient.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
      onSaved?.();
    } catch { /* ignore */ } finally { setGenerating(false); }
  }

  function renderWiki() {
    if (!wiki) return null;
    if (typeof wiki === 'object') {
      return (
        <div className="space-y-3">
          {Object.entries(wiki).map(([key, value]) => {
            if (!value) return null;
            const label = WIKI_SECTION_LABELS[key] || key.replace(/_/g, ' ');
            const lines = Array.isArray(value) ? value : [value];
            return (
              <div key={key}>
                <div className="text-[10px] font-semibold text-dos-accent uppercase tracking-wider mb-1">{label}</div>
                <div className="text-xs text-dos-text/90 leading-relaxed bg-dos-surface2 rounded-lg px-3 py-2.5 border border-dos-border">
                  {lines.map((line, i) => <p key={i} className={i > 0 ? 'mt-1' : ''}>{line}</p>)}
                </div>
              </div>
            );
          })}
        </div>
      );
    }
    return (
      <div className="bg-dos-surface2 border border-dos-border rounded-lg px-3 py-2.5 text-xs text-dos-text/90 leading-relaxed whitespace-pre-wrap">
        {wiki}
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="bg-dos-surface border border-dos-border rounded-xl w-[520px] max-w-[95vw] max-h-[82vh] flex flex-col shadow-2xl">
        <div className="flex items-center justify-between px-4 py-3 border-b border-dos-border shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <FileText size={13} className="text-dos-accent shrink-0" />
            <span className="text-sm font-semibold text-dos-text truncate">{node?.title}</span>
            {wiki && <span className="shrink-0 text-[9px] px-1.5 py-0.5 rounded bg-dos-success/15 text-dos-success border border-dos-success/20">cached</span>}
          </div>
          <button type="button" onClick={onClose} className="ml-2 text-dos-muted hover:text-dos-text shrink-0"><X size={14} /></button>
        </div>

        <div className="flex items-center gap-2 px-4 py-2.5 border-b border-dos-border shrink-0">
          {relevantMeetings.length > 0 ? (
            <select
              value={selectedMeeting}
              onChange={(e) => setSelectedMeeting(e.target.value)}
              className="flex-1 bg-dos-surface2 border border-dos-border rounded-lg px-2.5 py-1.5 text-xs text-dos-text focus:outline-none focus:ring-1 focus:ring-dos-accent"
            >
              <option value="">No meeting context</option>
              {relevantMeetings.map((m) => (
                <option key={m.meeting_id} value={m.meeting_id}>
                  {m.title || 'Meeting'}{m.date ? ` · ${m.date}` : ''}
                </option>
              ))}
            </select>
          ) : (
            <span className="flex-1 text-xs text-dos-muted italic">No project meetings found</span>
          )}
          <button
            type="button"
            onClick={generate}
            disabled={generating}
            className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 bg-dos-accent text-white rounded-lg text-xs font-medium hover:bg-dos-accent/80 disabled:opacity-60 transition-colors"
          >
            <Sparkles size={11} />
            {generating ? 'Generating…' : wiki ? 'Regenerate' : 'Generate'}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {generating ? (
            <div className="flex items-center justify-center py-10 gap-2 text-xs text-dos-muted">
              <Sparkles size={13} className="animate-pulse text-dos-accent" />
              Drafting wiki content…
            </div>
          ) : wiki ? (
            renderWiki()
          ) : (
            <div className="flex flex-col items-center justify-center py-10 gap-2 text-center">
              <FileText size={24} className="text-dos-muted opacity-30" />
              <div className="text-xs text-dos-muted">No draft yet — select a meeting (optional) and click Generate.</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
