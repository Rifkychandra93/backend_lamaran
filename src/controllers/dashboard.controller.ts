import { Response } from "express";
import { DashboardService } from "../services/dashboard.service";
import { AuthRequest } from "../middleware/auth";

export class DashboardController {
  static async getSuperAdminStats(req: AuthRequest, res: Response): Promise<void> {
    try {
      const data = await DashboardService.getSuperAdminStats();
      res.json({
        success: true,
        data,
      });
    } catch (error: any) {
      console.error("Super admin dashboard error:", error);
      res.status(error.status || 500).json({
        success: false,
        message: error.message || "Gagal mengambil data dashboard super admin",
      });
    }
  }

  static async getAdminStats(req: AuthRequest, res: Response): Promise<void> {
    try {
      const data = await DashboardService.getAdminStats();
      res.json({
        success: true,
        data,
      });
    } catch (error: any) {
      console.error("Admin dashboard error:", error);
      res.status(error.status || 500).json({
        success: false,
        message: error.message || "Gagal mengambil data dashboard admin",
      });
    }
  }
}
