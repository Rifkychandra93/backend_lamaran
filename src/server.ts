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
  triggerInterviewReminderIfDue,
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

async function serveCvFile(
  req: Request,
  res: Response,
  disposition: "inline" | "attachment"
): Promise<void> {
  try {
    const filename = path.basename(String(req.params.filename));

    const cvMeta = await prisma.cV.findFirst({
      where: {
        OR: [
          { fileName: filename },
          { fileUrl: `/uploads/${filename}` },
          { id: filename },
          { id: filename.replace(/\.pdf$/i, "") },
        ],
      },
      select: { id: true, fileName: true, fileMimeType: true },
    });

    if (!cvMeta) {
      res.status(404).json({ success: false, message: "File CV tidak ditemukan di database" });
      return;
    }

    const cvFile = await prisma.cV.findUnique({
      where: { id: cvMeta.id },
      select: { fileData: true },
    });

    if (!cvFile?.fileData) {
      res.status(404).json({ success: false, message: "Data berkas CV kosong di database" });
      return;
    }

    const buf = Buffer.from(cvFile.fileData);
    res.setHeader("Content-Type", cvMeta.fileMimeType || "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `${disposition}; filename="${encodeURIComponent(cvMeta.fileName)}"`
    );
    res.setHeader("Content-Length", String(buf.length));
    res.end(buf);
  } catch (error) {
    console.error(`${disposition === "attachment" ? "Download" : "View"} CV error:`, error);
    res.status(500).json({
      success: false,
      message:
        disposition === "attachment"
          ? "Gagal mengunduh file CV dari database"
          : "Gagal memuat berkas CV dari database",
    });
  }
}

app.get(
  ["/api/uploads/download/:filename", "/uploads/download/:filename", "/api/cv/:filename/download"],
  async (req: Request, res: Response): Promise<void> => {
    await serveCvFile(req, res, "attachment");
  }
);

app.get(
  ["/api/uploads/:filename", "/uploads/:filename", "/api/cv/:filename"],
  async (req: Request, res: Response): Promise<void> => {
    await serveCvFile(req, res, "inline");
  }
);

app.get("/api/health", async (req: Request, res: Response) => {
  if (process.env.VERCEL) {
    await triggerInterviewReminderIfDue().catch((err) =>
      console.error("Health reminder check error:", err)
    );
  }
  res.json({
    status: "healthy",
    timestamp: new Date().toISOString(),
    service: "Web Lamaran Kerja API",
    storage: "PostgreSQL Database (Direct Blob Storage)",
  });
});

app.get("/api/cron/interview-reminder", async (req: Request, res: Response): Promise<void> => {
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret) {
    const authHeader = req.headers.authorization;
    const querySecret = typeof req.query.secret === "string" ? req.query.secret : "";
    if (authHeader !== `Bearer ${cronSecret}` && querySecret !== cronSecret) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
  }
  await processPendingInterviewReminders();
  res.json({ ok: true });
});

if (process.env.VERCEL) {
  app.use(["/api/interviews", "/api/dashboard", "/api/applications"], async (req, res, next) => {
    try {
      await triggerInterviewReminderIfDue();
    } catch (err) {
      console.error("Opportunistic reminder check error:", err);
    }
    next();
  });
}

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
