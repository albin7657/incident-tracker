import { Incident, STATUSES, SEVERITIES } from "../models/Incident.js";

// { a: 0, b: 0, ... } for every value, then the counts the database returned
function countsFor(values, groups) {
  const counts = Object.fromEntries(values.map((value) => [value, 0]));
  for (const { _id, count } of groups) {
    if (Object.hasOwn(counts, _id)) counts[_id] = count;
  }
  return counts;
}

export async function getDashboard() {
  // One pass over the incidents; $facet runs four sub-pipelines on the same documents
  const [result] = await Incident.aggregate([
    {
      $facet: {
        // How many incidents there are: [{ count }], or [] when there are none
        total: [{ $count: "count" }],
        // One group per status/severity with its count; values with no incidents are absent
        byStatus: [{ $group: { _id: "$status", count: { $sum: 1 } } }],
        bySeverity: [{ $group: { _id: "$severity", count: { $sum: 1 } } }],
        // Resolved incidents only, averaged as resolvedAt - createdAt in milliseconds.
        // $avg skips missing values, so averageMs is null if no resolved incident has a resolvedAt.
        resolution: [
          { $match: { status: "resolved" } },
          { $group: { _id: null, averageMs: { $avg: { $subtract: ["$resolvedAt", "$createdAt"] } } } },
        ],
      },
    },
  ]);

  const averageMs = result.resolution[0]?.averageMs;

  return {
    total: result.total[0]?.count ?? 0,
    byStatus: countsFor(STATUSES, result.byStatus),
    bySeverity: countsFor(SEVERITIES, result.bySeverity),
    // null for an empty facet or a null average (Math.round(null) would be 0).
    // Math.round rounds halves up; MongoDB's $round would round 1500.5 to 1500.
    averageResolutionMs: averageMs == null ? null : Math.round(averageMs),
  };
}
