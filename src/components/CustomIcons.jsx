// ============================================================================
// Custom Icon Components — traced from reference images
// Each accepts size + className (same interface as lucide-react icons)
// All use currentColor so they inherit active/inactive state from parent
// ============================================================================

/**
 * Meetings AI — four people seated around a conference table
 */
export function MeetingsAIIcon({ size = 16, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {/* Conference table (oval) */}
      <ellipse cx="12" cy="13" rx="5" ry="3.2" />

      {/* Top person — head + shoulders */}
      <circle cx="12" cy="2.8" r="2" />
      <path d="M9 7.2C9 5.4 15 5.4 15 7.2" />

      {/* Left person — head + shoulders */}
      <circle cx="2.8" cy="10.5" r="2" />
      <path d="M0.8 14.8C0.8 13 4.8 13 4.8 14.8" />

      {/* Right person — head + shoulders */}
      <circle cx="21.2" cy="10.5" r="2" />
      <path d="M19.2 14.8C19.2 13 23.2 13 23.2 14.8" />

      {/* Bottom person — head + shoulders (back view) */}
      <circle cx="12" cy="20.5" r="2" />
      <path d="M9 23.2C9 21.5 15 21.5 15 23.2" />
    </svg>
  );
}

/**
 * Approvals — clipboard with a check-circle badge
 */
export function ApprovalsIcon({ size = 16, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {/* Clipboard body */}
      <rect x="4.5" y="4" width="15" height="17" rx="2" />

      {/* Clip notch at top */}
      <path d="M9 4V3a1 1 0 011-1h4a1 1 0 011 1v1" />

      {/* Content lines */}
      <line x1="8" y1="10" x2="13" y2="10" />
      <line x1="8" y1="13" x2="13" y2="13" />
      <line x1="8" y1="16" x2="10.5" y2="16" />

      {/* Check badge — circle */}
      <circle cx="17" cy="17.5" r="4" />

      {/* Checkmark inside badge */}
      <path d="M15.2 17.5l1.5 1.5 2.8-3" />
    </svg>
  );
}

/**
 * Escalations — ascending bar chart with two person figures and an upward arrow
 * representing growth / escalation path from junior to senior
 */
export function EscalationsIcon({ size = 16, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {/* Ascending bars — baseline at y=22 */}
      <rect x="1.5" y="17" width="5" height="5" rx="1" />
      <rect x="9.5" y="12" width="5" height="10" rx="1" />
      <rect x="17.5" y="7" width="5" height="15" rx="1" />

      {/* Left person (small, above short bar) — head + shoulders */}
      <circle cx="4" cy="13" r="2" />
      <path d="M2 17C2 15.2 6 15.2 6 17" />

      {/* Right person (larger, above tall bar) — head + shoulders */}
      <circle cx="20" cy="3" r="2" />
      <path d="M18 7C18 5.2 22 5.2 22 7" />

      {/* Diagonal arrow from left person to right person */}
      <line x1="7" y1="12" x2="17.5" y2="4.5" />

      {/* Arrowhead at top-right */}
      <path d="M15.5 3L17.5 4.5L16 7.5" />
    </svg>
  );
}
