import { Request, Response } from "express";
import { InterviewsService } from "../services/interviews.service";
import { AuthRequest } from "../middleware/auth";
import { prisma } from "../lib/prisma";
import { logAudit, getClientIp } from "../lib/audit";

export class InterviewsController {
  static async getAll(req: AuthRequest, res: Response): Promise<void> {
    try {
      const adminId =
        req.user?.role === "SUPER_ADMIN" ? undefined : req.user?.id;
      const interviews = await InterviewsService.getAllInterviews(adminId);
      res.json({
        success: true,
        data: interviews,
      });
    } catch (error: any) {
      console.error("Fetch interviews error:", error);
      res.status(error.status || 500).json({
        success: false,
        message: error.message || "Gagal mengambil data interview",
      });
    }
  }

  static async schedule(req: AuthRequest, res: Response): Promise<void> {
    try {
      const applicationId = String(req.params.applicationId);
      const { interviewDate, meetLink, stage, additionalEmails } = req.body;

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
            message: "Anda tidak memiliki akses untuk menjadwalkan wawancara ini",
          });
          return;
        }
      }

      const interview = await InterviewsService.scheduleInterview(applicationId, {
        interviewDate,
        meetLink,
        stage,
        additionalEmails,
      });

      if (req.user) {
        await logAudit({
          adminId: req.user.id,
          adminName: req.user.name,
          adminEmail: req.user.email,
          adminRole: req.user.role,
          action: "SCHEDULE_INTERVIEW",
          targetType: "INTERVIEW",
          targetName: interview.id,
          details: `Menjadwalkan ${interview.stage || "INTERVIEW_1"} untuk lamaran ${applicationId}`,
          ipAddress: getClientIp(req),
        });
      }

      res.status(201).json({
        success: true,
        message: "Undangan interview berhasil disimpan dan email telah dikirim",
        data: interview,
      });
    } catch (error: any) {
      console.error("Schedule interview error:", error);
      res.status(error.status || 500).json({
        success: false,
        message: error.message || "Gagal menjadwalkan interview",
      });
    }
  }

  static async update(req: AuthRequest, res: Response): Promise<void> {
    try {
      const id = String(req.params.id);
      const { interviewDate, meetLink, resendEmail, stage, additionalEmails } =
        req.body;

      if (req.user?.role !== "SUPER_ADMIN") {
        const interview = await prisma.interview.findUnique({
          where: { id },
          include: {
            Application: {
              include: { Job: { select: { adminId: true } } },
            },
          },
        });

        if (!interview) {
          res.status(404).json({
            success: false,
            message: "Jadwal wawancara tidak ditemukan",
          });
          return;
        }

        if (interview.Application?.Job?.adminId !== req.user?.id) {
          res.status(403).json({
            success: false,
            message: "Anda tidak memiliki akses untuk mengubah jadwal wawancara ini",
          });
          return;
        }
      }

      const updated = await InterviewsService.updateInterview(id, {
        interviewDate,
        meetLink,
        resendEmail,
        stage,
        additionalEmails,
      });

      res.json({
        success: true,
        message: "Jadwal interview berhasil diperbarui",
        data: updated,
      });
    } catch (error: any) {
      console.error("Update interview error:", error);
      res.status(error.status || 500).json({
        success: false,
        message: error.message || "Gagal memperbarui jadwal interview",
      });
    }
  }

  static async deleteInterview(req: AuthRequest, res: Response): Promise<void> {
    try {
      const id = String(req.params.id);

      if (req.user?.role !== "SUPER_ADMIN") {
        const interview = await prisma.interview.findUnique({
          where: { id },
          include: {
            Application: {
              include: { Job: { select: { adminId: true } } },
            },
          },
        });

        if (!interview) {
          res.status(404).json({
            success: false,
            message: "Jadwal wawancara tidak ditemukan",
          });
          return;
        }

        if (interview.Application?.Job?.adminId !== req.user?.id) {
          res.status(403).json({
            success: false,
            message: "Anda tidak memiliki akses untuk menghapus jadwal wawancara ini",
          });
          return;
        }
      }

      const result = await InterviewsService.deleteInterview(id);

      res.json({
        success: true,
        message: result.message,
      });
    } catch (error: any) {
      console.error("Delete interview error:", error);
      res.status(error.status || 500).json({
        success: false,
        message: error.message || "Gagal menghapus jadwal interview",
      });
    }
  }

  static async saveResult(req: AuthRequest, res: Response): Promise<void> {
    try {
      const applicationId = String(req.params.applicationId);
      const { englishSkill, speakingSkill, technicalSkill, notes, stage } =
        req.body;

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
            message: "Anda tidak memiliki akses untuk menyimpan penilaian ini",
          });
          return;
        }
      }

      const result = await InterviewsService.saveResult(applicationId, {
        englishSkill,
        speakingSkill,
        technicalSkill,
        notes,
        stage,
      });

      res.json({
        success: true,
        message: "Penilaian interview berhasil disimpan",
        data: result,
      });
    } catch (error: any) {
      console.error("Save interview result error:", error);
      res.status(error.status || 500).json({
        success: false,
        message: error.message || "Gagal menyimpan hasil penilaian interview",
      });
    }
  }

  static async getPublic(req: Request, res: Response): Promise<void> {
    try {
      const id = String(req.params.id);
      const data = await InterviewsService.getPublicInterview(id);

      res.json({
        success: true,
        data,
      });
    } catch (error: any) {
      console.error("Public get interview error:", error);
      res.status(error.status || 500).json({
        success: false,
        message: error.message || "Gagal memuat detail wawancara",
      });
    }
  }

  static async respondPublic(req: Request, res: Response): Promise<void> {
    try {
      const id = String(req.params.id);
      const {
        responseType,
        declineReason,
        rescheduleStartDate,
        rescheduleEndDate,
        reschedulePreferredTime,
        rescheduleNote,
      } = req.body;

      const result = await InterviewsService.respondPublicInterview(id, {
        responseType,
        declineReason,
        rescheduleStartDate,
        rescheduleEndDate,
        reschedulePreferredTime,
        rescheduleNote,
      });

      res.json({
        success: true,
        message: result.message,
      });
    } catch (error: any) {
      console.error("Public interview respond error:", error);
      res.status(error.status || 500).json({
        success: false,
        message: error.message || "Gagal menyimpan respon wawancara",
      });
    }
  }
}
