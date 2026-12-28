import bcrypt from "bcryptjs";
import crypto from "crypto";
import { prisma } from "../lib/prisma";
import { signToken } from "../lib/jwt";
import { sendAdminInviteEmail } from "../lib/mailer";

export class AuthService {
  static async register(name: string, email: string, password: string) {
    if (!name || !email || !password) {
      throw { status: 400, message: "Nama, email, dan password wajib diisi" };
    }

    if (password.length < 6) {
      throw { status: 400, message: "Password minimal 6 karakter" };
    }

    const cleanEmail = email.toLowerCase().trim();
    const existingAdmin = await prisma.admin.findUnique({
      where: { email: cleanEmail },
    });

    if (existingAdmin) {
      throw { status: 400, message: "Email sudah terdaftar dalam sistem" };
    }

    const adminCount = await prisma.admin.count();
    let role: "SUPER_ADMIN" | "ADMIN" = adminCount === 0 ? "SUPER_ADMIN" : "ADMIN";

    const hashedPassword = await bcrypt.hash(password, 10);
    let newAdmin = await prisma.admin.create({
      data: {
        id: crypto.randomUUID(),
        name: name.trim(),
        email: cleanEmail,
        password: hashedPassword,
        role,
        isVerified: true,
        updatedAt: new Date(),
      },
    });

    if (role === "SUPER_ADMIN") {
      const superAdminCount = await prisma.admin.count({
        where: { role: "SUPER_ADMIN" },
      });
      if (superAdminCount > 1) {
        newAdmin = await prisma.admin.update({
          where: { id: newAdmin.id },
          data: { role: "ADMIN" },
        });
      }
    }

    return {
      id: newAdmin.id,
      name: newAdmin.name,
      email: newAdmin.email,
      role: newAdmin.role,
    };
  }

  static async login(email: string, password: string) {
    if (!email || !password) {
      throw { status: 400, message: "Email dan password wajib diisi" };
    }

    const cleanEmail = email.toLowerCase().trim();
    const admin = await prisma.admin.findUnique({
      where: { email: cleanEmail },
    });

    if (!admin) {
      throw { status: 401, message: "Email atau password tidak sesuai" };
    }

    const isMatch = await bcrypt.compare(password, admin.password);
    if (!isMatch) {
      throw { status: 401, message: "Email atau password tidak sesuai" };
    }

    if (!admin.isVerified) {
      throw {
        status: 403,
        message:
          "Akun Anda belum diverifikasi. Silakan klik link aktivasi yang telah dikirim ke email Anda.",
      };
    }

    const token = signToken({
      id: admin.id,
      name: admin.name,
      email: admin.email,
      role: admin.role,
    });

    const adminData = {
      id: admin.id,
      name: admin.name,
      email: admin.email,
      role: admin.role,
    };

    return { token, admin: adminData };
  }

  static async verifyInviteToken(token: string) {
    const admin = await prisma.admin.findUnique({
      where: { inviteToken: token },
      select: { id: true, name: true, email: true, isVerified: true, createdAt: true },
    });

    if (!admin) {
      throw { status: 404, message: "Link aktivasi ini tidak valid atau sudah kadaluarsa" };
    }

    if (admin.isVerified) {
      throw { status: 400, message: "Akun ini sudah diverifikasi sebelumnya" };
    }

    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    if (Date.now() - admin.createdAt.getTime() > sevenDaysMs) {
      throw { status: 400, message: "Link aktivasi kadaluarsa" };
    }

    return { name: admin.name, email: admin.email };
  }

  static async activateAdmin(token: string, password: string) {
    if (!password || password.length < 6) {
      throw { status: 400, message: "Password baru harus diisi minimal 6 karakter" };
    }

    const admin = await prisma.admin.findUnique({
      where: { inviteToken: token },
    });

    if (!admin) {
      throw { status: 404, message: "Link aktivasi tidak valid atau sudah digunakan" };
    }

    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    if (Date.now() - admin.createdAt.getTime() > sevenDaysMs) {
      throw { status: 400, message: "Link aktivasi kadaluarsa" };
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    await prisma.admin.update({
      where: { id: admin.id },
      data: {
        password: hashedPassword,
        isVerified: true,
        inviteToken: null,
        updatedAt: new Date(),
      },
    });

    return { message: "Akun admin berhasil diaktifkan. Silakan login." };
  }

  static async getAllAdmins() {
    return prisma.admin.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isVerified: true,
        createdAt: true,
      },
    });
  }

  static async inviteAdmin(name: string, email: string, role?: string) {
    if (!name || !email) {
      throw { status: 400, message: "Nama dan email calon admin wajib diisi" };
    }

    const cleanEmail = email.toLowerCase().trim();
    const existing = await prisma.admin.findUnique({
      where: { email: cleanEmail },
    });

    if (existing) {
      throw { status: 400, message: "Email sudah terdaftar dalam sistem" };
    }

    const inviteToken = crypto.randomBytes(32).toString("hex");
    const placeholderPassword = crypto.randomBytes(32).toString("hex");

    const newAdmin = await prisma.admin.create({
      data: {
        id: crypto.randomUUID(),
        name: name.trim(),
        email: cleanEmail,
        password: placeholderPassword,
        role: role === "SUPER_ADMIN" ? "SUPER_ADMIN" : "ADMIN",
        isVerified: false,
        inviteToken,
        updatedAt: new Date(),
      },
    });

    try {
      await sendAdminInviteEmail({
        to: cleanEmail,
        name: name.trim(),
        inviteToken,
      });
    } catch (mailError) {
      console.error("Failed to send invite email:", mailError);
    }

    return {
      id: newAdmin.id,
      email: newAdmin.email,
      name: newAdmin.name,
    };
  }

  static async deleteAdmin(id: string, currentAdminId?: string) {
    if (currentAdminId === id) {
      throw { status: 400, message: "Anda tidak dapat menghapus akun Anda sendiri" };
    }

    const targetAdmin = await prisma.admin.findUnique({
      where: { id },
    });

    if (!targetAdmin) {
      throw { status: 404, message: "Akun admin tidak ditemukan" };
    }

    await prisma.admin.delete({
      where: { id },
    });

    return { message: `Akun admin ${targetAdmin.email} berhasil dihapus` };
  }
}
