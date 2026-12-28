import { Router } from "express";
import { ExportController } from "../controllers/export.controller";
import { authMiddleware } from "../middleware/auth";

const router = Router();

router.get("/applications/:jobId", authMiddleware, ExportController.exportApplicants);

export default router;
