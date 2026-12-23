import * as serviceService from "../services/serviceService.js";

export async function list(req, res) {
  res.json({ services: await serviceService.listServices() });
}

export async function create(req, res) {
  res.status(201).json({ service: await serviceService.createService(req.body) });
}
