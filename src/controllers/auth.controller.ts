import { Request, Response } from "express";
import { AuthService } from "../services/auth.service";
import { AuthRequest } from "../middleware/auth";
import { logAudit, getClientIp } from "../lib/audit";

export class AuthController {
  static async register(req: Request, res: Response): Promise<void> {
    try {
      const { name, email, password } = req.body;
      const data = await AuthService.register(name, email, password);

      res.status(201).json({
        success: true,
        message: "Akun admin berhasil didaftarkan",
        data,
      });
    } catch (error: any) {
      console.error("Register error:", error);
      res.status(error.status || 500).json({
        success: false,
        message: error.message || "Gagal mendaftarkan akun admin",
      });
    }
  }

  static async login(req: Request, res: Response): Promise<void> {
    try {
      const { email, password } = req.body;
      const { token, admin } = await AuthService.login(email, password);

      res.json({
        success: true,
        message: "Login berhasil",
        token,
        admin,
      });
    } catch (error: any) {
      console.error("Login error:", error);
      res.status(error.status || 500).json({
        success: false,
        message: error.message || "Terjadi kesalahan pada server saat login",
      });
    }
  }

  static async verifyInviteToken(req: Request, res: Response): Promise<void> {
    try {
      const token = String(req.params.token);
      const data = await AuthService.verifyInviteToken(token);

      res.json({
        success: true,
        data,
      });
    } catch (error: any) {
      res.status(error.status || 500).json({
        success: false,
        message: error.message || "Gagal memverifikasi token",
      });
    }
  }

  static async activateAdmin(req: Request, res: Response): Promise<void> {
    try {
      const token = String(req.params.token);
      const { password } = req.body;
      const result = await AuthService.activateAdmin(token, password);

      res.json({
        success: true,
        message: result.message,
      });
    } catch (error: any) {
      console.error("Activate admin error:", error);
      res.status(error.status || 500).json({
        success: false,
        message: error.message || "Gagal mengaktifkan akun",
      });
    }
  }

  static async getAdmins(req: AuthRequest, res: Response): Promise<void> {
    try {
      const admins = await AuthService.getAllAdmins();
      res.json({
        success: true,
        data: admins,
      });
    } catch (error: any) {
      res.status(error.status || 500).json({
        success: false,
        message: error.message || "Gagal mengambil data admin",
      });
    }
  }

  static async inviteAdmin(req: AuthRequest, res: Response): Promise<void> {
    try {
      const { name, email, role } = req.body;
      const newAdmin = await AuthService.inviteAdmin(name, email, role);

      if (req.user) {
        await logAudit({
          adminId: req.user.id,
          adminName: req.user.name,
          adminEmail: req.user.email,
          adminRole: req.user.role,
          action: "INVITE_ADMIN",
          targetType: "ADMIN",
          targetName: newAdmin.email,
          details: `Mengundang ${newAdmin.name} (${newAdmin.email}) sebagai ${role || "ADMIN"}`,
          ipAddress: getClientIp(req),
        });
      }

      res.status(201).json({
        success: true,
        message: "Undangan admin berhasil dikirim",
        data: newAdmin,
      });
    } catch (error: any) {
      console.error("Invite admin error:", error);
      res.status(error.status || 500).json({
        success: false,
        message: error.message || "Gagal mengirim undangan",
      });
    }
  }

  static async deleteAdmin(req: AuthRequest, res: Response): Promise<void> {
    try {
      const id = String(req.params.id);
      const result = await AuthService.deleteAdmin(id, req.user?.id);

      if (req.user) {
        await logAudit({
          adminId: req.user.id,
          adminName: req.user.name,
          adminEmail: req.user.email,
          adminRole: req.user.role,
          action: "DELETE_ADMIN",
          targetType: "ADMIN",
          targetName: id,
          details: `Menghapus akun admin (ID: ${id})`,
          ipAddress: getClientIp(req),
        });
      }

      res.json({
        success: true,
        message: result.message,
      });
    } catch (error: any) {
      res.status(error.status || 500).json({
        success: false,
        message: error.message || "Gagal menghapus akun admin",
      });
    }
  }
}
