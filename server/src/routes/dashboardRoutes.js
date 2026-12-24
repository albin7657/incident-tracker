import { Router } from "express";
import { get } from "../controllers/dashboardController.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

// Every dashboard route needs login, including any added later
router.use(requireAuth);

router.get("/", get);

export default router;
