// ============================================================================
// LinkedKeyResultsBlock — OKR key result linking (Kanban ticket + Node drawer)
// Supports multiple KRs linked per task.
// ============================================================================
import React, { useState } from 'react';
import { Target, Plus, X } from 'lucide-react';

export default function LinkedKeyResultsBlock({
  nodeId,
  node,
  okrPlans = [],
  members = [],
  currentUserId,
  readOnly = false,
  patchNode,
  syncKRLink,
}) {
  const [showKRMenu, setShowKRMenu] = useState(false);

  if (!nodeId || !node) return null;

  // Support both legacy single-id and new multi-id array
  const linkedIds = [
    ...(Array.isArray(node.okr_key_result_ids) ? node.okr_key_result_ids : []),
    ...(node.okr_key_result_id && !node.okr_key_result_ids?.includes(node.okr_key_result_id)
      ? [node.okr_key_result_id]
      : []),
  ];

  // Resolve all linked KRs across all plans
  const linkedKRs = [];
  for (const plan of okrPlans) {
    for (const obj of (plan.objectives || [])) {
      for (const kr of (obj.key_results || [])) {
        if (linkedIds.includes(kr.id)) {
          linkedKRs.push({ kr, obj, plan });
        }
      }
    }
  }

  async function unlinkKR(planId, objId, krId) {
    const newIds = linkedIds.filter((id) => id !== krId);
    await patchNode({ okr_key_result_ids: newIds, okr_key_result_id: newIds[0] ?? null });
    await syncKRLink(planId, objId, krId, false);
  }

  async function linkKR(planId, objId, krId) {
    const newIds = [...linkedIds, krId];
    await patchNode({ okr_key_result_ids: newIds, okr_key_result_id: newIds[0] ?? null });
    await syncKRLink(planId, objId, krId, true);
    setShowKRMenu(false);
  }

  const isUnassigned = !node?.owner_id;

  // All KRs across the team, excluding already-linked ones
  const availablePlans = okrPlans
    .map((plan) => ({
      ...plan,
      objectives: (plan.objectives || [])
        .map((obj) => ({
          ...obj,
          key_results: (obj.key_results || []).filter(
            (kr) => !linkedIds.includes(kr.id)
          ),
        }))
        .filter((obj) => obj.key_results.length > 0),
    }))
    .filter((plan) => plan.objectives.length > 0);

  return (
    <div>
      <div className="text-[10px] uppercase tracking-wider text-dos-muted font-semibold mb-2 flex items-center gap-1.5">
        <Target size={10} />
        Linked key results
      </div>

      {/* Unassigned warning — KRs can't be properly linked without an owner */}
      {isUnassigned && (
        <p className="text-[11px] text-dos-warning mb-1.5 flex items-center gap-1">
          <span>⚠</span>
          <span>Assign an owner first to link key results.</span>
        </p>
      )}

      {okrPlans.length === 0 ? (
        <p className="text-xs text-dos-muted italic">No OKR plan for this workspace yet.</p>
      ) : (
        <div className="space-y-1.5">
          {/* Render each linked KR */}
          {linkedKRs.map(({ kr, obj, plan }) => (
            <div key={kr.id} className="flex items-center gap-2 bg-dos-accent/5 border border-dos-accent/20 rounded-lg px-2.5 py-2">
              <Target size={10} className="text-dos-accent shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="text-xs text-dos-text truncate">{kr.title}</div>
                <div className="text-[10px] text-dos-muted truncate">{obj.title} · {plan.title}</div>
              </div>
              {!readOnly && (
                <button
                  type="button"
                  onClick={() => unlinkKR(plan.id, obj.id, kr.id)}
                  className="text-dos-muted hover:text-dos-danger shrink-0 transition-colors"
                >
                  <X size={10} />
                </button>
              )}
            </div>
          ))}

          {/* Empty state + link button */}
          {linkedKRs.length === 0 && (
            <p className="text-xs text-dos-muted italic">Not linked to any key result.</p>
          )}

          {!readOnly && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowKRMenu((v) => !v)}
                className="flex items-center gap-1 text-xs font-medium transition-colors text-dos-accent hover:text-dos-accent/80"
              >
                <Plus size={11} /> Link to KR
              </button>

              {showKRMenu && (
                <div className="absolute top-full mt-1 left-0 z-50 bg-dos-surface border border-dos-border rounded-xl shadow-xl overflow-hidden w-72 max-h-64 overflow-y-auto">
                  {availablePlans.length === 0 ? (
                    <div className="px-3 py-4 text-center text-xs text-dos-muted">
                      {linkedIds.length > 0
                        ? 'All key results already linked.'
                        : 'No key results in this workspace yet.'}
                    </div>
                  ) : (
                    availablePlans.map((plan) => (
                      <div key={plan.id}>
                        <div className="px-3 py-1.5 text-[10px] font-semibold text-dos-muted uppercase tracking-wider border-b border-dos-border sticky top-0 bg-dos-surface">
                          {plan.title}
                        </div>
                        {plan.objectives.map((obj) => (
                          <div key={obj.id}>
                            <div className="px-3 py-1 text-[10px] text-dos-muted italic bg-dos-surface2/50">{obj.title}</div>
                            {obj.key_results.map((kr) => {
                              const dri = members?.find((m) => m.id === kr.dri_id);
                              return (
                                <button
                                  key={kr.id}
                                  type="button"
                                  onClick={() => linkKR(plan.id, obj.id, kr.id)}
                                  className="w-full text-left px-4 py-2 text-xs text-dos-text hover:bg-dos-surface2 transition-colors flex items-center gap-2 border-b border-dos-border/30 last:border-0"
                                >
                                  <span className="w-1.5 h-1.5 rounded-full bg-dos-accent shrink-0" />
                                  <span className="flex-1 truncate">{kr.title}</span>
                                  {dri && (
                                    <span className="shrink-0 flex items-center gap-1 text-[10px] text-dos-muted bg-dos-surface2 rounded px-1.5 py-0.5">
                                      <span className="w-3.5 h-3.5 rounded-full bg-dos-accent/20 flex items-center justify-center text-[8px] font-bold text-dos-accent">
                                        {dri.name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase()}
                                      </span>
                                      {dri.name.split(' ')[0]}
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        ))}
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
