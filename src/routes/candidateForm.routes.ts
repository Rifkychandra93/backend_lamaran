import { Router } from "express";
import multer from "multer";
import { CandidateFormController } from "../controllers/candidateForm.controller";
import { authMiddleware } from "../middleware/auth";

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowedMimeTypes = [
      "application/pdf",
      "image/jpeg",
      "image/jpg",
      "image/png",
    ];
    const lowerName = file.originalname.toLowerCase();
    const isAllowedExt =
      lowerName.endsWith(".pdf") ||
      lowerName.endsWith(".jpg") ||
      lowerName.endsWith(".jpeg") ||
      lowerName.endsWith(".png");

    if (allowedMimeTypes.includes(file.mimetype) || isAllowedExt) {
      cb(null, true);
    } else {
      cb(new Error("Format file ijazah harus berupa PDF, JPG, atau PNG"));
    }
  },
});

router.post("/:applicationId/send", authMiddleware, CandidateFormController.sendForm);
router.get("/:applicationId/response", authMiddleware, CandidateFormController.getAdminResponse);
router.get("/file/:formId/:type", authMiddleware, CandidateFormController.getFormFile);

router.get("/public/:formId", CandidateFormController.getPublic);
router.post("/public/:formId/decision", CandidateFormController.respondDecision);
router.post(
  "/public/:formId/submit",
  upload.fields([
    { name: "ijazahSma", maxCount: 1 },
    { name: "ijazahUniv", maxCount: 1 },
  ]),
  CandidateFormController.submitPublic
);

export default router;
