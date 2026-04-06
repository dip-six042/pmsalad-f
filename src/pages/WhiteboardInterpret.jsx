import React, { useState, useRef, useEffect } from 'react';
import { useWorkspaceData, apiPost } from '../data/useWorkspaceData';
import { PageHeader, AILabel, TypeBadge } from '../components/SharedComponents';
import LoadingPhases from '../components/LoadingPhases';
import HITLPopup from '../components/HITLPopup';

const SAMPLE_TRANSCRIPT = `We need to build a customer onboarding automation system. First, we need to design the KYC verification flow — that should be owned by someone in compliance. Then we need to build the document upload service, which depends on the KYC design being done. In parallel, the data team should set up the customer risk scoring model — that needs historical customer data which we'll need to get from the data warehouse. Once the document upload and risk scoring are both done, we can build the automated approval engine. After that, we need a compliance sign-off before we go to production. The final step is the production deployment, which needs both the approval engine and the compliance sign-off. Oh, and we'll need the DevOps team to set up the CI/CD pipeline — that can start immediately and needs to be done before deployment.`;

export default function WhiteboardInterpret() {
  const { data } = useWorkspaceData();
  const [transcript, setTranscript] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [nodeApprovals, setNodeApprovals] = useState({});
  const [showHITL, setShowHITL] = useState(false);
  const [error, setError] = useState(null);
  const canvasRef = useRef(null);

  const members = data?.team_members || [];

  async function handleInterpret() {
    if (!transcript.trim()) return;
    setLoading(true);
    setResult(null);
    setError(null);

    try {
      const res = await apiPost('/whiteboard/interpret', { transcript });
      setResult(res);
      // Default all nodes to approved
      const approvals = {};
      (res.nodes || []).forEach((n) => { approvals[n.id] = true; });
      setNodeApprovals(approvals);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function toggleApproval(nodeId) {
    setNodeApprovals((prev) => ({ ...prev, [nodeId]: !prev[nodeId] }));
  }

  const approvedCount = Object.values(nodeApprovals).filter(Boolean).length;

  return (
    <div className="min-h-screen bg-dos-bg text-dos-text w-full min-w-0">
      <PageHeader
        title="Voice Whiteboard Interpreter"
        subtitle="Spoken project description → Structured dependency graph"
      >
        <AILabel />
      </PageHeader>

      <div className="p-6 lg:p-8 w-full min-w-0">
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          {/* Input Panel */}
          <div className="space-y-4">
            <div className="card">
              <div className="flex items-center justify-between mb-3">
                <label className="text-xs font-medium text-dos-muted">Project Description</label>
                <button
                  className="text-xs text-dos-accent hover:underline"
                  onClick={() => setTranscript(SAMPLE_TRANSCRIPT)}
                >
                  Load sample
                </button>
              </div>
              <textarea
                className="input-field h-48 resize-none font-mono text-xs"
                placeholder="Describe your project idea as if you were speaking it aloud…"
                value={transcript}
                onChange={(e) => setTranscript(e.target.value)}
              />
              <div className="flex items-center justify-between mt-3">
                <span className="text-[11px] text-dos-muted">{transcript.split(/\s+/).filter(Boolean).length} words</span>
                <button
                  className="btn-primary"
                  disabled={!transcript.trim() || loading}
                  onClick={handleInterpret}
                >
                  {loading ? 'Interpreting…' : '⬡ Interpret as DAG'}
                </button>
              </div>
            </div>

            {loading && (
              <LoadingPhases
                phases={['Reading project description', 'Identifying dependencies', 'Building graph structure']}
              />
            )}

            {error && (
              <div className="card border-dos-danger/40 bg-dos-danger/5">
                <p className="text-sm text-dos-danger">{error}</p>
              </div>
            )}

            {result?.cycle_detected && (
              <div className="card border-dos-warning/40 bg-dos-warning/5">
                <p className="text-sm text-dos-warning font-medium">⚠ Cycle detected</p>
                <p className="text-xs text-dos-warning/80 mt-1">{result.cycle_warning}</p>
              </div>
            )}
          </div>

          {/* Canvas Panel */}
          <div className="card min-h-[500px] relative overflow-hidden" ref={canvasRef}>
            {!result && !loading && (
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="text-center">
                  <div className="text-3xl opacity-20 mb-3">⬡</div>
                  <p className="text-sm text-dos-muted">Your DAG will appear here</p>
                  <p className="text-xs text-dos-muted/60 mt-1">Describe a project and click Interpret</p>
                </div>
              </div>
            )}
            {result?.nodes && (
              <DAGCanvas nodes={result.nodes} edges={result.edges || []} />
            )}
          </div>
        </div>

        {/* Review Panel */}
        {result?.nodes?.length > 0 && (
          <div className="mt-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold">Review generated tasks</h3>
              <div className="flex items-center gap-3">
                <span className="text-xs text-dos-muted">
                  {approvedCount} of {result.nodes.length} approved
                </span>
                <button
                  className="btn-primary"
                  disabled={approvedCount === 0}
                  onClick={() => setShowHITL(true)}
                >
                  Push {approvedCount} to Project
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {result.nodes.map((node) => (
                <div
                  key={node.id}
                  className={`card transition-all ${
                    nodeApprovals[node.id]
                      ? 'border-dos-success/40'
                      : 'border-dos-border opacity-50'
                  }`}
                >
                  <div className="flex items-start justify-between mb-2">
                    <TypeBadge type={node.node_type} />
                    <button
                      onClick={() => toggleApproval(node.id)}
                      className={`w-6 h-6 rounded-md flex items-center justify-center text-sm transition-all ${
                        nodeApprovals[node.id]
                          ? 'bg-dos-success/20 text-dos-success'
                          : 'bg-dos-surface2 text-dos-muted'
                      }`}
                    >
                      {nodeApprovals[node.id] ? '✓' : '✗'}
                    </button>
                  </div>
                  <h4 className="text-sm font-medium mb-1">{node.label}</h4>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs text-dos-muted">
                      <span>Phase:</span>
                      <span className="text-dos-text">{node.phase}</span>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-dos-muted">
                      <span>Owner:</span>
                      <span className="text-dos-text">{node.suggested_owner_name || 'Unassigned'}</span>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-dos-muted">
                      <span>Est:</span>
                      <span className="text-dos-text">{node.estimated_days} days</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {showHITL && (
          <HITLPopup
            title="Push to Project Pipeline"
            message={`You are about to create ${approvedCount} dependency tasks in the active project. This action will add them to the execution map.`}
            onConfirm={() => { setShowHITL(false); alert(`✅ ${approvedCount} tasks pushed (mock).`); }}
            onCancel={() => setShowHITL(false)}
          />
        )}
      </div>
    </div>
  );
}

/* Simple SVG-based DAG renderer */
function DAGCanvas({ nodes, edges }) {
  const NODE_W = 160;
  const NODE_H = 56;
  const GAP_X = 40;
  const GAP_Y = 28;

  // Topological layout: assign layers
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const incomingEdges = new Map();
  edges.forEach((e) => {
    if (!incomingEdges.has(e.target_id)) incomingEdges.set(e.target_id, []);
    incomingEdges.get(e.target_id).push(e.source_id);
  });

  // Compute layers
  const layers = new Map();
  const visited = new Set();

  function getLayer(id) {
    if (layers.has(id)) return layers.get(id);
    if (visited.has(id)) return 0;
    visited.add(id);
    const deps = incomingEdges.get(id) || [];
    const layer = deps.length === 0 ? 0 : Math.max(...deps.map(getLayer)) + 1;
    layers.set(id, layer);
    return layer;
  }

  nodes.forEach((n) => getLayer(n.id));

  // Group by layer
  const layerGroups = {};
  nodes.forEach((n) => {
    const l = layers.get(n.id) || 0;
    if (!layerGroups[l]) layerGroups[l] = [];
    layerGroups[l].push(n);
  });

  // Position nodes
  const positions = new Map();
  const maxPerLayer = Math.max(...Object.values(layerGroups).map((g) => g.length), 1);
  const svgW = (Object.keys(layerGroups).length) * (NODE_W + GAP_X) + 40;
  const svgH = maxPerLayer * (NODE_H + GAP_Y) + 40;

  Object.entries(layerGroups).forEach(([layer, group]) => {
    const l = parseInt(layer);
    const totalH = group.length * (NODE_H + GAP_Y) - GAP_Y;
    const startY = (svgH - totalH) / 2;
    group.forEach((n, i) => {
      positions.set(n.id, {
        x: 20 + l * (NODE_W + GAP_X),
        y: startY + i * (NODE_H + GAP_Y),
      });
    });
  });

  const typeColors = {
    task: '#0984E3',
    dependency: '#6C5CE7',
    approval_gate: '#FDCB6E',
  };

  return (
    <svg
      viewBox={`0 0 ${svgW} ${svgH}`}
      className="w-full h-full"
      style={{ minHeight: 400 }}
    >
      {/* Edges */}
      {edges.map((e, i) => {
        const from = positions.get(e.source_id);
        const to = positions.get(e.target_id);
        if (!from || !to) return null;
        return (
          <line
            key={i}
            x1={from.x + NODE_W}
            y1={from.y + NODE_H / 2}
            x2={to.x}
            y2={to.y + NODE_H / 2}
            stroke="#252B3B"
            strokeWidth="2"
            markerEnd="url(#arrowhead)"
          />
        );
      })}
      {/* Arrow marker */}
      <defs>
        <marker id="arrowhead" markerWidth="8" markerHeight="6" refX="8" refY="3" orient="auto">
          <polygon points="0 0, 8 3, 0 6" fill="#252B3B" />
        </marker>
      </defs>
      {/* Nodes */}
      {nodes.map((n) => {
        const pos = positions.get(n.id);
        if (!pos) return null;
        const color = typeColors[n.node_type] || '#6C5CE7';
        return (
          <g key={n.id}>
            <rect
              x={pos.x} y={pos.y}
              width={NODE_W} height={NODE_H}
              rx="8" fill="#131720"
              stroke={color} strokeWidth="1.5"
            />
            <text
              x={pos.x + 10} y={pos.y + 20}
              fill="#E2E8F0" fontSize="10" fontWeight="600"
              className="font-sans"
            >
              {n.label?.length > 22 ? n.label.slice(0, 22) + '…' : n.label}
            </text>
            <text
              x={pos.x + 10} y={pos.y + 36}
              fill="#8892A6" fontSize="8"
              className="font-sans"
            >
              {n.suggested_owner_name || 'Unassigned'} · {n.estimated_days}d
            </text>
            <rect
              x={pos.x + NODE_W - 42} y={pos.y + 6}
              width={34} height={14}
              rx="3" fill={color} opacity="0.2"
            />
            <text
              x={pos.x + NODE_W - 40} y={pos.y + 15}
              fill={color} fontSize="7" fontWeight="600"
            >
              {n.node_type?.replace('_', ' ')}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
