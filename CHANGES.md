# Perubahan Persiapan Produksi & Deploy Vercel

## File Baru yang Ditambahkan
- `src/lib/prismaSelects.ts` — Shared Prisma `select` metadata (`cvMetadataSelect`, `candidateFormMetadataSelect`, `jobMetadataSelect`) agar query list/detail tidak menarik kolom binary blob (`fileData`, `convertedData`, `ijazahSmaData`, `ijazahUnivData`).
- `prisma/seed.ts` — Script seeding terpisah untuk membuat `SUPER_ADMIN` awal (jika belum ada admin) dan sample `AuditLog` (dipindahkan dari `DashboardService`).
- `api/index.ts` — Entry point serverless Vercel yang me-reexport Express `app` dari `src/server`.
- `vercel.json` — Konfigurasi Vercel (`maxDuration: 60`, `memory: 1024`, rewrite ke `/api`, dan cron `/api/cron/interview-reminder` setiap 5 menit).

## File yang Diubah

### A. Keamanan
- `src/routes/auth.routes.ts` — Menambahkan `requireSuperAdmin` pada `GET /admins`, `POST /invite`, dan `DELETE /admins/:id`; menghapus route publik `POST /register`.
- `src/lib/jwt.ts` — Menghapus fallback `"Rahasia_Dapur"`; melempar `Error("JWT_SECRET wajib di-set di environment")` jika `JWT_SECRET` kosong.

### B. Optimasi Select Metadata (Anti-Blob)
- `src/services/interviews.service.ts` — Mengganti `CV: true` / `Job: true` / `CandidateForm: true` dengan metadata select di `scheduleInterview`, `updateInterview`, dan `getPublicInterview`.
- `src/services/candidateForm.service.ts` — Mengganti `CV: true` / `Job: true` dengan metadata select di `sendForm` dan `getPublicForm`, serta memakai `candidateFormMetadataSelect`.
- `src/services/export.service.ts` — Mengganti `CV: true` dengan `CV: { select: cvMetadataSelect }` dan menambahkan `take: 200` pada `exportApplicantsToExcel`.
- `src/services/applications.service.ts` — Menghapus duplikasi `cvMetadataSelect` lokal, mengimpor selector dari `src/lib/prismaSelects.ts`, dan menerapkannya di `submitApplication`, `getApplicationsByJobId`, serta `updateStatus`.

### C. Timeout Library Eksternal
- `src/lib/mailer.ts` — Menambahkan `connectionTimeout: 5000`, `greetingTimeout: 5000`, `socketTimeout: 10000` pada `transporter`.
- `src/lib/gemini.ts` — Menurunkan timeout Gemini AI dari `10000` ms menjadi `7000` ms.
- `src/lib/fonnte.ts` — Menambahkan `AbortController` dengan timeout `8000` ms dan `clearTimeout` di blok `finally`.

### D. Performa Query
- `src/services/interviews.service.ts` — Menambahkan `take: 100` pada `getAllInterviews`.
- `src/services/dashboard.service.ts` — Mengganti `findMany` seluruh `Application` dengan agregasi 7 hari terakhir via `$queryRaw` (`date_trunc('day', "appliedAt")`), mengekstrak helper `getCommonStats()`, dan menghapus seeding `AuditLog` dari `getSuperAdminStats`.

### E. Transaksi & Race Condition
- `src/services/interviews.service.ts` — Membungkus update `Interview` dan `Application` ke dalam `prisma.$transaction([...])` pada `scheduleInterview`, `updateInterview`, dan `respondPublicInterview` (pengiriman email tetap di luar transaksi).
- `src/services/auth.service.ts` — Menambahkan proteksi race condition `SUPER_ADMIN` pada `register` (downgrade ke `ADMIN` jika jumlah `SUPER_ADMIN > 1`).
- `src/services/jobs.service.ts` — Menangani error Prisma `P2002` pada `slug` di `createJob` dengan retry menggunakan suffix `Date.now()` + 3 digit random.

### F. Perbaikan Ringan
- `src/services/auth.service.ts` — Menghapus `bcrypt.hash` untuk dummy password di `inviteAdmin` (diganti string acak); menambahkan validasi expiry 7 hari (`admin.createdAt + 7 hari`) pada `verifyInviteToken` dan `activateAdmin`.
- `src/controllers/auth.controller.ts` — Menghilangkan duplikasi `data: { token, admin }` pada response `login` menjadi `{ success, message, token, admin }`.

### G. Prisma + Neon Serverless
- `package.json` — Menambahkan `@prisma/adapter-neon` dan `@neondatabase/serverless`.
- `src/lib/prisma.ts` — Menggunakan `PrismaNeon({ connectionString })` dari `@prisma/adapter-neon` dan memuat `dotenv/config` di awal modul.

### H–J. Persiapan Vercel & Batas Ukuran Upload/Response
- `src/server.ts` — Memuat `dotenv/config` di baris pertama sebelum import Prisma; membungkus `app.listen` + `startInterviewReminderScheduler()` dengan `if (!process.env.VERCEL)`; menambahkan endpoint `GET /api/cron/interview-reminder` (validasi `Bearer ${process.env.CRON_SECRET}`); menambahkan error handler `multer` di level app (mengembalikan `413` untuk `LIMIT_FILE_SIZE` dan `400` untuk format file).
- `package.json` — Menambahkan `"postinstall": "prisma generate"`, memperbarui `"build": "prisma generate && tsc"`, dan memperbarui `"start": "node dist/src/server.js"` mengikuti `rootDir: "."`.
- `tsconfig.json` — Mengubah `include` menjadi `["src", "api"]` dan `rootDir` menjadi `"."`.
- `src/routes/applications.routes.ts` — Menurunkan batas ukuran file CV menjadi `4 * 1024 * 1024` (4 MB).
- `src/routes/candidateForm.routes.ts` — Menurunkan batas ukuran file ijazah menjadi `2 * 1024 * 1024` (2 MB per file).
- `src/controllers/candidateForm.controller.ts` — Menambahkan pengecekan ukuran file maksimal 4 MB (`413`) sebelum `res.end(file.data)` di `getFormFile`.
- `src/controllers/export.controller.ts` — Menambahkan pengecekan ukuran buffer maksimal 4 MB (`413`) sebelum `res.send(buffer)` di `exportApplicants`.

## Perlu Keputusan Manual
1. **API Adapter Neon (`PrismaNeon` vs `neon()` HTTP)**:
   - Pada `@prisma/adapter-neon` versi `6.16.2` yang terpasang, `PrismaNeon` menerima `{ connectionString }` (`PoolConfig`, menggunakan WebSocket Pool `@neondatabase/serverless`), bukan fungsi `neon(url)` secara langsung (yang menyebabkan fallback ke `localhost`). Implementasi saat ini menggunakan `new PrismaNeon({ connectionString })` yang sudah teruji terkoneksi ke Neon dan mendukung `prisma.$transaction`.
2. **Auth `login` Response (`data` wrapper)**:
   - Sesuai instruksi F2, field duplikat `data: { token, admin }` dihapus dari response `POST /api/auth/login` (sekarang `{ success, message, token, admin }`). Pastikan frontend/mobile membaca `res.token` dan `res.admin`, bukan `res.data.token`.
3. **Menjalankan `npx prisma generate` / `npm run build` di Windows saat `npm run dev` aktif**:
   - Jika server lokal sedang berjalan, file `query_engine-windows.dll.node` terkunci oleh proses Node sehingga `prisma generate` mengalami `EPERM`. Hentikan proses `npm run dev` terlebih dahulu sebelum menjalankan `npm run build` atau `npx prisma generate` di lokal.
4. **Environment Variables Tambahan**:
   - Pastikan `CRON_SECRET` diisi di `.env` lokal (jika ingin menguji endpoint cron) dan di Vercel Environment Variables sebelum deploy.
   - Pastikan `DATABASE_URL` menggunakan Neon **pooled** connection string (`-pooler` di hostname).
