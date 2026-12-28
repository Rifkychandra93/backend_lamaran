import crypto from "crypto";
import { prisma } from "./prisma";

export interface LogAuditParams {
  adminId?: string | null;
  adminName: string;
  adminEmail: string;
  adminRole?: "ADMIN" | "SUPER_ADMIN";
  action: string;
  targetType: string;
  targetName?: string | null;
  details: string;
  ipAddress?: string | null;
}

export function getClientIp(req: {
  headers?: Record<string, string | string[] | undefined>;
  ip?: string;
}): string | null {
  const forwarded = req.headers?.["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim()) {
    return forwarded.split(",")[0].trim();
  }
  if (Array.isArray(forwarded) && forwarded.length > 0) {
    return forwarded[0].trim();
  }
  return req.ip || null;
}

export async function logAudit(params: LogAuditParams) {
  try {
    return await prisma.auditLog.create({
      data: {
        id: crypto.randomUUID(),
        adminId: params.adminId || null,
        adminName: params.adminName,
        adminEmail: params.adminEmail,
        adminRole: params.adminRole || "ADMIN",
        action: params.action,
        targetType: params.targetType,
        targetName: params.targetName || null,
        details: params.details,
        ipAddress: params.ipAddress || null,
        createdAt: new Date(),
      },
    });
  } catch (error) {
    console.error("Failed to write audit log:", error);
    return null;
  }
}
