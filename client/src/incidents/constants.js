// Values and labels from docs/design.md

export const STATUSES = ["open", "investigating", "resolved"];
export const SEVERITIES = ["low", "medium", "high", "critical"];

export const STATUS_LABELS = {
  open: "Open",
  investigating: "Investigating",
  resolved: "Resolved",
};

export const SEVERITY_LABELS = {
  low: "Low",
  medium: "Medium",
  high: "High",
  critical: "Critical",
};

// Allowed moves: open -> investigating -> resolved. Nothing after resolved.
export const NEXT_STATUS = {
  open: "investigating",
  investigating: "resolved",
};

export const NEXT_STATUS_LABEL = {
  investigating: "Start investigating",
  resolved: "Mark resolved",
};

export const TIMELINE_LABELS = {
  created: "Created",
  status_change: "Status change",
  note: "Note",
};
