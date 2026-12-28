import { Router } from "express";
import multer from "multer";
import { ApplicationsController } from "../controllers/applications.controller";
import { authMiddleware } from "../middleware/auth";

const router = Router();

const storage = multer.memoryStorage();

const upload = multer({
  storage,
  limits: { fileSize: 4 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (
      file.mimetype === "application/pdf" ||
      file.originalname.toLowerCase().endsWith(".pdf")
    ) {
      cb(null, true);
    } else {
      cb(new Error("Format file harus berupa PDF"));
    }
  },
});

router.post("/:jobId", upload.single("cv"), ApplicationsController.submit);
router.get("/:jobId", authMiddleware, ApplicationsController.getByJobId);
router.patch("/:applicationId/status", authMiddleware, ApplicationsController.updateStatus);

export default router;
