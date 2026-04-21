// ============================================================================
// SalesConversionsTab — Horizontal funnel visualization + 5 KPI metric cards
// ============================================================================
import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { TrendingUp, DollarSign, Target, Clock, BarChart3 } from 'lucide-react';
import { fetchAuthJSON, API } from '../lib/apiClient';

const FUNNEL_COLORS = [
  '#3B82F6', // Backlog — blue
  '#6366F1', // Prospecting — indigo
  '#8B5CF6', // Qualified — purple
  '#A855F7', // Proposal — violet
  '#F59E0B', // Negotiating — amber
  '#22C55E', // Closed Won — green
];

function formatCurrency(val, cur = 'USD') {
  if (!val && val !== 0) return '$0';
  try { return new Intl.NumberFormat('en-US', { style: 'currency', currency: cur, maximumFractionDigits: 0 }).format(val); }
  catch { return `${cur} ${val}`; }
}

// ── Funnel Stage Bar ────────────────────────────────────────────────────────
function FunnelStage({ stage, widthPct, color, maxCount, dropPct, isLast }) {
  return (
    <div className="flex flex-col items-center flex-1 min-w-0">
      {/* Count + label above */}
      <div className="text-center mb-2">
        <div className="text-lg font-bold text-dos-text">{stage.count}</div>
        <div className="text-[10px] text-dos-muted font-medium uppercase tracking-wider truncate px-1">{stage.label}</div>
      </div>

      {/* Bar */}
      <div className="w-full flex items-center">
        <div
          className="relative rounded-lg transition-all duration-500"
          style={{
            width: '100%',
            height: Math.max(8, widthPct * 0.6),
            background: `linear-gradient(135deg, ${color}, ${color}cc)`,
            clipPath: isLast
              ? 'polygon(0 0, 100% 0, 100% 100%, 0 100%)'
              : 'polygon(0 0, 92% 0, 100% 50%, 92% 100%, 0 100%)',
          }}
        />
      </div>

      {/* Drop-off between stages */}
      {!isLast && dropPct !== null && (
        <div className="text-[9px] text-dos-muted mt-1.5 font-medium">
          {dropPct}% &rarr;
        </div>
      )}
    </div>
  );
}

// ── Metric Card ─────────────────────────────────────────────────────────────
function MetricCard({ icon: Icon, label, value, subtitle, accentColor = 'var(--dos-accent)', health, description }) {
  const [hovered, setHovered] = React.useState(false);
  const healthColors = {
    good: '#22C55E',
    warning: '#F59E0B',
    danger: '#EF4444',
    neutral: 'var(--dos-muted)',
  };
  const topBorderColor = healthColors[health] || healthColors.neutral;

  return (
    <div
      className="bg-dos-surface border border-dos-border rounded-xl p-4 relative overflow-visible cursor-default"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <div className="absolute top-0 left-0 right-0 h-0.5 rounded-t-xl" style={{ background: topBorderColor }} />
      <div className="flex items-start justify-between mb-2">
        <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: `${accentColor}15` }}>
          <Icon size={16} style={{ color: accentColor }} />
        </div>
      </div>
      <div className="text-xl font-bold text-dos-text mb-0.5">{value}</div>
      <div className="text-[10px] text-dos-muted uppercase tracking-wider font-semibold">{label}</div>
      {subtitle && <div className="text-[10px] text-dos-muted mt-1">{subtitle}</div>}

      {/* Hover tooltip */}
      {hovered && description && (
        <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 z-50 w-52 bg-dos-surface border border-dos-border rounded-xl shadow-2xl px-3 py-2.5 pointer-events-none">
          <div className="text-[11px] font-semibold text-dos-text mb-1">{label}</div>
          <div className="text-[11px] text-dos-muted leading-relaxed">{description}</div>
          <div className="absolute top-full left-1/2 -translate-x-1/2 w-2 h-2 bg-dos-surface border-r border-b border-dos-border rotate-45 -mt-1" />
        </div>
      )}
    </div>
  );
}

// ── Main Component ──────────────────────────────────────────────────────────
export default function SalesConversionsTab({ projectId }) {
  const { data, isLoading } = useQuery({
    queryKey: ['sales-metrics', projectId],
    queryFn: () => fetchAuthJSON(`${API}/sales/metrics?project_id=${projectId}`),
    enabled: !!projectId,
    staleTime: 20_000,
  });

  if (isLoading) {
    return <div className="flex items-center justify-center py-16 text-dos-muted text-sm">Loading metrics...</div>;
  }

  if (!data || data.error) {
    return <div className="flex items-center justify-center py-16 text-dos-muted text-sm">No sales data available.</div>;
  }

  const { funnel_stages, total_sales_revenue, win_rate, avg_deal_size, lead_to_opportunity, avg_sales_cycle, currency, total_deals } = data;

  const maxCount = Math.max(...funnel_stages.map((s) => s.count), 1);

  // Compute drop-off percentages
  const dropPcts = funnel_stages.map((s, i) => {
    if (i === funnel_stages.length - 1) return null;
    const next = funnel_stages[i + 1];
    if (s.count === 0) return 0;
    return Math.round((next.count / s.count) * 100);
  });

  // Health indicators
  const winRateHealth = win_rate >= 50 ? 'good' : win_rate >= 25 ? 'warning' : 'danger';
  const conversionHealth = lead_to_opportunity >= 40 ? 'good' : lead_to_opportunity >= 20 ? 'warning' : 'danger';
  const cycleHealth = avg_sales_cycle <= 30 ? 'good' : avg_sales_cycle <= 60 ? 'warning' : 'danger';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <h2 className="text-sm font-semibold text-dos-text">Sales Pipeline</h2>
        <span className="text-xs text-dos-muted">{total_deals} deals total</span>
      </div>

      {/* Funnel Visualization */}
      <div className="bg-dos-surface border border-dos-border rounded-xl p-6">
        <div className="text-[10px] text-dos-muted uppercase tracking-wider font-semibold mb-4">Conversion Funnel</div>
        <div className="flex items-end gap-1">
          {funnel_stages.map((stage, i) => (
            <FunnelStage
              key={stage.id}
              stage={stage}
              widthPct={maxCount > 0 ? (stage.count / maxCount) * 100 : 0}
              color={FUNNEL_COLORS[i] || FUNNEL_COLORS[0]}
              maxCount={maxCount}
              dropPct={dropPcts[i]}
              isLast={i === funnel_stages.length - 1}
            />
          ))}
        </div>
        {total_deals === 0 && (
          <div className="text-center py-8 text-xs text-dos-muted">
            Create deals on the board to see your pipeline funnel here.
          </div>
        )}
      </div>

      {/* KPI Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <MetricCard
          icon={DollarSign}
          label="Total Revenue"
          value={formatCurrency(total_sales_revenue, currency)}
          subtitle="this campaign"
          accentColor="#22C55E"
          health={total_sales_revenue > 0 ? 'good' : 'neutral'}
          description="Total revenue from all closed-won deals in this campaign. Increases when deals are moved to Closed Won with a deal value set."
        />
        <MetricCard
          icon={Target}
          label="Win Rate"
          value={`${win_rate}%`}
          subtitle={`${data.closed_won_count} won / ${data.closed_won_count + data.closed_lost_count} closed`}
          accentColor={win_rate >= 50 ? '#22C55E' : win_rate >= 25 ? '#F59E0B' : '#EF4444'}
          health={winRateHealth}
          description="Percentage of closed deals that were won. Calculated as (Closed Won) ÷ (Closed Won + Closed Lost). A healthy win rate is above 50%."
        />
        <MetricCard
          icon={BarChart3}
          label="Avg Deal Size"
          value={formatCurrency(avg_deal_size, currency)}
          subtitle="per closed deal"
          accentColor="#8B5CF6"
          health="neutral"
          description="Average revenue per closed-won deal. Helps forecast expected revenue from deals currently in the pipeline."
        />
        <MetricCard
          icon={TrendingUp}
          label="Lead-to-Opp"
          value={`${lead_to_opportunity}%`}
          subtitle="qualified / total pipeline"
          accentColor={lead_to_opportunity >= 40 ? '#22C55E' : '#F59E0B'}
          health={conversionHealth}
          description="Percentage of leads that reached Qualified stage or beyond. Measures how effectively your team qualifies inbound leads. Above 40% is healthy."
        />
        <MetricCard
          icon={Clock}
          label="Avg Sales Cycle"
          value={avg_sales_cycle > 0 ? `${avg_sales_cycle} days` : '—'}
          subtitle="created to closed"
          accentColor="#3B82F6"
          health={cycleHealth}
          description="Average number of days from deal creation to close. Shorter cycles indicate a more efficient sales process. Under 30 days is strong."
        />
      </div>
    </div>
  );
}
