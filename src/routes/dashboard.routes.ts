import { Router } from "express";
import { DashboardController } from "../controllers/dashboard.controller";
import { authMiddleware, requireSuperAdmin } from "../middleware/auth";

const router = Router();

router.get(
  "/admin",
  authMiddleware,
  DashboardController.getAdminStats
);

router.get(
  "/super-admin",
  authMiddleware,
  requireSuperAdmin,
  DashboardController.getSuperAdminStats
);

export default router;
