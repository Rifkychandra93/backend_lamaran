import crypto from "crypto";
import { prisma } from "../lib/prisma";
import { cvMetadataSelect, candidateFormMetadataSelect } from "../lib/prismaSelects";
import { sendCandidateFormEmail } from "../lib/mailer";
import { ApplicationStatus } from "@prisma/client";

const frontendUrl = (process.env.FRONTEND_URL || "http://localhost:3000").replace(/\/$/, "");

export function formatCandidateForm(form: any) {
  if (!form) return null;
  return {
    id: form.id,
    applicationId: form.applicationId,
    status: form.status,
    willContinue: form.willContinue,
    declineReason: form.declineReason,
    emailSent: form.emailSent,
    sentAt: form.sentAt,
    respondedAt: form.respondedAt,
    submittedAt: form.submittedAt,
    formData: form.formData,
    ijazahSmaFileName: form.ijazahSmaFileName,
    ijazahUnivFileName: form.ijazahUnivFileName,
    formUrl: `${frontendUrl}/candidate-form/${form.id}`,
  };
}

const REQUIRED_SECTIONS: { section: string; fields: { key: string; label: string }[] }[] = [
  {
    section: "Data Pribadi",
    fields: [
      { key: "nama", label: "Nama" },
      { key: "tempatLahir", label: "Tempat Lahir" },
      { key: "tanggalLahir", label: "Tanggal Lahir" },
      { key: "jenisKelamin", label: "Jenis Kelamin" },
      { key: "statusPernikahan", label: "Status Pernikahan" },
      { key: "jumlahAnak", label: "Jumlah Anak" },
      { key: "alamatTinggal", label: "Alamat Tinggal Saat Ini" },
      { key: "agama", label: "Agama" },
      { key: "noHandphone", label: "No Handphone" },
      { key: "bersediaClient", label: "Bersedia ditempatkan di Client" },
      { key: "email", label: "Email" },
      { key: "memilikiLaptop", label: "Memiliki Laptop Pribadi" },
      { key: "posisiPekerjaan", label: "Posisi Pekerjaan" },
      { key: "gajiDiinginkan", label: "Gaji yang di Inginkan" },
      { key: "statusKepegawaian", label: "Status Kepegawaian" },
    ],
  },
  {
    section: "Riwayat Pendidikan",
    fields: [
      { key: "tingkatPendidikan", label: "Tingkat Pendidikan" },
      { key: "namaSekolahSma", label: "Nama Sekolah SMA/SMK" },
      { key: "namaUniversitas", label: "Nama Universitas" },
      { key: "jurusan", label: "Jurusan SMK/Universitas" },
    ],
  },
  {
    section: "Pengalaman Bekerja",
    fields: [
      { key: "pengalaman1Perusahaan", label: "Pengalaman Bekerja - Nama Perusahaan" },
      { key: "pengalaman1Jabatan", label: "Pengalaman Bekerja - Jabatan" },
      { key: "pengalaman1TahunMasuk", label: "Pengalaman Bekerja - Tahun Masuk" },
      { key: "pengalaman1TahunKeluar", label: "Pengalaman Bekerja - Tahun Keluar" },
      { key: "pengalaman1AlasanBerhenti", label: "Pengalaman Bekerja - Alasan Berhenti" },
      { key: "pengalaman1GajiTerakhir", label: "Pengalaman Bekerja - Gaji Terakhir" },
    ],
  },
  {
    section: "Pengalaman Bekerja 2",
    fields: [
      { key: "pengalaman2Perusahaan", label: "Pengalaman Bekerja 2 - Nama Perusahaan" },
      { key: "pengalaman2Jabatan", label: "Pengalaman Bekerja 2 - Jabatan" },
      { key: "pengalaman2TahunMasuk", label: "Pengalaman Bekerja 2 - Tahun Masuk" },
      { key: "pengalaman2TahunKeluar", label: "Pengalaman Bekerja 2 - Tahun Keluar" },
      { key: "pengalaman2AlasanBerhenti", label: "Pengalaman Bekerja 2 - Alasan Berhenti" },
      { key: "pengalaman2GajiTerakhir", label: "Pengalaman Bekerja 2 - Gaji Terakhir" },
    ],
  },
  {
    section: "Pengalaman Bekerja 3",
    fields: [
      { key: "pengalaman3Perusahaan", label: "Pengalaman Bekerja 3 - Nama Perusahaan" },
      { key: "pengalaman3Jabatan", label: "Pengalaman Bekerja 3 - Jabatan" },
      { key: "pengalaman3TahunMasuk", label: "Pengalaman Bekerja 3 - Tahun Masuk" },
      { key: "pengalaman3TahunKeluar", label: "Pengalaman Bekerja 3 - Tahun Keluar" },
      { key: "pengalaman3AlasanBerhenti", label: "Pengalaman Bekerja 3 - Alasan Berhenti" },
      { key: "pengalaman3GajiTerakhir", label: "Pengalaman Bekerja 3 - Gaji Terakhir" },
    ],
  },
  {
    section: "Informasi Keluarga",
    fields: [
      { key: "usiaAyah", label: "Usia Ayah" },
      { key: "pekerjaanAyah", label: "Pekerjaan Ayah" },
      { key: "namaIbu", label: "Nama Ibu" },
      { key: "tempatLahirIbu", label: "Tempat Lahir Ibu" },
      { key: "tanggalLahirIbu", label: "Tanggal Lahir Ibu" },
      { key: "usiaIbu", label: "Usia Ibu" },
      { key: "pekerjaanIbu", label: "Pekerjaan Ibu" },
      { key: "banyakSaudara", label: "Banyak Saudara" },
    ],
  },
  {
    section: "Pengalaman Organisasi",
    fields: [{ key: "namaOrganisasi", label: "Nama Organisasi" }],
  },
  {
    section: "Informasi Lain",
    fields: [
      { key: "kontakDaruratNama", label: "Informasi Lain - Nama" },
      { key: "kontakDaruratHp", label: "Informasi Lain - No Handphone" },
      { key: "kontakDaruratHubungan", label: "Informasi Lain - Hubungan" },
    ],
  },
  {
    section: "Reference Check",
    fields: [
      { key: "ref1Perusahaan", label: "Reference Check - Nama Perusahaan" },
      { key: "ref1Atasan", label: "Reference Check - Nama Atasan Langsung/HR" },
      { key: "ref1Jabatan", label: "Reference Check - Jabatan" },
      { key: "ref1Email", label: "Reference Check - Email" },
      { key: "ref1Hp", label: "Reference Check - No Hp" },
    ],
  },
  {
    section: "Reference Check 2",
    fields: [
      { key: "ref2Perusahaan", label: "Reference Check 2 - Nama Perusahaan" },
      { key: "ref2Atasan", label: "Reference Check 2 - Nama Atasan Langsung/HR" },
      { key: "ref2Jabatan", label: "Reference Check 2 - Jabatan" },
      { key: "ref2Email", label: "Reference Check 2 - Email" },
      { key: "ref2Hp", label: "Reference Check 2 - No Hp" },
    ],
  },
];

export class CandidateFormService {
  static async sendForm(applicationId: string) {
    const application = await prisma.application.findUnique({
      where: { id: applicationId },
      include: {
        Job: { select: { id: true, title: true } },
        CV: { select: cvMetadataSelect },
        CandidateForm: { select: { id: true, status: true } },
      },
    });

    if (!application) {
      throw { status: 404, message: "Data lamaran tidak ditemukan" };
    }

    if (!application.CV?.email) {
      throw { status: 400, message: "Email pelamar tidak tersedia pada data CV" };
    }

    if (application.CandidateForm?.status === "SUBMITTED") {
      throw { status: 400, message: "Pelamar sudah mengisi dan mengirimkan formulir data pelamar" };
    }

    const formId = application.CandidateForm?.id || crypto.randomUUID();

    let savedForm = await prisma.candidateForm.upsert({
      where: { applicationId },
      create: {
        id: formId,
        applicationId,
        status: "SENT",
        emailSent: false,
        sentAt: new Date(),
        updatedAt: new Date(),
      },
      update: {
        status: "SENT",
        willContinue: null,
        declineReason: null,
        respondedAt: null,
        emailSent: false,
        sentAt: new Date(),
        updatedAt: new Date(),
      },
    });

    let emailSent = false;
    try {
      await sendCandidateFormEmail({
        to: application.CV.email,
        candidateName: application.CV.name || "Kandidat",
        jobTitle: application.Job?.title || "Lowongan Pekerjaan",
        formId: savedForm.id,
      });
      emailSent = true;
      savedForm = await prisma.candidateForm.update({
        where: { id: savedForm.id },
        data: { emailSent: true, updatedAt: new Date() },
      });
    } catch (emailErr) {
      console.error("Gagal mengirim email form data pelamar:", emailErr);
    }

    return {
      form: formatCandidateForm(savedForm),
      emailSent,
    };
  }

  static async getPublicForm(formId: string) {
    const form = await prisma.candidateForm.findUnique({
      where: { id: formId },
      include: {
        Application: {
          include: {
            Job: { select: { id: true, title: true } },
            CV: { select: cvMetadataSelect },
          },
        },
      },
    });

    if (!form) {
      throw {
        status: 404,
        message: "Formulir tidak ditemukan atau link tidak valid",
      };
    }

    return {
      id: form.id,
      status: form.status,
      willContinue: form.willContinue,
      declineReason: form.declineReason,
      sentAt: form.sentAt.toISOString(),
      respondedAt: form.respondedAt?.toISOString() || null,
      submittedAt: form.submittedAt?.toISOString() || null,
      candidateName: form.Application?.CV?.name || "Kandidat",
      candidateEmail: form.Application?.CV?.email || "",
      jobTitle: form.Application?.Job?.title || "Lowongan Pekerjaan",
      applicationStatus: form.Application?.status,
    };
  }

  static async respondDecision(
    formId: string,
    data: { willContinue: boolean; declineReason?: string }
  ) {
    const form = await prisma.candidateForm.findUnique({
      where: { id: formId },
      include: { Application: true },
    });

    if (!form) {
      throw { status: 404, message: "Formulir tidak ditemukan" };
    }

    if (form.status === "SUBMITTED") {
      throw { status: 400, message: "Formulir sudah diisi dan dikirim sebelumnya" };
    }

    if (typeof data.willContinue !== "boolean") {
      throw { status: 400, message: "Pilihan konfirmasi wajib dipilih" };
    }

    if (!data.willContinue) {
      await prisma.candidateForm.update({
        where: { id: formId },
        data: {
          status: "DECLINED",
          willContinue: false,
          declineReason: data.declineReason?.trim() || null,
          respondedAt: new Date(),
          updatedAt: new Date(),
        },
      });

      await prisma.application.update({
        where: { id: form.applicationId },
        data: {
          status: ApplicationStatus.NOT_CONTINUING,
          updatedAt: new Date(),
        },
      });

      return {
        status: "DECLINED",
        message: "Konfirmasi Anda untuk tidak melanjutkan telah disimpan",
      };
    }

    await prisma.candidateForm.update({
      where: { id: formId },
      data: {
        status: "CONTINUING",
        willContinue: true,
        declineReason: null,
        respondedAt: new Date(),
        updatedAt: new Date(),
      },
    });

    return {
      status: "CONTINUING",
      message: "Konfirmasi melanjutkan berhasil disimpan",
    };
  }

  static async submitPublicForm(
    formId: string,
    rawFormData: any,
    files: {
      ijazahSma?: Express.Multer.File;
      ijazahUniv?: Express.Multer.File;
    }
  ) {
    const form = await prisma.candidateForm.findUnique({
      where: { id: formId },
    });

    if (!form) {
      throw { status: 404, message: "Formulir tidak ditemukan" };
    }

    if (form.status === "DECLINED") {
      throw {
        status: 400,
        message: "Anda telah memilih untuk tidak melanjutkan ke tahap berikutnya",
      };
    }

    if (form.status === "SUBMITTED") {
      throw {
        status: 400,
        message: "Formulir data pelamar sudah dikirimkan sebelumnya",
      };
    }

    let parsedData: Record<string, any> = {};
    if (typeof rawFormData === "string") {
      try {
        parsedData = JSON.parse(rawFormData);
      } catch {
        throw { status: 400, message: "Format data formulir tidak valid" };
      }
    } else if (rawFormData && typeof rawFormData === "object") {
      parsedData = rawFormData;
    }

    for (const group of REQUIRED_SECTIONS) {
      for (const field of group.fields) {
        const value = parsedData[field.key];
        const isEmpty =
          value === undefined ||
          value === null ||
          (typeof value === "string" && value.trim() === "") ||
          (Array.isArray(value) && value.length === 0);

        if (isEmpty) {
          throw {
            status: 400,
            message: `Field "${field.label}" pada bagian ${group.section} wajib diisi`,
          };
        }
      }
    }

    if (
      parsedData.banyakSaudara === "Lainnya" &&
      (!parsedData.banyakSaudaraLainnya || String(parsedData.banyakSaudaraLainnya).trim() === "")
    ) {
      throw {
        status: 400,
        message: "Isian Banyak Saudara (Lainnya) wajib diisi",
      };
    }

    const updated = await prisma.candidateForm.update({
      where: { id: formId },
      data: {
        status: "SUBMITTED",
        willContinue: true,
        respondedAt: form.respondedAt || new Date(),
        submittedAt: new Date(),
        formData: parsedData,
        ...(files.ijazahSma && {
          ijazahSmaFileName: files.ijazahSma.originalname,
          ijazahSmaMimeType: files.ijazahSma.mimetype || "application/pdf",
          ijazahSmaData: new Uint8Array(files.ijazahSma.buffer),
        }),
        ...(files.ijazahUniv && {
          ijazahUnivFileName: files.ijazahUniv.originalname,
          ijazahUnivMimeType: files.ijazahUniv.mimetype || "application/pdf",
          ijazahUnivData: new Uint8Array(files.ijazahUniv.buffer),
        }),
        updatedAt: new Date(),
      },
      select: candidateFormMetadataSelect,
    });

    return formatCandidateForm(updated);
  }

  static async getAdminResponse(applicationId: string) {
    const form = await prisma.candidateForm.findUnique({
      where: { applicationId },
      select: candidateFormMetadataSelect,
    });

    return formatCandidateForm(form);
  }

  static async getFormFile(formId: string, type: "sma" | "univ") {
    const form = await prisma.candidateForm.findUnique({
      where: { id: formId },
      select: {
        id: true,
        ijazahSmaFileName: true,
        ijazahSmaMimeType: true,
        ijazahSmaData: true,
        ijazahUnivFileName: true,
        ijazahUnivMimeType: true,
        ijazahUnivData: true,
      },
    });

    if (!form) {
      throw { status: 404, message: "Data formulir tidak ditemukan" };
    }

    if (type === "sma") {
      if (!form.ijazahSmaData) {
        throw { status: 404, message: "File Ijazah SMK/SMA tidak ditemukan" };
      }
      return {
        fileName: form.ijazahSmaFileName || "ijazah-sma.pdf",
        mimeType: form.ijazahSmaMimeType || "application/pdf",
        data: form.ijazahSmaData,
      };
    }

    if (!form.ijazahUnivData) {
      throw { status: 404, message: "File Ijazah Universitas tidak ditemukan" };
    }

    return {
      fileName: form.ijazahUnivFileName || "ijazah-universitas.pdf",
      mimeType: form.ijazahUnivMimeType || "application/pdf",
      data: form.ijazahUnivData,
    };
  }
}
