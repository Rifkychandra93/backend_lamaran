import crypto from "crypto";
import { prisma } from "../lib/prisma";

export class JobsService {
  static async getAllJobs(options?: { adminId?: string; isPublic?: boolean }) {
    const where: any = {};
    if (options?.isPublic) {
      where.isActive = true;
    } else if (options?.adminId) {
      where.adminId = options.adminId;
    }

    return prisma.job.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        _count: {
          select: { Application: true },
        },
      },
    });
  }

  static async getJobBySlugOrId(slugOrId: string) {
    const job = await prisma.job.findFirst({
      where: {
        OR: [{ slug: slugOrId }, { id: slugOrId }],
      },
      include: {
        _count: {
          select: { Application: true },
        },
      },
    });

    if (!job) {
      throw { status: 404, message: "Lowongan pekerjaan tidak ditemukan" };
    }

    return job;
  }

  static async createJob(
    title: string,
    slug?: string,
    description?: string,
    requirements?: string,
    adminId?: string
  ) {
    if (!title) {
      throw { status: 400, message: "Judul lowongan pekerjaan wajib diisi" };
    }

    if (!adminId) {
      throw { status: 401, message: "Admin ID diperlukan untuk membuat lowongan pekerjaan" };
    }

    const baseSlug = (slug || title)
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9\s-]/g, "")
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-");

    let finalSlug = baseSlug;
    const existingSlug = await prisma.job.findUnique({
      where: { slug: finalSlug },
    });

    if (existingSlug) {
      const rand = Math.floor(100 + Math.random() * 900);
      finalSlug = `${baseSlug}-${Date.now()}-${rand}`;
    }

    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await prisma.job.create({
          data: {
            id: crypto.randomUUID(),
            title: title.trim(),
            slug: finalSlug,
            description: description?.trim() || null,
            requirements: requirements?.trim() || null,
            isActive: true,
            adminId: adminId,
            updatedAt: new Date(),
          },
        });
      } catch (err: any) {
        if (err?.code === "P2002" && attempt < 2) {
          const rand = Math.floor(100 + Math.random() * 900);
          finalSlug = `${baseSlug}-${Date.now()}-${rand}`;
          continue;
        }
        if (err?.code === "P2002") {
          throw { status: 409, message: "Slug lowongan pekerjaan sudah digunakan, silakan coba lagi" };
        }
        throw err;
      }
    }

    throw { status: 500, message: "Gagal membuat lowongan pekerjaan" };
  }

  static async updateJob(
    id: string,
    data: {
      isActive?: boolean;
      title?: string;
      description?: string;
      requirements?: string;
    },
    adminUser?: { id: string; role: string }
  ) {
    const existing = await prisma.job.findUnique({
      where: { id },
    });

    if (!existing) {
      throw { status: 404, message: "Lowongan pekerjaan tidak ditemukan" };
    }

    if (adminUser && adminUser.role !== "SUPER_ADMIN" && existing.adminId !== adminUser.id) {
      throw { status: 403, message: "Anda tidak memiliki izin untuk mengubah lowongan pekerjaan ini" };
    }

    return prisma.job.update({
      where: { id },
      data: {
        ...(typeof data.isActive === "boolean" && { isActive: data.isActive }),
        ...(data.title && { title: data.title.trim() }),
        ...(data.description !== undefined && {
          description: data.description?.trim() || null,
        }),
        ...(data.requirements !== undefined && {
          requirements: data.requirements?.trim() || null,
        }),
        updatedAt: new Date(),
      },
    });
  }

  static async deleteJob(id: string, adminUser?: { id: string; role: string }) {
    const existing = await prisma.job.findUnique({
      where: { id },
    });

    if (!existing) {
      throw { status: 404, message: "Lowongan pekerjaan tidak ditemukan" };
    }

    if (adminUser && adminUser.role !== "SUPER_ADMIN" && existing.adminId !== adminUser.id) {
      throw { status: 403, message: "Anda tidak memiliki izin untuk menghapus lowongan pekerjaan ini" };
    }

    return prisma.job.delete({
      where: { id },
    });
  }
}
