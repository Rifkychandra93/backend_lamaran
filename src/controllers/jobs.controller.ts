import { Request, Response } from "express";
import { JobsService } from "../services/jobs.service";
import { AuthRequest } from "../middleware/auth";
import { logAudit, getClientIp } from "../lib/audit";

export class JobsController {
  static async getAll(req: AuthRequest, res: Response): Promise<void> {
    try {
      const user = req.user;
      let jobs;

      if (user) {
        if (user.role === "SUPER_ADMIN") {
          jobs = await JobsService.getAllJobs();
        } else {
          jobs = await JobsService.getAllJobs({ adminId: user.id });
        }
      } else {
        jobs = await JobsService.getAllJobs({ isPublic: true });
      }

      res.json({
        success: true,
        data: jobs,
      });
    } catch (error: any) {
      console.error("Fetch jobs error:", error);
      res.status(error.status || 500).json({
        success: false,
        message: error.message || "Gagal mengambil data lowongan pekerjaan",
      });
    }
  }

  static async getDetail(req: Request, res: Response): Promise<void> {
    try {
      const slugOrId = String(req.params.slugOrId);
      const job = await JobsService.getJobBySlugOrId(slugOrId);

      res.json({
        success: true,
        data: job,
      });
    } catch (error: any) {
      res.status(error.status || 500).json({
        success: false,
        message: error.message || "Gagal mengambil detail lowongan pekerjaan",
      });
    }
  }

  static async create(req: AuthRequest, res: Response): Promise<void> {
    try {
      const { title, slug, description, requirements } = req.body;
      if (!req.user?.id) {
        res.status(401).json({
          success: false,
          message: "Otentikasi admin diperlukan untuk membuat lowongan",
        });
        return;
      }

      const job = await JobsService.createJob(
        title,
        slug,
        description,
        requirements,
        req.user.id
      );

      await logAudit({
        adminId: req.user.id,
        adminName: req.user.name,
        adminEmail: req.user.email,
        adminRole: req.user.role,
        action: "CREATE_JOB",
        targetType: "JOB",
        targetName: job.title,
        details: `Membuat lowongan "${job.title}"`,
        ipAddress: getClientIp(req),
      });

      res.status(201).json({
        success: true,
        message: "Lowongan pekerjaan baru berhasil dibuat",
        data: job,
      });
    } catch (error: any) {
      console.error("Create job error:", error);
      res.status(error.status || 500).json({
        success: false,
        message: error.message || "Gagal membuat lowongan pekerjaan baru",
      });
    }
  }

  static async update(req: AuthRequest, res: Response): Promise<void> {
    try {
      const id = String(req.params.id);
      const { isActive, title, description, requirements } = req.body;

      const updatedJob = await JobsService.updateJob(
        id,
        {
          isActive,
          title,
          description,
          requirements,
        },
        req.user
      );

      if (req.user) {
        await logAudit({
          adminId: req.user.id,
          adminName: req.user.name,
          adminEmail: req.user.email,
          adminRole: req.user.role,
          action: "UPDATE_JOB",
          targetType: "JOB",
          targetName: updatedJob.title,
          details: `Memperbarui lowongan "${updatedJob.title}"`,
          ipAddress: getClientIp(req),
        });
      }

      res.json({
        success: true,
        message: "Status lowongan berhasil diperbarui",
        data: updatedJob,
      });
    } catch (error: any) {
      console.error("Update job error:", error);
      res.status(error.status || 500).json({
        success: false,
        message: error.message || "Gagal memperbarui data lowongan pekerjaan",
      });
    }
  }

  static async delete(req: AuthRequest, res: Response): Promise<void> {
    try {
      const id = String(req.params.id);
      await JobsService.deleteJob(id, req.user);

      if (req.user) {
        await logAudit({
          adminId: req.user.id,
          adminName: req.user.name,
          adminEmail: req.user.email,
          adminRole: req.user.role,
          action: "DELETE_JOB",
          targetType: "JOB",
          targetName: id,
          details: `Menghapus lowongan (ID: ${id})`,
          ipAddress: getClientIp(req),
        });
      }

      res.json({
        success: true,
        message: "Lowongan pekerjaan berhasil dihapus",
      });
    } catch (error: any) {
      console.error("Delete job error:", error);
      res.status(error.status || 500).json({
        success: false,
        message: error.message || "Gagal menghapus lowongan pekerjaan",
      });
    }
  }
}
