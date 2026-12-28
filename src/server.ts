import "dotenv/config";
import express, { Request, Response, NextFunction } from "express";
import cors from "cors";
import path from "path";
import multer from "multer";
import { prisma } from "./lib/prisma";

import authRoutes from "./routes/auth.routes";
import jobsRoutes from "./routes/jobs.routes";
import applicationsRoutes from "./routes/applications.routes";
import interviewsRoutes from "./routes/interviews.routes";
import exportRoutes from "./routes/export.routes";
import dashboardRoutes from "./routes/dashboard.routes";
import candidateFormRoutes from "./routes/candidateForm.routes";
import {
  startInterviewReminderScheduler,
  processPendingInterviewReminders,
} from "./lib/interviewReminder";

const app = express();
const PORT = process.env.PORT || 5000;

app.use(
  cors({
    origin: true,
    credentials: true,
  })
);
app.use(express.json({ limit: "15mb" }));
app.use(express.urlencoded({ extended: true, limit: "15mb" }));

app.get(
  ["/api/uploads/download/:filename", "/uploads/download/:filename", "/api/cv/:filename/download"],
  async (req: Request, res: Response): Promise<void> => {
    try {
      const filename = path.basename(String(req.params.filename));

      const cv = await prisma.cV.findFirst({
        where: {
          OR: [
            { fileUrl: { contains: filename } },
            { id: filename },
            { id: filename.replace(/\.pdf$/i, "") },
            { fileName: filename },
          ],
        },
      });

      if (!cv) {
        res.status(404).json({ success: false, message: "File CV tidak ditemukan di database" });
        return;
      }

      const data = cv.fileData;
      const downloadName = cv.fileName;

      if (!data) {
        res.status(404).json({ success: false, message: "Data berkas CV kosong di database" });
        return;
      }

      res.setHeader("Content-Type", cv.fileMimeType || "application/pdf");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${encodeURIComponent(downloadName)}"`
      );
      res.setHeader("Content-Length", String(Buffer.byteLength(data)));
      res.end(data);
    } catch (error) {
      console.error("Download CV error:", error);
      res.status(500).json({ success: false, message: "Gagal mengunduh file CV dari database" });
    }
  }
);

app.get(
  ["/api/uploads/:filename", "/uploads/:filename", "/api/cv/:filename"],
  async (req: Request, res: Response): Promise<void> => {
    try {
      const filename = path.basename(String(req.params.filename));

      const cv = await prisma.cV.findFirst({
        where: {
          OR: [
            { fileUrl: { contains: filename } },
            { id: filename },
            { id: filename.replace(/\.pdf$/i, "") },
            { fileName: filename },
          ],
        },
      });

      if (!cv) {
        res.status(404).json({ success: false, message: "File CV tidak ditemukan di database" });
        return;
      }

      const data = cv.fileData;
      const displayName = cv.fileName;

      if (!data) {
        res.status(404).json({ success: false, message: "Data berkas CV kosong di database" });
        return;
      }

      res.setHeader("Content-Type", cv.fileMimeType || "application/pdf");
      res.setHeader(
        "Content-Disposition",
        `inline; filename="${encodeURIComponent(displayName)}"`
      );
      res.setHeader("Content-Length", String(Buffer.byteLength(data)));
      res.end(data);
    } catch (error) {
      console.error("View CV error:", error);
      res.status(500).json({ success: false, message: "Gagal memuat berkas CV dari database" });
    }
  }
);

app.get("/api/health", (req: Request, res: Response) => {
  res.json({
    status: "healthy",
    timestamp: new Date().toISOString(),
    service: "Web Lamaran Kerja API",
    storage: "PostgreSQL Database (Direct Blob Storage)",
  });
});

app.get("/api/cron/interview-reminder", async (req: Request, res: Response): Promise<void> => {
  if (req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  await processPendingInterviewReminders();
  res.json({ ok: true });
});

app.use("/api/auth", authRoutes);
app.use("/api/jobs", jobsRoutes);
app.use("/api/applications", applicationsRoutes);
app.use("/api/interviews", interviewsRoutes);
app.use("/api/export", exportRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/candidate-forms", candidateFormRoutes);

app.use((err: any, req: Request, res: Response, next: NextFunction): void => {
  if (err instanceof multer.MulterError) {
    if (err.code === "LIMIT_FILE_SIZE") {
      res.status(413).json({ success: false, message: "File terlalu besar (maks 4 MB)" });
      return;
    }
    res.status(400).json({ success: false, message: err.message });
    return;
  }
  if (err?.message?.includes("Format file")) {
    res.status(400).json({ success: false, message: err.message });
    return;
  }
  next(err);
});

app.use((req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    message: `Route ${req.method} ${req.originalUrl} tidak ditemukan`,
  });
});

app.use((err: any, req: Request, res: Response, next: NextFunction) => {
  console.error("Unhandled API Error:", err);
  res.status(err.status || 500).json({
    success: false,
    message: err.message || "Terjadi kesalahan internal pada server",
  });
});

if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`Backend Server running on port ${PORT}`);
    startInterviewReminderScheduler();
  });
}

export default app;
