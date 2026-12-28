import { Router } from "express";
import { JobsController } from "../controllers/jobs.controller";
import { authMiddleware, optionalAuthMiddleware } from "../middleware/auth";

const router = Router();

router.get("/", optionalAuthMiddleware, JobsController.getAll);
router.get("/:slugOrId", JobsController.getDetail);
router.post("/", authMiddleware, JobsController.create);
router.patch("/:id", authMiddleware, JobsController.update);
router.delete("/:id", authMiddleware, JobsController.delete);

export default router;
