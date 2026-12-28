# Ringkasan Perubahan

## 1. Perbaikan Parsing CV (`unpdf`)
- **`backend/src/lib/gemini.ts`**:
  - Menghapus `pdf-parse` dan menggunakan `unpdf` (`^3.1.0`) secara konsisten melalui `await import("unpdf")` di dalam `loadUnpdf()` agar `@vercel/nft` dapat men-trace dan mem-bundle package `unpdf` ke Vercel, dengan fallback `new Function('return import("unpdf")')` untuk Node < 22.
  - Membungkus `extractTextFromPDF()` dengan `try/catch` (mengembalikan `""` jika gagal) dan mendukung input `string` path maupun `Buffer`.
  - Di `parseResumeWithGemini()`, jika ekstraksi gagal atau teks kosong, langsung memanggil `fallbackParse()` agar submit lamaran tidak gagal `500`.
- **`backend/src/types/unpdf.d.ts`**:
  - Menambahkan deklarasi tipe TypeScript untuk `unpdf` agar `await import("unpdf")` lolos `strict: true` tanpa komentar `@ts-ignore`.
- **`backend/package.json` & `backend/package-lock.json`**:
  - Menambahkan `unpdf` (`^3.1.0`) dan menghapus `pdf-parse`.

## 2. Perbaikan Download / Lihat CV (`Prisma Bytes` + Adapter Neon)
- **`backend/package.json` & `backend/package-lock.json`**:
  - Menyelaraskan `@prisma/client`, `prisma`, dan `@prisma/adapter-neon` ke versi **`6.19.2`** (sebelumnya `@prisma/client`/`prisma` `6.16.2` dengan `@prisma/adapter-neon` `7.10.1`), lalu menjalankan `npx prisma generate`. Ini mengatasi error `JS functions cannot be represented as a serde_json::Value on JsResultSet.rows` saat membaca kolom `Bytes`.
- **`backend/src/server.ts`**:
  - Memecah query `GET /api/uploads/:filename` dan `GET /api/uploads/download/:filename` menjadi 2 tahap melalui helper `serveCvFile()`:
    1. `prisma.cV.findFirst` hanya untuk metadata (`id`, `fileName`, `fileMimeType`) tanpa `fileUrl: { contains: ... }` dan tanpa kolom `Bytes`.
    2. `prisma.cV.findUnique` by `id` untuk mengambil `fileData`, lalu mengonversinya dengan `Buffer.from(cvFile.fileData)` sebelum `res.end(buf)`.
- **`backend/src/services/applications.service.ts` & `backend/src/services/candidateForm.service.ts`**:
  - Membungkus `parseResumeWithGemini()` di `submitApplication()` dengan `try/catch` agar `Application` dan `CV` (`fileData`) tetap tersimpan meski parsing gagal.
  - Menggunakan `new Uint8Array(...)` untuk input field `Bytes` agar kompatibel dengan tipe Prisma `6.19.2`.

## 3. Perbaikan Pengingat Interview WA (< 3 Jam) di Vercel
- **`backend/src/lib/interviewReminder.ts`**:
  - Menambahkan `triggerInterviewReminderIfDue()` (throttled per 60 detik) untuk memanggil `processPendingInterviewReminders()`.
- **`backend/src/services/interviews.service.ts`**:
  - Pada `scheduleInterview()`, jika jadwal interview berada dalam rentang `<= 3 jam` dari sekarang, langsung memanggil `await processPendingInterviewReminders()`.
- **`backend/src/server.ts`**:
  - Memperbaiki `/api/cron/interview-reminder`: pengecekan `CRON_SECRET` hanya dijalankan jika `process.env.CRON_SECRET` ter-set (mendukung header `Authorization: Bearer <secret>` maupun query `?secret=<secret>`).
  - Saat `process.env.VERCEL` aktif, endpoint `/api/health` dan middleware `/api/interviews`, `/api/dashboard`, `/api/applications` ikut memicu `triggerInterviewReminderIfDue()` (throttled 60 detik).

## Validasi
- `npx tsc --noEmit` dan `npm run build` lolos tanpa error.
- Uji query `Bytes` (`cV.findFirst` + `cV.findUnique`) langsung ke database Neon Postgres berhasil mengembalikan `Uint8Array` tanpa error `serde_json`.
- Uji lokal `GET /api/health`, `GET /api/cron/interview-reminder`, `GET /api/uploads/:filename`, dan `GET /api/uploads/download/:filename` berhasil `200 OK`.
- Pemeriksaan komentar (`//`, `#`, `{//}`, `/*`) pada seluruh file yang diubah bersih tanpa komentar.

## Perlu Keputusan Manual
- Di Vercel, fungsi serverless tidak memiliki background loop (`setInterval`). Selain trigger otomatis saat jadwal dibuat (< 3 jam) dan saat API diakses, untuk pengingat tepat waktu saat tidak ada traffic admin, disarankan memasang cron job eksternal (mis. cron-job.org setiap 5 menit ke `GET https://<domain-vercel>/api/cron/interview-reminder`) atau menambahkan `"crons"` di `vercel.json` jika menggunakan Vercel Pro.
