import mongoose from "mongoose";

export const SEVERITIES = Object.freeze(["low", "medium", "high", "critical"]);
export const STATUSES = Object.freeze(["open", "investigating", "resolved"]);
export const TIMELINE_TYPES = Object.freeze(["created", "status_change", "note"]);

const { ObjectId } = mongoose.Schema.Types;

const timelineEntrySchema = new mongoose.Schema(
  {
    type: { type: String, enum: TIMELINE_TYPES, required: true },
    message: { type: String, required: true },
    user: { type: ObjectId, ref: "User", required: true },
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

const incidentSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, minlength: 5, maxlength: 120 },
    description: { type: String, required: true, trim: true, maxlength: 2000 },
    service: { type: ObjectId, ref: "Service", required: true },
    severity: { type: String, enum: SEVERITIES, required: true },
    status: { type: String, enum: STATUSES, default: "open" },
    createdBy: { type: ObjectId, ref: "User", required: true },
    resolvedAt: { type: Date, default: null },
    timeline: { type: [timelineEntrySchema], default: [] },
  },
  { timestamps: true }
);

// The list always sorts newest first with _id as the tie-breaker, so every
// index ends with that sort: one per filter, plus one for no filter.
const LIST_SORT = { createdAt: -1, _id: -1 };
incidentSchema.index(LIST_SORT);
incidentSchema.index({ status: 1, ...LIST_SORT });
incidentSchema.index({ severity: 1, ...LIST_SORT });
incidentSchema.index({ service: 1, ...LIST_SORT });

export const Incident = mongoose.model("Incident", incidentSchema);
