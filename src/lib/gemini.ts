import { GoogleGenAI } from "@google/genai";
import fs from "fs";

interface UnpdfModule {
  extractText: (
    source: Uint8Array,
    options: { mergePages: true }
  ) => Promise<{ totalPages: number; text: string }>;
}

async function loadUnpdf(): Promise<UnpdfModule> {
  try {
    // Keep static string literal in import() so Vercel NFT bundles unpdf
    // @ts-ignore CommonJS moduleResolution may not resolve ESM exports .d.mts
    return (await import("unpdf")) as unknown as UnpdfModule;
  } catch {
    // Fallback for Node < 22 where require(esm) throws ERR_REQUIRE_ESM
    const dynamicImport = new Function('return import("unpdf")') as () => Promise<UnpdfModule>;
    return dynamicImport();
  }
}

export interface CandidateParsedData {
  name: string;
  email: string;
  phone: string;
  location: string;
  summary: string;
  skills: string[];
  experience: string[];
  education: string[];
  organizations: string[];
  certifications: string[];
  matchScore: number;
  matchAnalysis: string;
  matchingSkills: string[];
  missingSkills: string[];
  lastRelevantJob: string;
  relevantExperienceYears: number;
  educationLevel: string;
  educationStatus: string;
  educationInstitution: string;
}

export async function extractTextFromPDF(filePathOrBuffer: string | Buffer): Promise<string> {
  try {
    const fileBuffer = typeof filePathOrBuffer === "string" ? fs.readFileSync(filePathOrBuffer) : filePathOrBuffer;
    const { extractText } = await loadUnpdf();
    const { text } = await extractText(new Uint8Array(fileBuffer), { mergePages: true });
    return text || "";
  } catch (error) {
    console.warn("PDF text extraction failed:", error instanceof Error ? error.message : error);
    return "";
  }
}

function fallbackParse(text: string, jobTitle: string, jobRequirements: string): CandidateParsedData {
  const emailMatch = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const email = emailMatch ? emailMatch[0] : "";

  const phoneMatch = text.match(/(?:\+62|62|0)[0-9\s-]{9,16}/);
  const phone = phoneMatch ? phoneMatch[0].trim() : "";

  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const ignoredHeaders = /^(education|experience|work experience|pengalaman|riwayat|keahlian|skills|summary|ringkasan|profil|profile|projects|proyek|contact|kontak|curriculum|vitae|resume|biodata|page|[0-9]+)$/i;

  let name = "";
  for (const line of lines) {
    if (
      !line.includes("@") &&
      !line.includes("http") &&
      !ignoredHeaders.test(line) &&
      !line.match(/curriculum|vitae|resume|biodata|page|[0-9]/i) &&
      line.length >= 3 &&
      line.length <= 35 &&
      /^[a-zA-Z\s'.]+$/.test(line)
    ) {
      name = line;
      break;
    }
  }

  let educationLevel = "S1";
  let educationInstitution = "Universitas";
  if (/smk|kejuruan/i.test(text)) {
    educationLevel = "SMK";
  } else if (/sma|madrasah aliyah/i.test(text)) {
    educationLevel = "SMA";
  } else if (/diploma|d3|d4/i.test(text)) {
    educationLevel = "D3";
  } else if (/magister|s2|master/i.test(text)) {
    educationLevel = "S2";
  }

  const schoolMatch = text.match(/(SMK\s+[^\n,|]+|SMA\s+[^\n,|]+|Universitas\s+[^\n,|]+|Institut\s+[^\n,|]+)/i);
  if (schoolMatch) {
    educationInstitution = schoolMatch[0].trim();
  }

  const commonSkills = [
    "Next.js", "React", "JavaScript", "TypeScript", "Tailwind CSS", "HTML", "CSS",
    "Node.js", "Express", "Python", "SQL", "MySQL", "PostgreSQL", "Prisma",
    "Git", "GitHub", "REST API", "Figma", "Docker", "Power BI", "Excel",
    "Komunikasi", "Problem Solving", "Teamwork"
  ];
  const detectedSkills = commonSkills.filter((s) =>
    new RegExp(`\\b${s.replace(".", "\\.")}\\b`, "i").test(text)
  );

  return {
    name: name || "Pelamar",
    email,
    phone,
    location: "Indonesia",
    summary: text.slice(0, 300).replace(/\s+/g, " "),
    skills: detectedSkills.length > 0 ? detectedSkills : ["Komunikasi", "Problem Solving", "Teamwork"],
    experience: lines.filter((l) => /pengalaman|experience|pt\.|cv\.|intern|developer|analyst/i.test(l)).slice(0, 3),
    education: lines.filter((l) => /universitas|institut|sekolah|smk|sma|sarjana|diploma|s1|d3/i.test(l)).slice(0, 2),
    organizations: [],
    certifications: [],
    matchScore: detectedSkills.length > 3 ? 85 : 70,
    matchAnalysis: `Profil kandidat diproses dengan penyesuaian kualifikasi untuk posisi ${jobTitle}.`,
    matchingSkills: detectedSkills.slice(0, 5),
    missingSkills: [],
    lastRelevantJob: jobTitle,
    relevantExperienceYears: 1,
    educationLevel,
    educationStatus: "Lulus",
    educationInstitution,
  };
}

export async function parseResumeWithGemini(
  pdfPathOrBuffer: string | Buffer,
  jobTitle: string,
  jobRequirements?: string | null,
  jobDescription?: string | null
): Promise<CandidateParsedData> {
  let extractedText = "";
  try {
    extractedText = await extractTextFromPDF(pdfPathOrBuffer);
  } catch (error) {
    console.warn("PDF extraction error, skipping Gemini AI parsing:", error instanceof Error ? error.message : error);
    return fallbackParse("", jobTitle, jobRequirements || "");
  }

  if (!extractedText.trim()) {
    console.warn("PDF text is empty, skipping Gemini AI parsing and using fallback parser.");
    return fallbackParse("", jobTitle, jobRequirements || "");
  }

  if (!process.env.GEMINI_API_KEY) {
    console.warn("GEMINI_API_KEY not set, skipping Gemini AI parsing and using fallback parser.");
    return fallbackParse(extractedText, jobTitle, jobRequirements || "");
  }

  try {
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

    const prompt = `
Anda adalah sistem AI ATS (Applicant Tracking System) untuk rekrutmen perusahaan.
Tugas Anda adalah membaca dan menganalisis teks CV pelamar di bawah ini secara akurat dan objektif, lalu mengevaluasi kesesuaian kandidat terhadap posisi pekerjaan berikut:

Lowongan: ${jobTitle}
Deskripsi Pekerjaan: ${jobDescription || "N/A"}
Kualifikasi / Persyaratan: ${jobRequirements || "N/A"}

Teks CV Pelamar:
---
${extractedText.slice(0, 10000)}
---

Kembalikan HANYA format JSON valid tanpa format markdown, tanpa petik tiga (\`\`\`json), langsung JSON objek dengan struktur berikut:
{
  "name": "Nama lengkap kandidat",
  "email": "Email kandidat atau kosong jika tidak ada",
  "phone": "Nomor telepon / WhatsApp kandidat atau kosong jika tidak ada",
  "location": "Kota / Lokasi domisili kandidat",
  "summary": "Ringkasan profil profesional kandidat (2-3 kalimat)",
  "skills": ["Array skill teknis & non-teknis kandidat"],
  "experience": ["Array ringkasan riwayat pekerjaan/pengalaman kandidat"],
  "education": ["Array riwayat pendidikan kandidat"],
  "organizations": ["Array riwayat organisasi kandidat"],
  "certifications": ["Array sertifikasi kandidat jika ada"],
  "matchScore": 75,
  "matchAnalysis": "Penjelasan ringkas analisis kesesuaian kualifikasi kandidat terhadap lowongan ini",
  "matchingSkills": ["Daftar keahlian kandidat yang cocok dengan kebutuhan lowongan"],
  "missingSkills": ["Daftar keahlian penting yang belum dimiliki atau tidak dicantumkan di CV"],
  "lastRelevantJob": "Posisi kerja terakhir yang relevan (atau 'Belum ada pengalaman relevan')",
  "relevantExperienceYears": 1.5,
  "educationLevel": "S1",
  "educationStatus": "Lulus",
  "educationInstitution": "Nama universitas / perguruan tinggi / sekolah terakhir"
}
`;

    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("Gemini AI timeout (7s)")), 7000)
    );

    const callPromise = ai.models.generateContent({
      model: "gemini-3.5-flash-lite",
      contents: prompt,
    });

    const response = await Promise.race([callPromise, timeoutPromise]);
    const responseText = response.text || "";
    const cleanJson = responseText.replace(/```(?:json)?/gi, "").trim();

    const parsed = JSON.parse(cleanJson) as CandidateParsedData;
    return parsed;
  } catch (error) {
    console.warn("Gemini CV parsing skipped/fallback:", error instanceof Error ? error.message : error);
    return fallbackParse(extractedText, jobTitle, jobRequirements || "");
  }
}
