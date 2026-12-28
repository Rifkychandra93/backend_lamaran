import crypto from "crypto";
import { prisma } from "../lib/prisma";
import {
  cvMetadataSelect,
  candidateFormMetadataSelect,
  jobMetadataSelect,
} from "../lib/prismaSelects";
import { parseResumeWithGemini } from "../lib/gemini";
import { sendAcceptanceEmail } from "../lib/mailer";
import { formatCandidateForm } from "./candidateForm.service";
import { ApplicationStatus } from "@prisma/client";

export function formatApplication(app: any) {
  return {
    id: app.id,
    jobId: app.jobId,
    status: app.status,
    appliedAt: app.appliedAt,
    updatedAt: app.updatedAt,
    cv: app.CV
      ? {
          id: app.CV.id,
          fileName: app.CV.fileName,
          fileUrl: app.CV.fileUrl,
          name: app.CV.name,
          email: app.CV.email,
          phone: app.CV.phone,
          location: app.CV.location,
          summary: app.CV.summary,
          skills: app.CV.skills,
          experience: app.CV.experience,
          education: app.CV.education,
          organizations: app.CV.organizations,
          certifications: app.CV.certifications,
          matchScore: app.CV.matchScore,
          matchAnalysis: app.CV.matchAnalysis,
          matchingSkills: app.CV.matchingSkills,
          missingSkills: app.CV.missingSkills,
          lastRelevantJob: app.CV.lastRelevantJob,
          relevantExperienceYears: app.CV.relevantExperienceYears,
          educationLevel: app.CV.educationLevel,
          educationStatus: app.CV.educationStatus,
          educationInstitution: app.CV.educationInstitution,
        }
      : null,
    interview: app.Interview
      ? {
          id: app.Interview.id,
          stage: app.Interview.stage,
          interviewDate: app.Interview.interviewDate,
          meetLink: app.Interview.meetLink,
          emailSent: app.Interview.emailSent,
          status: app.Interview.status,
          declineReason: app.Interview.declineReason,
          rescheduleStartDate: app.Interview.rescheduleStartDate,
          rescheduleEndDate: app.Interview.rescheduleEndDate,
          reschedulePreferredTime: app.Interview.reschedulePreferredTime,
          rescheduleNote: app.Interview.rescheduleNote,
        }
      : null,
    interviewResult: app.InterviewResult
      ? {
          id: app.InterviewResult.id,
          englishSkill: app.InterviewResult.englishSkill,
          speakingSkill: app.InterviewResult.speakingSkill,
          technicalSkill: app.InterviewResult.technicalSkill,
          notes: app.InterviewResult.notes,
          stage: app.InterviewResult.stage,
        }
      : null,
    candidateForm: app.CandidateForm
      ? formatCandidateForm(app.CandidateForm)
      : null,
    job: app.Job
      ? {
          id: app.Job.id,
          title: app.Job.title,
          slug: app.Job.slug,
          description: app.Job.description,
          requirements: app.Job.requirements,
          isActive: app.Job.isActive,
        }
      : undefined,
  };
}

export class ApplicationsService {
  static async submitApplication(jobId: string, file: Express.Multer.File) {
    if (!file) {
      throw { status: 400, message: "File CV dalam format PDF wajib dilampirkan" };
    }

    const job = await prisma.job.findUnique({
      where: { id: jobId },
    });

    if (!job) {
      throw { status: 404, message: "Posisi lowongan pekerjaan tidak ditemukan" };
    }

    if (!job.isActive) {
      throw {
        status: 400,
        message: "Pendaftaran untuk lowongan pekerjaan ini sudah ditutup",
      };
    }

    const applicationId = crypto.randomUUID();
    const cvId = crypto.randomUUID();
    const uniqueFileName = `${Date.now()}-${cvId.slice(0, 8)}.pdf`;
    const fileUrl = `/uploads/${uniqueFileName}`;
    if (!file.buffer || file.buffer.length === 0) {
      throw { status: 400, message: "File CV kosong atau tidak dapat dibaca" };
    }
    const fileBuffer = Buffer.from(file.buffer);

    let parsedData;
    try {
      parsedData = await parseResumeWithGemini(
        fileBuffer,
        job.title,
        job.requirements,
        job.description
      );
    } catch (parseError) {
      console.warn(
        "Resume parsing failed unexpectedly, saving application with minimal data:",
        parseError instanceof Error ? parseError.message : parseError
      );
      parsedData = {
        name: "Pelamar",
        email: "",
        phone: "",
        location: "Indonesia",
        summary: "",
        skills: [],
        experience: [],
        education: [],
        organizations: [],
        certifications: [],
        matchScore: 0,
        matchAnalysis: "Data kandidat belum dapat diproses otomatis.",
        matchingSkills: [],
        missingSkills: [],
        lastRelevantJob: job.title,
        relevantExperienceYears: 0,
        educationLevel: null,
        educationStatus: null,
        educationInstitution: null,
      };
    }

    const createdApplication = await prisma.application.create({
      data: {
        id: applicationId,
        jobId: job.id,
        status: ApplicationStatus.REVIEW,
        updatedAt: new Date(),
        CV: {
          create: {
            id: cvId,
            fileName: file.originalname,
            fileUrl,
            fileData: new Uint8Array(fileBuffer),
            fileMimeType: file.mimetype || "application/pdf",
            name: parsedData.name || null,
            email: parsedData.email || null,
            phone: parsedData.phone || null,
            location: parsedData.location || null,
            summary: parsedData.summary || null,
            skills: parsedData.skills || [],
            experience: parsedData.experience || [],
            education: parsedData.education || [],
            organizations: parsedData.organizations || [],
            certifications: parsedData.certifications || [],
            matchScore: parsedData.matchScore || null,
            matchAnalysis: parsedData.matchAnalysis || null,
            matchingSkills: parsedData.matchingSkills || [],
            missingSkills: parsedData.missingSkills || [],
            lastRelevantJob: parsedData.lastRelevantJob || null,
            relevantExperienceYears: parsedData.relevantExperienceYears || 0,
            educationLevel: parsedData.educationLevel || null,
            educationStatus: parsedData.educationStatus || null,
            educationInstitution: parsedData.educationInstitution || null,
            updatedAt: new Date(),
          },
        },
      },
      include: {
        CV: { select: cvMetadataSelect },
        Job: { select: jobMetadataSelect },
      },
    });

    return formatApplication(createdApplication);
  }

  static async getApplicationsByJobId(jobId: string) {
    const applications = await prisma.application.findMany({
      where: { jobId },
      orderBy: { appliedAt: "desc" },
      include: {
        CV: { select: cvMetadataSelect },
        Interview: true,
        InterviewResult: true,
        CandidateForm: {
          select: candidateFormMetadataSelect,
        },
        Job: { select: jobMetadataSelect },
      },
    });

    return applications.map(formatApplication);
  }

  static async updateStatus(applicationId: string, status: string) {
    if (!status || !(status in ApplicationStatus)) {
      throw { status: 400, message: "Nilai status pipeline tidak valid" };
    }

    const existing = await prisma.application.findUnique({
      where: { id: applicationId },
    });

    if (!existing) {
      throw { status: 404, message: "Data lamaran tidak ditemukan" };
    }

    const updated = await prisma.application.update({
      where: { id: applicationId },
      data: {
        status: status as ApplicationStatus,
        updatedAt: new Date(),
      },
      include: {
        CV: { select: cvMetadataSelect },
        Interview: true,
        InterviewResult: true,
        CandidateForm: {
          select: candidateFormMetadataSelect,
        },
        Job: { select: jobMetadataSelect },
      },
    });

    if (
      status === ApplicationStatus.ACCEPTED &&
      existing.status !== ApplicationStatus.ACCEPTED &&
      updated.CV?.email
    ) {
      try {
        await sendAcceptanceEmail({
          to: updated.CV.email,
          candidateName: updated.CV.name || "Kandidat",
          jobTitle: updated.Job?.title || "Lowongan Pekerjaan",
        });
      } catch (emailErr) {
        console.error("Gagal mengirim email penerimaan:", emailErr);
      }
    }

    return formatApplication(updated);
  }
}
