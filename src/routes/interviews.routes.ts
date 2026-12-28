import { Router } from "express";
import { InterviewsController } from "../controllers/interviews.controller";
import { authMiddleware } from "../middleware/auth";

const router = Router();

router.get("/", authMiddleware, InterviewsController.getAll);
router.post("/:applicationId", authMiddleware, InterviewsController.schedule);
router.put("/:id", authMiddleware, InterviewsController.update);
router.delete("/:id", authMiddleware, InterviewsController.deleteInterview);
router.post("/:applicationId/result", authMiddleware, InterviewsController.saveResult);

router.get("/public/:id", InterviewsController.getPublic);
router.post("/public/respond/:id", InterviewsController.respondPublic);

export default router;
