import { prisma } from "../lib/prisma";

interface DailyCountRow {
  day: string;
  count: number;
}

const JAKARTA_TZ = "Asia/Jakarta";

function formatJakartaDate(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: JAKARTA_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function getJakartaDayIndex(date: Date): number {
  const weekday = new Intl.DateTimeFormat("en-US", {
    timeZone: JAKARTA_TZ,
    weekday: "short",
  }).format(date);
  const map: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  return map[weekday] ?? date.getDay();
}

async function getCommonStats() {
  const startDate = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const [
    totalActiveJobs,
    totalApplicants,
    totalAccepted,
    interviewApps,
    allJobs,
    dailyCounts,
  ] = await Promise.all([
    prisma.job.count({ where: { isActive: true } }),
    prisma.application.count(),
    prisma.application.count({ where: { status: "ACCEPTED" } }),
    prisma.application.count({
      where: {
        status: {
          in: [
            "INTERVIEW",
            "INTERVIEW_1",
            "INTERVIEW_2",
            "INTERVIEW_3",
            "WAITING_CONFIRMATION_1",
            "WAITING_CONFIRMATION_2",
            "WAITING_CONFIRMATION_3",
          ],
        },
      },
    }),
    prisma.job.findMany({
      select: {
        id: true,
        title: true,
        slug: true,
        isActive: true,
        _count: {
          select: { Application: true },
        },
      },
    }),
    prisma.$queryRaw<DailyCountRow[]>`
      SELECT to_char(("appliedAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD') AS day,
             COUNT(*)::int AS count
      FROM "Application"
      WHERE "appliedAt" >= ${startDate}
      GROUP BY 1
    `,
  ]);

  const countByDate = new Map<string, number>(
    dailyCounts.map((row) => [row.day, Number(row.count)])
  );

  const daysLabels = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
  const weeklyApplicants: { date: string; label: string; count: number }[] = [];

  const now = Date.now();
  const oneDayMs = 24 * 60 * 60 * 1000;

  for (let i = 6; i >= 0; i--) {
    const d = new Date(now - i * oneDayMs);
    const dateStr = formatJakartaDate(d);
    const dayLabel = daysLabels[getJakartaDayIndex(d)];

    weeklyApplicants.push({
      date: dateStr,
      label: dayLabel,
      count: countByDate.get(dateStr) ?? 0,
    });
  }

  const topJobs = allJobs
    .map((j) => ({
      id: j.id,
      title: j.title,
      slug: j.slug,
      isActive: j.isActive,
      applicantCount: j._count.Application,
    }))
    .sort((a, b) => b.applicantCount - a.applicantCount)
    .slice(0, 5);

  return {
    stats: {
      totalActiveJobs,
      totalApplicants,
      totalInterviewStage: interviewApps,
      totalAccepted,
    },
    weeklyApplicants,
    topJobs,
  };
}

export class DashboardService {
  static async getSuperAdminStats() {
    const [common, auditLogs] = await Promise.all([
      getCommonStats(),
      prisma.auditLog.findMany({
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
    ]);

    return {
      ...common,
      auditLogs,
    };
  }

  static async getAdminStats() {
    return getCommonStats();
  }
}
