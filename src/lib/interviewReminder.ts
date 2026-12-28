import { ApplicationStatus } from "@prisma/client";
import { prisma } from "./prisma";
import { normalizePhoneNumber, sendFonnteWhatsApp } from "./fonnte";

const THREE_HOURS_MS = 3 * 60 * 60 * 1000;
const CHECK_INTERVAL_MS = 60 * 1000;

let isProcessing = false;
let reminderTimer: NodeJS.Timeout | null = null;
let lastTriggerAt = 0;

export async function processPendingInterviewReminders(): Promise<void> {
  if (isProcessing || !process.env.FONNTE_TOKEN) {
    return;
  }

  isProcessing = true;
  try {
    const now = new Date();
    const reminderCutoff = new Date(now.getTime() + THREE_HOURS_MS);

    const pendingInterviews = await prisma.interview.findMany({
      where: {
        status: "SCHEDULED",
        waReminderSent: false,
        interviewDate: {
          gt: now,
          lte: reminderCutoff,
        },
        Application: {
          status: {
            in: [
              ApplicationStatus.WAITING_CONFIRMATION_1,
              ApplicationStatus.WAITING_CONFIRMATION_2,
              ApplicationStatus.WAITING_CONFIRMATION_3,
            ],
          },
        },
      },
      include: {
        Application: {
          include: {
            Job: {
              select: {
                title: true,
              },
            },
            CV: {
              select: {
                name: true,
                phone: true,
              },
            },
          },
        },
      },
    });

    const frontendUrl = (process.env.FRONTEND_URL || "http://localhost:3000").replace(/\/$/, "");

    for (const interview of pendingInterviews) {
      const phone = normalizePhoneNumber(interview.Application.CV?.phone);
      if (!phone) {
        continue;
      }

      const candidateName = interview.Application.CV?.name || "Kandidat";
      const jobTitle = interview.Application.Job?.title || "Lowongan Pekerjaan";
      const confirmUrl = `${frontendUrl}/interview/respond/${interview.id}`;

      const formattedDate = interview.interviewDate.toLocaleDateString("id-ID", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "Asia/Jakarta",
      });

      const formattedTime = interview.interviewDate.toLocaleTimeString("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Asia/Jakarta",
      });

      const message = [
        `Halo ${candidateName}, Kami Dari PT 4net Prima Solusi`,
        `Pengingat interview untuk posisi *${jobTitle}* pada ${formattedDate} pukul ${formattedTime} WIB. Anda belum melakukan konfirmasi kehadiran.`,
        `Silahkan konfirmasi link yg di kirim melalui gmail`,
      ].join("\n\n");

      try {
        await sendFonnteWhatsApp({
          target: phone,
          message,
        });

        await prisma.interview.update({
          where: { id: interview.id },
          data: { waReminderSent: true },
        });
      } catch (err) {
        console.error(`Gagal mengirim pengingat WA untuk interview ${interview.id}:`, err);
      }
    }
  } catch (err) {
    console.error("Interview reminder scheduler error:", err);
  } finally {
    isProcessing = false;
  }
}

export async function triggerInterviewReminderIfDue(): Promise<void> {
  const now = Date.now();
  if (now - lastTriggerAt < CHECK_INTERVAL_MS) {
    return;
  }
  lastTriggerAt = now;
  await processPendingInterviewReminders();
}

export function startInterviewReminderScheduler(): void {
  if (reminderTimer) {
    return;
  }

  void processPendingInterviewReminders();
  reminderTimer = setInterval(() => {
    void processPendingInterviewReminders();
  }, CHECK_INTERVAL_MS);
}
