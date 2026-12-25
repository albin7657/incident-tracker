import { SEVERITY_LABELS, STATUS_LABELS } from "../incidents/constants.js";

// Badges always show their word; colour is only a second cue.
// The hidden prefix gives screen readers context ("Status: Open").

export function StatusBadge({ status }) {
  return (
    <span className={`badge badge--status-${status}`}>
      <span className="visually-hidden">Status: </span>
      {STATUS_LABELS[status] ?? status}
    </span>
  );
}

export function SeverityBadge({ severity }) {
  return (
    <span className={`badge badge--severity-${severity}`}>
      <span className="visually-hidden">Severity: </span>
      {SEVERITY_LABELS[severity] ?? severity}
    </span>
  );
}
