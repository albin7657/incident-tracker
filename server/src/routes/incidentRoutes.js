import { Router } from "express";
import { create, list, get, updateStatus, addNote } from "../controllers/incidentController.js";
import { validate } from "../middleware/validate.js";
import { validateObjectId } from "../middleware/validateObjectId.js";
import { requireAuth } from "../middleware/auth.js";
import {
  createIncidentSchema,
  listIncidentsQuerySchema,
  changeStatusSchema,
  addNoteSchema,
} from "../validators/incidentValidators.js";

const router = Router();

const validIncidentId = validateObjectId("id", "Invalid incident ID");

// Every incident route needs login, including any added later
router.use(requireAuth);

router.get("/", validate(listIncidentsQuerySchema, "query"), list);
router.post("/", validate(createIncidentSchema), create);
router.get("/:id", validIncidentId, get);
router.patch("/:id/status", validIncidentId, validate(changeStatusSchema), updateStatus);
router.post("/:id/notes", validIncidentId, validate(addNoteSchema), addNote);

export default router;
