# Ringkasan Perubahan (Vercel Serverless Cold-Start & PDF Parsing Fix)

## Akar Masalah
- `backend/src/lib/gemini.ts` sebelumnya memuat `pdf-parse` di top-level (`const { PDFParse } = require("pdf-parse");`).
- Saat cold start di Vercel Serverless, `api/index.ts` -> `src/server.ts` -> `applications.routes.ts` -> `src/lib/gemini.ts` memicu inisialisasi `pdf-parse` / `pdfjs-dist` yang mencoba memuat native dependency `@napi-rs/canvas`, sehingga memunculkan warning berulang dan menyebabkan `500 FUNCTION_INVOCATION_FAILED`.

## Perubahan yang Dilakukan

### 1. `backend/src/lib/gemini.ts`
- **Mengganti `pdf-parse` dengan `unpdf` (Opsi A3)** yang pure-JS serverless-friendly tanpa native dependency `@napi-rs/canvas`.
- **Lazy dynamic ESM import**: `unpdf` di-import secara dinamis hanya di dalam `extractTextFromPDF()` menggunakan `new Function('return import("unpdf")')` agar kompatibel dengan output CommonJS (`tsconfig.json`) sekaligus tidak berjalan saat module init / cold start.
- **Error handling & fallback aman**:
  - `extractTextFromPDF()` tetap mendukung input `string` (path file) maupun `Buffer`, serta dibungkus `try/catch` yang mencatat warning dan mengembalikan `""` jika ekstraksi gagal.
  - `parseResumeWithGemini()` membungkus pemanggilan `extractTextFromPDF()` dengan `try/catch`, dan jika ekstraksi gagal atau teks PDF kosong, mencatat warning (`console.warn`) lalu langsung menggunakan `fallbackParse("", jobTitle, jobRequirements || "")` agar request submit lamaran tidak gagal `500`.

### 2. `backend/package.json` & `backend/package-lock.json`
- Menambahkan dependency `unpdf` (`^3.1.0`).
- Menghapus dependency `pdf-parse` karena sudah tidak digunakan.

### 3. Verifikasi File Cold-Start Lainnya (Tidak Diubah karena Sudah Sesuai)
- `backend/src/server.ts`: `app.listen()` dan `startInterviewReminderScheduler()` sudah berada di dalam guard `if (!process.env.VERCEL)` serta mengekspor `export default app`.
- `backend/api/index.ts`: Sudah hanya berisi `import app from "../src/server"; export default app;` tanpa `app.listen`.
- `backend/src/lib/prisma.ts`: Sudah menggunakan `PrismaNeon({ connectionString })` tanpa koneksi TCP tambahan di top-level, dan `DATABASE_URL` menggunakan pooled connection string Neon.

## Validasi yang Dijalankan
- `npx tsc --noEmit` — lolos tanpa error (`strict: true`).
- `npm run build` (`prisma generate && tsc`) — lolos tanpa error.
- Simulasi cold start `VERCEL=1` pada `dist/api/index.js` — berhasil load tanpa warning `@napi-rs/canvas` dan tanpa error.
- Uji `extractTextFromPDF` dengan buffer PDF valid (via `pdfkit`) — berhasil mengekstrak teks.
- Uji `extractTextFromPDF` dan `parseResumeWithGemini` dengan buffer PDF invalid — tidak crash, fallback parser berjalan normal.
- Uji server lokal (`dist/src/server.js`) dan `GET /api/health` — mengembalikan status `200` (`"healthy"`).

## Perlu Keputusan Manual
- Tidak ada perubahan kontrak API. Penanda bahwa parsing AI di-skip saat PDF gagal/kosong dicatat melalui `console.warn` di server log agar tidak mengubah struktur response ke FE/mobile. Jika ke depan dibutuhkan field khusus di response API (mis. `aiSkipped: true`), perlu disepakati dengan tim FE/mobile terlebih dahulu.
- Jika environment lokal/Vercel menggunakan `npm run dev` atau deploy ulang ke Vercel, pastikan `DATABASE_URL` dan `GEMINI_API_KEY` tetap terpasang di Environment Variables Vercel.
