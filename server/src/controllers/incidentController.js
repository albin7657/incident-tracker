import * as incidentService from "../services/incidentService.js";

export async function create(req, res) {
  res.status(201).json({ incident: await incidentService.createIncident(req.body, req.user.id) });
}

export async function list(req, res) {
  res.json(await incidentService.listIncidents(req.validatedQuery));
}

export async function get(req, res) {
  res.json({ incident: await incidentService.getIncident(req.params.id) });
}

export async function updateStatus(req, res) {
  res.json({ incident: await incidentService.changeStatus(req.params.id, req.body.status, req.user.id) });
}

export async function addNote(req, res) {
  res.status(201).json({ incident: await incidentService.addNote(req.params.id, req.body.message, req.user.id) });
}
