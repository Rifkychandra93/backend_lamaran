import crypto from "crypto";
import { prisma } from "../lib/prisma";
import { cvMetadataSelect, jobMetadataSelect } from "../lib/prismaSelects";
import { sendInterviewInvitationEmail } from "../lib/mailer";
import { processPendingInterviewReminders } from "../lib/interviewReminder";
import { ApplicationStatus } from "@prisma/client";

export class InterviewsService {
  static async getAllInterviews(adminId?: string) {
    const where: any = {};
    if (adminId) {
      where.Application = {
        Job: {
          adminId: adminId,
        },
      };
    }

    const interviews = await prisma.interview.findMany({
      where,
      orderBy: { interviewDate: "asc" },
      take: 100,
      include: {
        Application: {
          include: {
            Job: {
              select: {
                id: true,
                title: true,
                slug: true,
              },
            },
            CV: {
              select: {
                id: true,
                fileName: true,
                fileUrl: true,
                name: true,
                email: true,
                phone: true,
                location: true,
                summary: true,
                matchScore: true,
                skills: true,
                experience: true,
              },
            },
          },
        },
      },
    });

    return interviews.map((item: any) => ({
      id: item.id,
      interviewDate: item.interviewDate.toISOString(),
      meetLink: item.meetLink,
      emailSent: item.emailSent,
      stage: item.stage,
      status: item.status,
      createdAt: item.createdAt.toISOString(),
      applicationId: item.applicationId,
      application: {
        id: item.Application.id,
        status: item.Application.status,
        appliedAt: item.Application.appliedAt.toISOString(),
        job: item.Application.Job,
        cv: item.Application.CV,
      },
    }));
  }

  static async scheduleInterview(
    applicationId: string,
    data: {
      interviewDate: string;
      meetLink?: string;
      stage?: string;
      additionalEmails?: string[];
    }
  ) {
    if (!data.interviewDate) {
      throw { status: 400, message: "Tanggal dan waktu interview wajib ditentukan" };
    }

    const application = await prisma.application.findUnique({
      where: { id: applicationId },
      include: {
        Job: { select: jobMetadataSelect },
        CV: { select: cvMetadataSelect },
        Interview: true,
        CandidateForm: { select: { id: true, status: true, willContinue: true } },
      },
    });

    if (!application) {
      throw { status: 404, message: "Data pelamar tidak ditemukan" };
    }

    const parsedDate = new Date(data.interviewDate);
    if (isNaN(parsedDate.getTime())) {
      throw { status: 400, message: "Format tanggal interview tidak valid" };
    }

    const selectedStage = data.stage || "INTERVIEW_1";

    if (selectedStage === "INTERVIEW_2") {
      const isAlreadyStage2 =
        application.status === ApplicationStatus.INTERVIEW_2 ||
        application.status === ApplicationStatus.WAITING_CONFIRMATION_2 ||
        application.Interview?.stage === "INTERVIEW_2";
      const isFormConfirmed = Boolean(
        application.CandidateForm &&
          (application.CandidateForm.willContinue === true ||
            application.CandidateForm.status === "CONTINUING" ||
            application.CandidateForm.status === "SUBMITTED")
      );

      if (!isAlreadyStage2 && !isFormConfirmed) {
        throw {
          status: 400,
          message:
            "Kirim Form Data Pelamar dan tunggu konfirmasi pelamar terlebih dahulu sebelum melanjutkan ke Interview 2",
        };
      }
    }

    let nextAppStatus: ApplicationStatus = ApplicationStatus.WAITING_CONFIRMATION_1;
    if (selectedStage === "INTERVIEW_2") {
      nextAppStatus = ApplicationStatus.WAITING_CONFIRMATION_2;
    } else if (selectedStage === "INTERVIEW_3") {
      nextAppStatus = ApplicationStatus.WAITING_CONFIRMATION_3;
    }

    const interviewId = application.Interview?.id || crypto.randomUUID();

    const [upsertedInterview] = await prisma.$transaction([
      prisma.interview.upsert({
        where: { applicationId },
        create: {
          id: interviewId,
          applicationId,
          interviewDate: parsedDate,
          meetLink: data.meetLink || null,
          stage: selectedStage,
          status: "SCHEDULED",
          emailSent: false,
          updatedAt: new Date(),
        },
        update: {
          interviewDate: parsedDate,
          meetLink: data.meetLink || null,
          stage: selectedStage,
          status: "SCHEDULED",
          waReminderSent: false,
          updatedAt: new Date(),
        },
      }),
      prisma.application.update({
        where: { id: applicationId },
        data: {
          status: nextAppStatus,
          updatedAt: new Date(),
        },
      }),
    ]);

    if (application.CV?.email) {
      try {
        await sendInterviewInvitationEmail({
          to: application.CV.email,
          candidateName: application.CV.name || "Kandidat",
          jobTitle: application.Job?.title || "Lowongan Pekerjaan",
          interviewId: upsertedInterview.id,
          interviewDate: parsedDate,
          meetLink: data.meetLink,
          stage: selectedStage,
          additionalEmails: Array.isArray(data.additionalEmails)
            ? data.additionalEmails
            : [],
        });

        await prisma.interview.update({
          where: { id: upsertedInterview.id },
          data: { emailSent: true },
        });
      } catch (emailErr) {
        console.error("Gagal mengirim email undangan:", emailErr);
      }
    }

    const threeHoursMs = 3 * 60 * 60 * 1000;
    if (parsedDate.getTime() <= Date.now() + threeHoursMs) {
      await processPendingInterviewReminders();
    }

    return upsertedInterview;
  }

  static async updateInterview(
    id: string,
    data: {
      interviewDate?: string;
      meetLink?: string;
      resendEmail?: boolean;
      stage?: string;
      additionalEmails?: string[];
    }
  ) {
    const existing: any = await prisma.interview.findUnique({
      where: { id },
      include: {
        Application: {
          include: {
            Job: { select: jobMetadataSelect },
            CV: { select: cvMetadataSelect },
          },
        },
      },
    });

    if (!existing) {
      throw { status: 404, message: "Data interview tidak ditemukan" };
    }

    const parsedDate = data.interviewDate
      ? new Date(data.interviewDate)
      : existing.interviewDate;

    const interviewStage = data.stage || existing.stage || "INTERVIEW_1";
    let targetStatus: ApplicationStatus = ApplicationStatus.WAITING_CONFIRMATION_1;
    if (interviewStage === "INTERVIEW_2")
      targetStatus = ApplicationStatus.WAITING_CONFIRMATION_2;
    if (interviewStage === "INTERVIEW_3")
      targetStatus = ApplicationStatus.WAITING_CONFIRMATION_3;

    const [updated] = await prisma.$transaction([
      prisma.interview.update({
        where: { id },
        data: {
          interviewDate: parsedDate,
          ...(data.meetLink !== undefined && { meetLink: data.meetLink }),
          ...(data.stage && { stage: data.stage }),
          ...(data.interviewDate && { waReminderSent: false }),
          status: "SCHEDULED",
          updatedAt: new Date(),
        },
      }),
      prisma.application.update({
        where: { id: existing.applicationId },
        data: {
          status: targetStatus,
          updatedAt: new Date(),
        },
      }),
    ]);

    if (data.resendEmail && existing.Application?.CV?.email) {
      try {
        await sendInterviewInvitationEmail({
          to: existing.Application.CV.email,
          candidateName: existing.Application.CV.name || "Kandidat",
          jobTitle: existing.Application.Job?.title || "Lowongan Pekerjaan",
          interviewId: existing.id,
          interviewDate: parsedDate,
          meetLink: data.meetLink ?? existing.meetLink,
          stage: interviewStage,
          additionalEmails: Array.isArray(data.additionalEmails)
            ? data.additionalEmails
            : [],
        });
        await prisma.interview.update({
          where: { id },
          data: { emailSent: true },
        });
      } catch (err) {
        console.error("Resend interview email error:", err);
      }
    }

    return updated;
  }

  static async deleteInterview(id: string) {
    const existing = await prisma.interview.findUnique({
      where: { id },
    });

    if (!existing) {
      throw { status: 404, message: "Data interview tidak ditemukan" };
    }

    await prisma.interview.delete({
      where: { id },
    });

    return { message: "Jadwal interview berhasil dihapus" };
  }

  static async saveResult(
    applicationId: string,
    data: {
      englishSkill?: number | string;
      speakingSkill?: number | string;
      technicalSkill?: number | string;
      notes?: string;
      stage?: string;
    }
  ) {
    const app = await prisma.application.findUnique({
      where: { id: applicationId },
      include: { InterviewResult: true },
    });

    if (!app) {
      throw { status: 404, message: "Data lamaran tidak ditemukan" };
    }

    const resultId = app.InterviewResult?.id || crypto.randomUUID();

    const result = await prisma.interviewResult.upsert({
      where: { applicationId },
      create: {
        id: resultId,
        applicationId,
        englishSkill:
          data.englishSkill !== undefined && data.englishSkill !== ""
            ? Number(data.englishSkill)
            : null,
        speakingSkill:
          data.speakingSkill !== undefined && data.speakingSkill !== ""
            ? Number(data.speakingSkill)
            : null,
        technicalSkill:
          data.technicalSkill !== undefined && data.technicalSkill !== ""
            ? Number(data.technicalSkill)
            : null,
        notes: data.notes || null,
        stage: data.stage || null,
        updatedAt: new Date(),
      },
      update: {
        englishSkill:
          data.englishSkill !== undefined && data.englishSkill !== ""
            ? Number(data.englishSkill)
            : null,
        speakingSkill:
          data.speakingSkill !== undefined && data.speakingSkill !== ""
            ? Number(data.speakingSkill)
            : null,
        technicalSkill:
          data.technicalSkill !== undefined && data.technicalSkill !== ""
            ? Number(data.technicalSkill)
            : null,
        notes: data.notes || null,
        stage: data.stage || null,
        updatedAt: new Date(),
      },
    });

    return result;
  }

  static async getPublicInterview(id: string) {
    const interview: any = await prisma.interview.findUnique({
      where: { id },
      include: {
        Application: {
          include: {
            Job: { select: jobMetadataSelect },
            CV: { select: cvMetadataSelect },
          },
        },
      },
    });

    if (!interview) {
      throw {
        status: 404,
        message: "Undangan interview tidak ditemukan atau link kadaluarsa",
      };
    }

    return {
      id: interview.id,
      interviewDate: interview.interviewDate.toISOString(),
      meetLink: interview.meetLink,
      status: interview.status,
      declineReason: interview.declineReason,
      rescheduleStartDate: interview.rescheduleStartDate?.toISOString() || null,
      rescheduleEndDate: interview.rescheduleEndDate?.toISOString() || null,
      reschedulePreferredTime: interview.reschedulePreferredTime,
      rescheduleNote: interview.rescheduleNote,
      candidateName: interview.Application?.CV?.name || "Kandidat",
      candidateEmail: interview.Application?.CV?.email || "",
      jobTitle: interview.Application?.Job?.title || "Lowongan Pekerjaan",
      applicationStatus: interview.Application?.status,
    };
  }

  static async respondPublicInterview(
    id: string,
    data: {
      responseType: "CONFIRM" | "DECLINE" | "RESCHEDULE";
      declineReason?: string;
      rescheduleStartDate?: string;
      rescheduleEndDate?: string;
      reschedulePreferredTime?: string;
      rescheduleNote?: string;
    }
  ) {
    const interview = await prisma.interview.findUnique({
      where: { id },
      include: { Application: true },
    });

    if (!interview) {
      throw { status: 404, message: "Undangan interview tidak ditemukan" };
    }

    if (data.responseType === "CONFIRM") {
      const stage = interview.stage || "INTERVIEW_1";
      let confirmedStatus: ApplicationStatus = ApplicationStatus.INTERVIEW_1;
      if (stage === "INTERVIEW_2") confirmedStatus = ApplicationStatus.INTERVIEW_2;
      if (stage === "INTERVIEW_3") confirmedStatus = ApplicationStatus.INTERVIEW_3;

      await prisma.$transaction([
        prisma.interview.update({
          where: { id },
          data: {
            status: "CONFIRMED",
            updatedAt: new Date(),
          },
        }),
        prisma.application.update({
          where: { id: interview.applicationId },
          data: {
            status: confirmedStatus,
            updatedAt: new Date(),
          },
        }),
      ]);

      return { message: "Kehadiran interview berhasil dikonfirmasi!" };
    }

    if (data.responseType === "DECLINE") {
      await prisma.$transaction([
        prisma.interview.update({
          where: { id },
          data: {
            status: "DECLINED",
            declineReason: data.declineReason || "Kandidat menolak undangan interview",
            updatedAt: new Date(),
          },
        }),
        prisma.application.update({
          where: { id: interview.applicationId },
          data: {
            status: ApplicationStatus.INTERVIEW_REJECTED,
            updatedAt: new Date(),
          },
        }),
      ]);

      return { message: "Penolakan interview telah disimpan" };
    }

    if (data.responseType === "RESCHEDULE") {
      const startParsed = data.rescheduleStartDate
        ? new Date(data.rescheduleStartDate)
        : null;
      const endParsed = data.rescheduleEndDate
        ? new Date(data.rescheduleEndDate)
        : null;

      await prisma.$transaction([
        prisma.interview.update({
          where: { id },
          data: {
            status: "RESCHEDULE_REQUESTED",
            rescheduleStartDate: startParsed,
            rescheduleEndDate: endParsed,
            reschedulePreferredTime: data.reschedulePreferredTime || null,
            rescheduleNote: data.rescheduleNote || null,
            updatedAt: new Date(),
          },
        }),
        prisma.application.update({
          where: { id: interview.applicationId },
          data: {
            status: ApplicationStatus.RESCHEDULE_REQUESTED,
            updatedAt: new Date(),
          },
        }),
      ]);

      return { message: "Permintaan perubahan jadwal telah terkirim" };
    }

    throw {
      status: 400,
      message:
        "Tipe respon tidak dikenali (gunakan CONFIRM, DECLINE, atau RESCHEDULE)",
    };
  }
}
