import { Request, Response } from "express";
import { AuthRequest } from "../middleware/auth";
import { prisma } from "../lib/prisma";
import { CandidateFormService } from "../services/candidateForm.service";

export class CandidateFormController {
  static async sendForm(req: AuthRequest, res: Response): Promise<void> {
    try {
      const applicationId = String(req.params.applicationId);

      if (req.user?.role !== "SUPER_ADMIN") {
        const application = await prisma.application.findUnique({
          where: { id: applicationId },
          include: { Job: { select: { adminId: true } } },
        });

        if (!application) {
          res.status(404).json({
            success: false,
            message: "Data lamaran tidak ditemukan",
          });
          return;
        }

        if (application.Job?.adminId !== req.user?.id) {
          res.status(403).json({
            success: false,
            message: "Anda tidak memiliki akses untuk mengirim formulir ke kandidat ini",
          });
          return;
        }
      }

      const result = await CandidateFormService.sendForm(applicationId);

      res.status(200).json({
        success: true,
        message: result.emailSent
          ? "Link Form Data Pelamar berhasil dikirim ke email kandidat via SMTP"
          : "Form Data Pelamar berhasil dibuat, namun gagal mengirim email via SMTP",
        data: result.form,
        emailSent: result.emailSent,
      });
    } catch (error: any) {
      console.error("Send candidate form error:", error);
      res.status(error.status || 500).json({
        success: false,
        message: error.message || "Gagal mengirim formulir data pelamar",
      });
    }
  }

  static async getAdminResponse(req: AuthRequest, res: Response): Promise<void> {
    try {
      const applicationId = String(req.params.applicationId);

      if (req.user?.role !== "SUPER_ADMIN") {
        const application = await prisma.application.findUnique({
          where: { id: applicationId },
          include: { Job: { select: { adminId: true } } },
        });

        if (!application) {
          res.status(404).json({
            success: false,
            message: "Data lamaran tidak ditemukan",
          });
          return;
        }

        if (application.Job?.adminId !== req.user?.id) {
          res.status(403).json({
            success: false,
            message: "Anda tidak memiliki akses untuk melihat respon formulir ini",
          });
          return;
        }
      }

      const form = await CandidateFormService.getAdminResponse(applicationId);

      res.json({
        success: true,
        data: form,
      });
    } catch (error: any) {
      console.error("Get candidate form response error:", error);
      res.status(error.status || 500).json({
        success: false,
        message: error.message || "Gagal mengambil respon formulir pelamar",
      });
    }
  }

  static async getFormFile(req: AuthRequest, res: Response): Promise<void> {
    try {
      const formId = String(req.params.formId);
      const fileTypeParam = String(req.params.type);

      if (fileTypeParam !== "sma" && fileTypeParam !== "univ") {
        res.status(400).json({
          success: false,
          message: "Tipe dokumen tidak valid",
        });
        return;
      }

      if (req.user?.role !== "SUPER_ADMIN") {
        const form = await prisma.candidateForm.findUnique({
          where: { id: formId },
          include: {
            Application: {
              include: { Job: { select: { adminId: true } } },
            },
          },
        });

        if (!form) {
          res.status(404).json({
            success: false,
            message: "Data formulir tidak ditemukan",
          });
          return;
        }

        if (form.Application?.Job?.adminId !== req.user?.id) {
          res.status(403).json({
            success: false,
            message: "Anda tidak memiliki akses untuk mengunduh berkas ini",
          });
          return;
        }
      }

      const file = await CandidateFormService.getFormFile(formId, fileTypeParam);
      if (Buffer.byteLength(file.data) > 4 * 1024 * 1024) {
        res.status(413).json({ success: false, message: "File terlalu besar untuk dikirim" });
        return;
      }
      const disposition = req.query.download === "1" ? "attachment" : "inline";

      res.setHeader("Content-Type", file.mimeType);
      res.setHeader(
        "Content-Disposition",
        `${disposition}; filename="${encodeURIComponent(file.fileName)}"`
      );
      res.setHeader("Content-Length", String(Buffer.byteLength(file.data)));
      res.end(file.data);
    } catch (error: any) {
      console.error("Get candidate form file error:", error);
      res.status(error.status || 500).json({
        success: false,
        message: error.message || "Gagal mengambil berkas formulir",
      });
    }
  }

  static async getPublic(req: Request, res: Response): Promise<void> {
    try {
      const formId = String(req.params.formId);
      const data = await CandidateFormService.getPublicForm(formId);

      res.json({
        success: true,
        data,
      });
    } catch (error: any) {
      console.error("Get public candidate form error:", error);
      res.status(error.status || 500).json({
        success: false,
        message: error.message || "Gagal memuat formulir pelamar",
      });
    }
  }

  static async respondDecision(req: Request, res: Response): Promise<void> {
    try {
      const formId = String(req.params.formId);
      const { willContinue, declineReason } = req.body;

      const result = await CandidateFormService.respondDecision(formId, {
        willContinue,
        declineReason,
      });

      res.json({
        success: true,
        message: result.message,
        data: result,
      });
    } catch (error: any) {
      console.error("Respond decision candidate form error:", error);
      res.status(error.status || 500).json({
        success: false,
        message: error.message || "Gagal menyimpan konfirmasi pelamar",
      });
    }
  }

  static async submitPublic(req: Request, res: Response): Promise<void> {
    try {
      const formId = String(req.params.formId);
      const filesMap = (req.files || {}) as {
        ijazahSma?: Express.Multer.File[];
        ijazahUniv?: Express.Multer.File[];
      };

      const data = await CandidateFormService.submitPublicForm(
        formId,
        req.body.formData,
        {
          ijazahSma: filesMap.ijazahSma?.[0],
          ijazahUniv: filesMap.ijazahUniv?.[0],
        }
      );

      res.json({
        success: true,
        message: "Form Data Pelamar berhasil dikirim",
        data,
      });
    } catch (error: any) {
      console.error("Submit public candidate form error:", error);
      res.status(error.status || 500).json({
        success: false,
        message: error.message || "Gagal menyimpan data formulir pelamar",
      });
    }
  }
}
