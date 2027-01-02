// تخزين الملفات على Supabase Storage (حاوية خاصة).
// تبقى روابط الملفات بصيغة /manus-storage/{key} كي تعمل الروابط المحفوظة سابقاً في قاعدة البيانات،
// ويحوّلها الخادم إلى رابط مؤقت موقّع.

const SIGNED_URL_TTL_SECONDS = 60 * 60;

// مفاتيح Supabase الجديدة (sb_secret_) ليست JWT، فتُرسل في apikey وحده.
function storageAuthHeaders(key: string): Record<string, string> {
  return key.startsWith("sb_")
    ? { apikey: key }
    : { apikey: key, Authorization: `Bearer ${key}` };
}

function getStorageConfig() {
  const baseUrl = process.env.SUPABASE_URL?.replace(/\/+$/, "");
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!baseUrl || !secretKey) {
    throw new Error(
      "Storage config missing: set SUPABASE_URL and SUPABASE_SECRET_KEY"
    );
  }
  return {
    apiUrl: `${baseUrl}/storage/v1`,
    bucket: process.env.SUPABASE_STORAGE_BUCKET || "masdar-files",
    headers: storageAuthHeaders(secretKey),
  };
}

function normalizeKey(relKey: string): string {
  const key = relKey.replace(/^\/+/, "");
  if (key.split("/").some(part => part === ".." || part === ".")) {
    throw new Error("Invalid storage key");
  }
  return key;
}

function encodeKey(key: string): string {
  return key.split("/").map(encodeURIComponent).join("/");
}

function appendHashSuffix(relKey: string): string {
  const hash = crypto.randomUUID().replace(/-/g, "").slice(0, 8);
  const lastDot = relKey.lastIndexOf(".");
  if (lastDot === -1) return `${relKey}_${hash}`;
  return `${relKey.slice(0, lastDot)}_${hash}${relKey.slice(lastDot)}`;
}

export async function storagePut(
  relKey: string,
  data: Buffer | Uint8Array | string,
  contentType = "application/octet-stream"
): Promise<{ key: string; url: string }> {
  const { apiUrl, bucket, headers } = getStorageConfig();
  // Supabase لا يقبل الأحرف غير اللاتينية في مفاتيح الملفات.
  const key = appendHashSuffix(
    normalizeKey(relKey).replace(/[^A-Za-z0-9/._-]/g, "_")
  );
  const response = await fetch(
    `${apiUrl}/object/${bucket}/${encodeKey(key)}`,
    {
      method: "POST",
      headers: { ...headers, "Content-Type": contentType },
      body: new Blob([data as BlobPart], { type: contentType }),
    }
  );
  if (!response.ok) {
    const message = await response.text().catch(() => response.statusText);
    throw new Error(`Storage upload failed (${response.status}): ${message}`);
  }
  return { key, url: `/manus-storage/${key}` };
}

export async function storageGet(
  relKey: string
): Promise<{ key: string; url: string }> {
  const key = normalizeKey(relKey);
  return { key, url: `/manus-storage/${key}` };
}

export async function storageGetSignedUrl(relKey: string): Promise<string> {
  const { apiUrl, bucket, headers } = getStorageConfig();
  const response = await fetch(
    `${apiUrl}/object/sign/${bucket}/${encodeKey(normalizeKey(relKey))}`,
    {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ expiresIn: SIGNED_URL_TTL_SECONDS }),
    }
  );
  if (!response.ok) {
    const message = await response.text().catch(() => response.statusText);
    throw new Error(
      `Storage signed URL failed (${response.status}): ${message}`
    );
  }
  const { signedURL } = (await response.json()) as { signedURL: string };
  return `${apiUrl}${signedURL}`;
}
