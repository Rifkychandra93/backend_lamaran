import { Router } from "express";
import { AuthController } from "../controllers/auth.controller";
import { authMiddleware, requireSuperAdmin } from "../middleware/auth";

const router = Router();

router.post("/login", AuthController.login);
router.get("/verify/:token", AuthController.verifyInviteToken);
router.post("/verify/:token", AuthController.activateAdmin);

router.get("/admins", authMiddleware, requireSuperAdmin, AuthController.getAdmins);
router.post("/invite", authMiddleware, requireSuperAdmin, AuthController.inviteAdmin);
router.delete("/admins/:id", authMiddleware, requireSuperAdmin, AuthController.deleteAdmin);

export default router;
