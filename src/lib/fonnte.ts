export function normalizePhoneNumber(phone?: string | null): string | null {
  if (!phone) {
    return null;
  }

  const digits = phone.replace(/\D/g, "");
  if (digits.length < 9) {
    return null;
  }

  if (digits.startsWith("0")) {
    return `62${digits.slice(1)}`;
  }

  if (digits.startsWith("8")) {
    return `62${digits}`;
  }

  return digits;
}

export async function sendFonnteWhatsApp(params: {
  target: string;
  message: string;
}): Promise<{ status: boolean; [key: string]: unknown }> {
  const token = process.env.FONNTE_TOKEN;
  if (!token) {
    throw new Error("FONNTE_TOKEN is not configured");
  }

  const normalizedTarget = normalizePhoneNumber(params.target);
  if (!normalizedTarget) {
    throw new Error("Invalid target phone number");
  }

  const formData = new FormData();
  formData.append("target", normalizedTarget);
  formData.append("message", params.message);
  formData.append("countryCode", "62");

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000);

  let response: Response;
  try {
    response = await fetch("https://api.fonnte.com/send", {
      method: "POST",
      headers: {
        Authorization: token,
      },
      body: formData,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeoutId);
  }

  const data = (await response.json()) as {
    status: boolean;
    reason?: string;
    [key: string]: unknown;
  };

  if (!response.ok || !data.status) {
    throw new Error(data.reason || `Fonnte API error (${response.status})`);
  }

  return data;
}
