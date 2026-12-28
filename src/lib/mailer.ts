import nodemailer from "nodemailer";

const smtpHost = process.env.SMTP_HOST || "smtp.gmail.com";
const smtpPort = Number(process.env.SMTP_PORT) || 587;
const smtpUser = process.env.SMTP_USER || "";
const smtpPass = (process.env.SMTP_PASS || "").replace(/\s+/g, "");
const smtpFrom = process.env.SMTP_FROM || `"Web Lamaran Kerja" <${smtpUser}>`;

const frontendUrl = (process.env.FRONTEND_URL || "http://localhost:3000").replace(/\/$/, "");

export const transporter = nodemailer.createTransport({
  host: smtpHost,
  port: smtpPort,
  secure: smtpPort === 465,
  connectionTimeout: 5000,
  greetingTimeout: 5000,
  socketTimeout: 10000,
  auth: {
    user: smtpUser,
    pass: smtpPass,
  },
});

export async function sendAdminInviteEmail(params: {
  to: string;
  name: string;
  inviteToken: string;
}) {
  const activationUrl = `${frontendUrl}/admin/verify?token=${params.inviteToken}`;

  const html = `
    <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 16px; border: 1px solid #e2e8f0; overflow: hidden;">
      <div style="background: linear-gradient(135deg, #1d4ed8, #4338ca); padding: 32px 24px; text-align: center; color: #ffffff;">
        <h1 style="margin: 0; font-size: 24px; font-weight: 800;">Undangan Akun Administrator</h1>
        <p style="margin: 8px 0 0 0; font-size: 14px; opacity: 0.9;">ATS Recruitment System - Web Lamaran Kerja</p>
      </div>
      <div style="padding: 32px 24px; color: #1e293b;">
        <p style="font-size: 16px; font-weight: 600; margin-top: 0;">Halo, ${params.name}!</p>
        <p style="font-size: 14px; line-height: 1.6; color: #475569;">
          Anda telah diundang untuk menjadi administrator di sistem rekrutmen <strong>Web Lamaran Kerja</strong>.
          Untuk mengaktifkan akun dan membuat password baru, silakan klik tombol di bawah ini:
        </p>
        <div style="text-align: center; margin: 32px 0;">
          <a href="${activationUrl}" style="background-color: #2563eb; color: #ffffff; padding: 14px 28px; text-decoration: none; font-size: 14px; font-weight: bold; border-radius: 12px; display: inline-block; box-shadow: 0 4px 12px rgba(37, 99, 235, 0.25);">
            Aktifkan Akun Admin
          </a>
        </div>
        <p style="font-size: 12px; color: #64748b; line-height: 1.5;">
          Atau salin dan buka tautan berikut di browser Anda:<br />
          <a href="${activationUrl}" style="color: #2563eb; word-break: break-all;">${activationUrl}</a>
        </p>
        <hr style="border: none; border-top: 1px solid #f1f5f9; margin: 24px 0;" />
        <p style="font-size: 12px; color: #94a3b8; text-align: center; margin-bottom: 0;">
          Jika Anda tidak merasa meminta undangan ini, abaikan email ini dengan aman.
        </p>
      </div>
    </div>
  `;

  return transporter.sendMail({
    from: smtpFrom,
    to: params.to,
    subject: "Undangan Aktivasi Akun Admin - Web Lamaran Kerja",
    html,
  });
}

export async function sendInterviewInvitationEmail(params: {
  to: string;
  candidateName: string;
  jobTitle: string;
  interviewId: string;
  interviewDate: Date;
  meetLink?: string | null;
  stage?: string;
  additionalEmails?: string[];
}) {
  const formattedDate = params.interviewDate.toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  });

  const formattedTime = params.interviewDate.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  });

  const stageLabel =
    params.stage === "INTERVIEW_3"
      ? "Interview Tahap 3 (Final)"
      : params.stage === "INTERVIEW_2"
      ? "Interview Tahap 2 (Teknis)"
      : "Interview Tahap 1 (Screening)";

  const confirmUrl = `${frontendUrl}/interview/respond/${params.interviewId}?action=confirm`;
  const rescheduleUrl = `${frontendUrl}/interview/respond/${params.interviewId}?action=reschedule`;

  const meetLinkHtml = params.meetLink
    ? `<div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px; margin: 20px 0;">
        <p style="margin: 0 0 6px 0; font-size: 12px; font-weight: bold; text-transform: uppercase; color: #64748b;">Link Google Meet Wawancara:</p>
        <a href="${params.meetLink}" target="_blank" style="color: #2563eb; font-weight: bold; font-size: 14px; text-decoration: underline; word-break: break-all;">${params.meetLink}</a>
      </div>`
    : "";

  const html = `
    <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 16px; border: 1px solid #e2e8f0; overflow: hidden;">
      <div style="background: linear-gradient(135deg, #1d4ed8, #2563eb); padding: 32px 24px; text-align: center; color: #ffffff;">
        <span style="background: rgba(255, 255, 255, 0.2); padding: 4px 12px; border-radius: 999px; font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px;">Undangan Wawancara Resmi</span>
        <h1 style="margin: 12px 0 0 0; font-size: 22px; font-weight: 800;">${stageLabel}</h1>
        <p style="margin: 6px 0 0 0; font-size: 14px; opacity: 0.9;">Posisi: ${params.jobTitle}</p>
      </div>

      <div style="padding: 32px 24px; color: #1e293b;">
        <p style="font-size: 15px; font-weight: 600; margin-top: 0;">Yth. ${params.candidateName},</p>
        <p style="font-size: 14px; line-height: 1.6; color: #475569;">
          Terima kasih atas minat Anda bergabung bersama kami. Berdasarkan evaluasi kualifikasi CV Anda untuk posisi <strong>${params.jobTitle}</strong>, kami mengundang Anda untuk mengikuti sesi wawancara dengan jadwal berikut:
        </p>

        <div style="background: #eff6ff; border-left: 4px solid #3b82f6; border-radius: 8px; padding: 16px; margin: 20px 0;">
          <p style="margin: 0 0 8px 0; font-size: 14px; color: #1e3a8a;">
            <strong> Hari & Tanggal:</strong> ${formattedDate}
          </p>
          <p style="margin: 0; font-size: 14px; color: #1e3a8a;">
            <strong> Pukul:</strong> ${formattedTime} WIB
          </p>
        </div>

        ${meetLinkHtml}

        <p style="font-size: 13px; font-weight: 600; color: #334155; margin-bottom: 12px;">
          Mohon konfirmasikan kehadiran Anda melalui tombol di bawah ini:
        </p>

        <div style="display: flex; gap: 12px; margin: 24px 0; text-align: center;">
          <a href="${confirmUrl}" style="background-color: #059669; color: #ffffff; padding: 12px 24px; text-decoration: none; font-size: 13px; font-weight: bold; border-radius: 10px; display: inline-block; margin-right: 8px;">
            Konfirmasi Hadir
          </a>
          <a href="${rescheduleUrl}" style="background-color: #d97706; color: #ffffff; padding: 12px 24px; text-decoration: none; font-size: 13px; font-weight: bold; border-radius: 10px; display: inline-block;">
            Reschedule / Tolak
          </a>
        </div>

        <p style="font-size: 12px; color: #64748b; line-height: 1.5;">
          Harap hadir 5-10 menit sebelum waktu yang dijadwalkan dan pastikan koneksi internet, mikrofon, serta kamera berfungsi dengan baik.
        </p>

        <hr style="border: none; border-top: 1px solid #f1f5f9; margin: 24px 0;" />
        <p style="font-size: 12px; color: #94a3b8; text-align: center; margin-bottom: 0;">
          Tim Rekrutmen - Web Lamaran Kerja
        </p>
      </div>
    </div>
  `;

  const recipients = [params.to];
  if (params.additionalEmails && params.additionalEmails.length > 0) {
    recipients.push(...params.additionalEmails);
  }

  return transporter.sendMail({
    from: smtpFrom,
    to: recipients.join(", "),
    subject: `Undangan Interview: ${params.jobTitle} - ${params.candidateName}`,
    html,
  });
}

export async function sendCandidateFormEmail(params: {
  to: string;
  candidateName: string;
  jobTitle: string;
  formId: string;
}) {
  const formUrl = `${frontendUrl}/candidate-form/${params.formId}`;

  const html = `
    <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 16px; border: 1px solid #e2e8f0; overflow: hidden;">
      <div style="background: linear-gradient(135deg, #1d4ed8, #2563eb); padding: 32px 24px; text-align: center; color: #ffffff;">
        <span style="background: rgba(255, 255, 255, 0.2); padding: 4px 12px; border-radius: 999px; font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px;">Kelengkapan Data Pelamar</span>
        <h1 style="margin: 12px 0 0 0; font-size: 22px; font-weight: 800;">Form Data Pelamar</h1>
        <p style="margin: 6px 0 0 0; font-size: 14px; opacity: 0.9;">Posisi: ${params.jobTitle}</p>
      </div>

      <div style="padding: 32px 24px; color: #1e293b;">
        <p style="font-size: 15px; font-weight: 600; margin-top: 0;">Yth. ${params.candidateName},</p>
        <p style="font-size: 14px; line-height: 1.6; color: #475569;">
          Terima kasih telah mengikuti sesi wawancara sebelumnya untuk posisi <strong>${params.jobTitle}</strong> di PT 4net Prima Solusi.
          Sebelum melanjutkan ke tahap interview berikutnya, mohon konfirmasi kesediaan Anda dan lengkapi Form Data Pelamar melalui tautan di bawah ini:
        </p>

        <div style="text-align: center; margin: 28px 0;">
          <a href="${formUrl}" style="background-color: #2563eb; color: #ffffff; padding: 14px 28px; text-decoration: none; font-size: 14px; font-weight: bold; border-radius: 12px; display: inline-block; box-shadow: 0 4px 12px rgba(37, 99, 235, 0.25);">
            Buka Form Data Pelamar
          </a>
        </div>

        <p style="font-size: 12px; color: #64748b; line-height: 1.5;">
          Atau salin dan buka tautan berikut di browser Anda:<br />
          <a href="${formUrl}" style="color: #2563eb; word-break: break-all;">${formUrl}</a>
        </p>

        <hr style="border: none; border-top: 1px solid #f1f5f9; margin: 24px 0;" />
        <p style="font-size: 12px; color: #94a3b8; text-align: center; margin-bottom: 0;">
          Tim Rekrutmen - PT 4net Prima Solusi
        </p>
      </div>
    </div>
  `;

  return transporter.sendMail({
    from: smtpFrom,
    to: params.to,
    subject: `Form Data Pelamar: ${params.jobTitle} - ${params.candidateName}`,
    html,
  });
}

export async function sendAcceptanceEmail(params: {
  to: string;
  candidateName: string;
  jobTitle: string;
}) {
  const html = `
    <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 16px; border: 1px solid #e2e8f0; overflow: hidden;">
      <div style="background: linear-gradient(135deg, #059669, #10b981); padding: 32px 24px; text-align: center; color: #ffffff;">
        <span style="background: rgba(255, 255, 255, 0.2); padding: 4px 12px; border-radius: 999px; font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px;">Pengumuman Hasil Seleksi</span>
        <h1 style="margin: 12px 0 0 0; font-size: 24px; font-weight: 800;">Selamat, Anda Diterima!</h1>
        <p style="margin: 6px 0 0 0; font-size: 14px; opacity: 0.9;">Posisi: ${params.jobTitle}</p>
      </div>

      <div style="padding: 32px 24px; color: #1e293b;">
        <p style="font-size: 15px; font-weight: 600; margin-top: 0;">Yth. ${params.candidateName},</p>
        <p style="font-size: 14px; line-height: 1.6; color: #475569;">
          Selamat! Setelah melalui seluruh rangkaian proses seleksi dan wawancara untuk posisi <strong>${params.jobTitle}</strong> di <strong>PT 4net Prima Solusi</strong>, dengan senang hati kami informasikan bahwa Anda dinyatakan <strong>DITERIMA</strong>.
        </p>

        <div style="background: #ecfdf5; border-left: 4px solid #10b981; border-radius: 8px; padding: 16px; margin: 20px 0;">
          <p style="margin: 0; font-size: 14px; color: #065f46; line-height: 1.6;">
            Kami sangat antusias menyambut Anda untuk bergabung dan berkontribusi bersama tim kami. Tim HR kami akan segera menghubungi Anda terkait jadwal onboarding serta informasi administrasi selanjutnya.
          </p>
        </div>

        <p style="font-size: 13px; color: #64748b; line-height: 1.5;">
          Apabila terdapat pertanyaan sebelum hari pertama bergabung, silakan membalas email ini atau menghubungi tim rekrutmen kami.
        </p>

        <hr style="border: none; border-top: 1px solid #f1f5f9; margin: 24px 0;" />
        <p style="font-size: 12px; color: #94a3b8; text-align: center; margin-bottom: 0;">
          Tim Rekrutmen - PT 4net Prima Solusi
        </p>
      </div>
    </div>
  `;

  return transporter.sendMail({
    from: smtpFrom,
    to: params.to,
    subject: `Selamat! Anda Diterima - ${params.jobTitle} (${params.candidateName})`,
    html,
  });
}
