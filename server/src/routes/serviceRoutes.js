import { Router } from "express";
import { list, create } from "../controllers/serviceController.js";
import { validate } from "../middleware/validate.js";
import { requireAuth } from "../middleware/auth.js";
import { createServiceSchema } from "../validators/serviceValidators.js";

const router = Router();

// Every service route needs login, including any added later
router.use(requireAuth);

router.get("/", list);
router.post("/", validate(createServiceSchema), create);

export default router;
