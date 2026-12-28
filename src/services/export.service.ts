import ExcelJS from "exceljs";
import { prisma } from "../lib/prisma";
import { cvMetadataSelect } from "../lib/prismaSelects";

export class ExportService {
  static async exportApplicantsToExcel(jobId: string) {
    const job = await prisma.job.findUnique({
      where: { id: jobId },
    });

    if (!job) {
      throw { status: 404, message: "Data lowongan pekerjaan tidak ditemukan" };
    }

    const applications = await prisma.application.findMany({
      where: { jobId },
      orderBy: { appliedAt: "desc" },
      take: 200,
      include: {
        CV: { select: cvMetadataSelect },
        Interview: true,
        InterviewResult: true,
      },
    });

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "ATS PT. 4net Prima Solusi";
    workbook.created = new Date();

    const worksheet = workbook.addWorksheet("Data Pelamar");

    worksheet.columns = [
      { header: "No", key: "no", width: 6 },
      { header: "Nama Lengkap", key: "name", width: 26 },
      { header: "Email", key: "email", width: 28 },
      { header: "No. HP / WhatsApp", key: "phone", width: 18 },
      { header: "Lokasi Domisili", key: "location", width: 18 },
      { header: "Skor Kecocokan (%)", key: "matchScore", width: 18 },
      { header: "Status Pipeline", key: "status", width: 20 },
      { header: "Pengalaman (Tahun)", key: "experienceYears", width: 18 },
      { header: "Posisi Kerja Terakhir", key: "lastJob", width: 24 },
      { header: "Jenjang Pendidikan", key: "educationLevel", width: 18 },
      { header: "Status Pendidikan", key: "educationStatus", width: 18 },
      { header: "Institusi Pendidikan", key: "educationInstitution", width: 26 },
      { header: "Keahlian / Skills", key: "skills", width: 35 },
      { header: "Tanggal Melamar", key: "appliedAt", width: 20 },
      { header: "Status Interview", key: "interviewStatus", width: 18 },
      { header: "Tanggal Interview", key: "interviewDate", width: 22 },
      { header: "Link Meet", key: "meetLink", width: 30 },
      { header: "Skill English (/10)", key: "englishSkill", width: 18 },
      { header: "Skill Speaking (/10)", key: "speakingSkill", width: 18 },
      { header: "Skill Teknis (/10)", key: "technicalSkill", width: 18 },
      { header: "Catatan Interviewer", key: "interviewNotes", width: 35 },
    ];

    const headerRow = worksheet.getRow(1);
    headerRow.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
    headerRow.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF1E3A8A" },
    };
    headerRow.alignment = { vertical: "middle", horizontal: "center" };
    headerRow.height = 28;

    applications.forEach((app, index) => {
      const cv = app.CV;
      const interview = app.Interview;
      const result = app.InterviewResult;

      const skillsStr = Array.isArray(cv?.skills) ? cv?.skills.join(", ") : "";

      const appliedFormatted = new Date(app.appliedAt).toLocaleString("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });

      const interviewDateFormatted = interview?.interviewDate
        ? new Date(interview.interviewDate).toLocaleString("id-ID", {
            day: "numeric",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          })
        : "-";

      const row = worksheet.addRow({
        no: index + 1,
        name: cv?.name || "Pelamar",
        email: cv?.email || "-",
        phone: cv?.phone || "-",
        location: cv?.location || "-",
        matchScore: cv?.matchScore ?? "-",
        status: app.status,
        experienceYears: cv?.relevantExperienceYears ?? 0,
        lastJob: cv?.lastRelevantJob || "-",
        educationLevel: cv?.educationLevel || "-",
        educationStatus: cv?.educationStatus || "-",
        educationInstitution: cv?.educationInstitution || "-",
        skills: skillsStr,
        appliedAt: appliedFormatted,
        interviewStatus: interview?.status || "-",
        interviewDate: interviewDateFormatted,
        meetLink: interview?.meetLink || "-",
        englishSkill: result?.englishSkill ?? "-",
        speakingSkill: result?.speakingSkill ?? "-",
        technicalSkill: result?.technicalSkill ?? "-",
        interviewNotes: result?.notes || "-",
      });

      if (index % 2 === 1) {
        row.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FFF8FAFC" },
        };
      }

      row.font = { size: 9 };
      row.alignment = { vertical: "middle" };
    });

    const buffer = await workbook.xlsx.writeBuffer();
    return {
      buffer,
      jobTitle: job.title,
    };
  }
}
