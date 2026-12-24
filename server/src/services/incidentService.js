import { Incident } from "../models/Incident.js";
import { Service } from "../models/Service.js";
import { httpError } from "../utils/httpError.js";

const LIST_SORT = { createdAt: -1, _id: -1 };

// Only names are ever loaded for related documents, so user emails can't leak
const NAME_ONLY = "name";
const populateService = { path: "service", select: NAME_ONLY };
const populateCreatedBy = { path: "createdBy", select: NAME_ONLY };
const populateTimelineUser = { path: "timeline.user", select: NAME_ONLY };

// { id, name } for a populated reference; null if the referenced document is gone
function toRef(doc) {
  return doc ? { id: String(doc._id), name: doc.name } : null;
}

// Every incident response is built here, so the exposed fields are listed in one place
function toIncidentResponse(doc, { withTimeline }) {
  const incident = {
    id: String(doc._id),
    title: doc.title,
    description: doc.description,
    service: toRef(doc.service),
    severity: doc.severity,
    status: doc.status,
    createdBy: toRef(doc.createdBy),
    resolvedAt: doc.resolvedAt ?? null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
  if (withTimeline) {
    incident.timeline = doc.timeline.map((entry) => ({
      type: entry.type,
      message: entry.message,
      user: toRef(entry.user),
      at: entry.at,
    }));
  }
  return incident;
}

export async function createIncident({ title, description, service, severity }, userId) {
  if (!(await Service.exists({ _id: service }))) {
    throw httpError(400, "Validation failed", [{ path: "service", message: "Service does not exist" }]);
  }

  const incident = await Incident.create({
    title,
    description,
    service,
    severity,
    status: "open",
    createdBy: userId,
    timeline: [{ type: "created", message: "Incident created", user: userId }],
  });

  return getIncident(incident._id);
}

export async function listIncidents({ status, severity, service, page, limit }) {
  const filter = {};
  if (status) filter.status = status;
  if (severity) filter.severity = severity;
  if (service) filter.service = service;

  const [docs, total] = await Promise.all([
    Incident.find(filter)
      .select("-timeline")
      .sort(LIST_SORT)
      .skip((page - 1) * limit)
      .limit(limit)
      .populate(populateService)
      .populate(populateCreatedBy)
      .lean(),
    Incident.countDocuments(filter),
  ]);

  return {
    incidents: docs.map((doc) => toIncidentResponse(doc, { withTimeline: false })),
    page,
    limit,
    total,
  };
}

export async function getIncident(id) {
  const doc = await Incident.findById(id)
    .populate(populateService)
    .populate(populateCreatedBy)
    .populate(populateTimelineUser)
    .lean();
  if (!doc) throw httpError(404, "Incident not found");
  return toIncidentResponse(doc, { withTimeline: true });
}
