import { Request, Response } from "express";
import { ApplicationsService } from "../services/applications.service";
import { AuthRequest } from "../middleware/auth";
import { prisma } from "../lib/prisma";
import { logAudit, getClientIp } from "../lib/audit";

export class ApplicationsController {
  static async submit(req: Request, res: Response): Promise<void> {
    try {
      const jobId = String(req.params.jobId);
      const file = req.file;

      if (!file) {
        res.status(400).json({
          success: false,
          message: "File CV dalam format PDF wajib dilampirkan",
        });
        return;
      }

      const application = await ApplicationsService.submitApplication(jobId, file);

      await logAudit({
        adminId: null,
        adminName: application.cv?.name || "Pelamar",
        adminEmail: application.cv?.email || "-",
        adminRole: "ADMIN",
        action: "PARSE_CV",
        targetType: "APPLICATION",
        targetName: application.cv?.name || application.cv?.fileName || application.id,
        details: `CV "${application.cv?.fileName || "-"}" diproses untuk lowongan ${application.job?.title || jobId}`,
        ipAddress: getClientIp(req),
      });

      res.status(201).json({
        success: true,
        message: "Lamaran berhasil dikirimkan dan CV berhasil dianalisis",
        data: application,
      });
    } catch (error: any) {
      console.error("Submit application error:", error);
      res.status(error.status || 500).json({
        success: false,
        message: error.message || "Gagal memproses pengiriman berkas lamaran",
      });
    }
  }

  static async getByJobId(req: AuthRequest, res: Response): Promise<void> {
    try {
      const jobId = String(req.params.jobId);

      if (req.user?.role !== "SUPER_ADMIN") {
        const job = await prisma.job.findUnique({
          where: { id: jobId },
          select: { adminId: true },
        });

        if (!job) {
          res.status(404).json({
            success: false,
            message: "Lowongan pekerjaan tidak ditemukan",
          });
          return;
        }

        if (job.adminId !== req.user?.id) {
          res.status(403).json({
            success: false,
            message: "Anda tidak memiliki akses ke lowongan pekerjaan ini",
          });
          return;
        }
      }

      const applications = await ApplicationsService.getApplicationsByJobId(jobId);

      res.json({
        success: true,
        data: applications,
      });
    } catch (error: any) {
      console.error("Fetch candidates error:", error);
      res.status(error.status || 500).json({
        success: false,
        message: error.message || "Gagal mengambil data pelamar",
      });
    }
  }

  static async updateStatus(req: AuthRequest, res: Response): Promise<void> {
    try {
      const applicationId = String(req.params.applicationId);
      const { status } = req.body;

      if (req.user?.role !== "SUPER_ADMIN") {
        const application = await prisma.application.findUnique({
          where: { id: applicationId },
          include: {
            Job: { select: { adminId: true } },
          },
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
            message: "Anda tidak memiliki akses untuk mengubah status lamaran ini",
          });
          return;
        }
      }

      const updated = await ApplicationsService.updateStatus(applicationId, status);

      if (req.user) {
        await logAudit({
          adminId: req.user.id,
          adminName: req.user.name,
          adminEmail: req.user.email,
          adminRole: req.user.role,
          action: "UPDATE_STATUS",
          targetType: "APPLICATION",
          targetName: updated.cv?.name || applicationId,
          details: `Mengubah status kandidat menjadi ${status}`,
          ipAddress: getClientIp(req),
        });
      }

      res.json({
        success: true,
        message: `Status kandidat berhasil diubah menjadi ${status}`,
        data: updated,
      });
    } catch (error: any) {
      console.error("Update status error:", error);
      res.status(error.status || 500).json({
        success: false,
        message: error.message || "Gagal memperbarui status kandidat",
      });
    }
  }
}
