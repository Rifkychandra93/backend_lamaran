import { Response } from "express";
import { ExportService } from "../services/export.service";
import { AuthRequest } from "../middleware/auth";
import { prisma } from "../lib/prisma";

export class ExportController {
  static async exportApplicants(req: AuthRequest, res: Response): Promise<void> {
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
            message: "Data lowongan pekerjaan tidak ditemukan",
          });
          return;
        }

        if (job.adminId !== req.user?.id) {
          res.status(403).json({
            success: false,
            message: "Anda tidak memiliki izin untuk mengekspor data lowongan ini",
          });
          return;
        }
      }

      const { buffer, jobTitle } = await ExportService.exportApplicantsToExcel(jobId);

      if (Buffer.byteLength(buffer) > 4 * 1024 * 1024) {
        res.status(413).json({ success: false, message: "Hasil export terlalu besar" });
        return;
      }

      const sanitizedJobTitle = jobTitle.replace(/[^a-zA-Z0-9]/g, "-").toLowerCase();
      res.setHeader(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      );
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="data-kandidat-${sanitizedJobTitle}.xlsx"`
      );

      res.send(buffer);
    } catch (error: any) {
      console.error("Export Excel error:", error);
      res.status(error.status || 500).json({
        success: false,
        message: error.message || "Gagal mengekspor data pelamar ke file Excel",
      });
    }
  }
}
