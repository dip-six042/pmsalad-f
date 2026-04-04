// ============================================================================
// LinkedKeyResultsBlock — OKR key result linking (Kanban ticket + Node drawer)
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

  return (
    <div>
      <div className="text-[10px] uppercase tracking-wider text-dos-muted font-semibold mb-2 flex items-center gap-1.5">
        <Target size={10} />
        Linked key results
      </div>
      {okrPlans.length === 0 ? (
        <p className="text-xs text-dos-muted italic">No OKR plan for this workspace yet.</p>
      ) : node.okr_key_result_id ? (
        <div className="space-y-1.5">
          {(() => {
            for (const plan of okrPlans) {
              for (const obj of (plan.objectives || [])) {
                const kr = (obj.key_results || []).find((k) => k.id === node.okr_key_result_id);
                if (kr) {
                  return (
                    <div key={kr.id} className="flex items-center gap-2 bg-dos-accent/5 border border-dos-accent/20 rounded-lg px-2.5 py-2">
                      <Target size={10} className="text-dos-accent shrink-0" />
                      <div className="flex-1 min-w-0">
                        <div className="text-xs text-dos-text truncate">{kr.title}</div>
                        <div className="text-[10px] text-dos-muted truncate">{obj.title} · {plan.title}</div>
                      </div>
                      {!readOnly && (
                        <button
                          type="button"
                          onClick={async () => {
                            await syncKRLink(plan.id, obj.id, kr.id, false);
                            await patchNode({ okr_key_result_id: null });
                          }}
                          className="text-dos-muted hover:text-dos-danger shrink-0 transition-colors"
                        >
                          <X size={10} />
                        </button>
                      )}
                    </div>
                  );
                }
              }
            }
            return null;
          })()}
        </div>
      ) : (
        <div>
          <p className="text-xs text-dos-muted italic mb-2">Not linked to any key result.</p>
          {!readOnly && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowKRMenu((v) => !v)}
                className="flex items-center gap-1 text-xs text-dos-accent hover:text-dos-accent/80 font-medium transition-colors"
              >
                <Plus size={11} /> Link to KR
              </button>
              {showKRMenu && (
                <div className="absolute top-full mt-1 left-0 z-50 bg-dos-surface border border-dos-border rounded-xl shadow-xl overflow-hidden w-72 max-h-64 overflow-y-auto">
                  {(() => {
                    const assigneeId = node?.owner_id || currentUserId;
                    const assignee = members?.find((m) => m.id === assigneeId);
                    const myPlans = okrPlans
                      .map((plan) => ({
                        ...plan,
                        objectives: (plan.objectives || [])
                          .map((obj) => ({
                            ...obj,
                            key_results: (obj.key_results || []).filter(
                              (kr) => kr.dri_id === assigneeId
                            ),
                          }))
                          .filter((obj) => obj.key_results.length > 0),
                      }))
                      .filter((plan) => plan.objectives.length > 0);

                    if (myPlans.length === 0) {
                      return (
                        <div className="px-3 py-4 text-center text-xs text-dos-muted">
                          No key results assigned to {assignee?.name || 'this person'} yet.
                        </div>
                      );
                    }

                    return myPlans.map((plan) => (
                      <div key={plan.id}>
                        <div className="px-3 py-1.5 text-[10px] font-semibold text-dos-muted uppercase tracking-wider border-b border-dos-border sticky top-0 bg-dos-surface">
                          {plan.title}
                        </div>
                        {plan.objectives.map((obj) => (
                          <div key={obj.id}>
                            <div className="px-3 py-1 text-[10px] text-dos-muted italic bg-dos-surface2/50">{obj.title}</div>
                            {obj.key_results.map((kr) => (
                              <button
                                key={kr.id}
                                type="button"
                                onClick={async () => {
                                  await patchNode({ okr_key_result_id: kr.id });
                                  await syncKRLink(plan.id, obj.id, kr.id, true);
                                  setShowKRMenu(false);
                                }}
                                className="w-full text-left px-4 py-2 text-xs text-dos-text hover:bg-dos-surface2 transition-colors flex items-center gap-2 border-b border-dos-border/30 last:border-0"
                              >
                                <span className="w-1.5 h-1.5 rounded-full bg-dos-accent shrink-0" />
                                {kr.title}
                              </button>
                            ))}
                          </div>
                        ))}
                      </div>
                    ));
                  })()}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
