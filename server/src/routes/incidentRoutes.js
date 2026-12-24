import { Router } from "express";
import { create, list, get } from "../controllers/incidentController.js";
import { validate } from "../middleware/validate.js";
import { validateObjectId } from "../middleware/validateObjectId.js";
import { requireAuth } from "../middleware/auth.js";
import { createIncidentSchema, listIncidentsQuerySchema } from "../validators/incidentValidators.js";

const router = Router();

// Every incident route needs login, including any added later
router.use(requireAuth);

router.get("/", validate(listIncidentsQuerySchema, "query"), list);
router.post("/", validate(createIncidentSchema), create);
router.get("/:id", validateObjectId("id", "Invalid incident ID"), get);

export default router;
