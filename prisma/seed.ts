import crypto from "crypto";
import bcrypt from "bcryptjs";
import dotenv from "dotenv";
import { PrismaClient } from "@prisma/client";

dotenv.config();

const prisma = new PrismaClient();

async function main() {
  const adminCount = await prisma.admin.count();
  if (adminCount === 0) {
    const defaultEmail = process.env.SEED_ADMIN_EMAIL || "admin@perusahaan.com";
    const defaultPassword = process.env.SEED_ADMIN_PASSWORD || "Admin123!";
    const hashedPassword = await bcrypt.hash(defaultPassword, 10);

    await prisma.admin.create({
      data: {
        id: crypto.randomUUID(),
        name: "Super Admin",
        email: defaultEmail.toLowerCase().trim(),
        password: hashedPassword,
        role: "SUPER_ADMIN",
        isVerified: true,
        updatedAt: new Date(),
      },
    });
    console.log(`Seeded initial SUPER_ADMIN: ${defaultEmail}`);
  }

  const auditCount = await prisma.auditLog.count();
  if (auditCount === 0) {
    const sampleLogs = [
      {
        id: crypto.randomUUID(),
        adminName: "Super Admin",
        adminEmail: "admin@perusahaan.com",
        adminRole: "SUPER_ADMIN" as const,
        action: "UPDATE_STATUS",
        targetType: "APPLICATION",
        targetName: "Business Analyst",
        details: "Memperbarui status pelamar menjadi TAHAP INTERVIEW 1",
        createdAt: new Date(Date.now() - 1000 * 60 * 25),
      },
      {
        id: crypto.randomUUID(),
        adminName: "Super Admin",
        adminEmail: "admin@perusahaan.com",
        adminRole: "SUPER_ADMIN" as const,
        action: "SCHEDULE_INTERVIEW",
        targetType: "INTERVIEW",
        targetName: "Frontend Developer",
        details: "Menjadwalkan undangan wawancara online via Google Meet",
        createdAt: new Date(Date.now() - 1000 * 60 * 95),
      },
      {
        id: crypto.randomUUID(),
        adminName: "Super Admin",
        adminEmail: "admin@perusahaan.com",
        adminRole: "SUPER_ADMIN" as const,
        action: "CREATE_JOB",
        targetType: "JOB",
        targetName: "Data Analyst",
        details: "Membuka lowongan pekerjaan baru dan mempublikasikannya",
        createdAt: new Date(Date.now() - 1000 * 60 * 240),
      },
      {
        id: crypto.randomUUID(),
        adminName: "System AI ATS",
        adminEmail: "ats-system@internal",
        adminRole: "ADMIN" as const,
        action: "PARSE_CV",
        targetType: "CV",
        targetName: "Resume Scanner",
        details: "Gemini AI mengekstraksi riwayat pendidikan, skill, dan skor kecocokan pelamar",
        createdAt: new Date(Date.now() - 1000 * 60 * 360),
      },
      {
        id: crypto.randomUUID(),
        adminName: "Super Admin",
        adminEmail: "admin@perusahaan.com",
        adminRole: "SUPER_ADMIN" as const,
        action: "INVITE_ADMIN",
        targetType: "ADMIN",
        targetName: "Recruiter Staff",
        details: "Mengirim email undangan aktivasi akun admin recruiter",
        createdAt: new Date(Date.now() - 1000 * 60 * 720),
      },
    ];

    await prisma.auditLog.createMany({ data: sampleLogs });
    console.log("Seeded initial sample audit logs.");
  }
}

main()
  .catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
