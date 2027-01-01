/** نقل صور الأصناف من Smartlife: يجلب الخادم الصورة من مسارها العام ويصغّرها قبل حفظها. */
const SMARTLIFE_UPLOADS = "https://smarterp.top/assets/uploads/";
const MAX_SOURCE_BYTES = 15 * 1024 * 1024;

/** اسم ملف فقط: لا مسارات ولا عناوين، حتى لا يُستخدم الخادم لجلب روابط أخرى. */
export const SMARTLIFE_IMAGE_NAME = /^[A-Za-z0-9_-]{1,100}\.(png|jpe?g|webp)$/i;

export async function fetchSmartlifeImage(fileName: string): Promise<Buffer> {
  if (!SMARTLIFE_IMAGE_NAME.test(fileName)) throw new Error("اسم ملف الصورة غير صالح");
  const response = await fetch(`${SMARTLIFE_UPLOADS}${fileName}`, {
    redirect: "error",
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`تعذر جلب الصورة (${response.status})`);
  if (Number(response.headers.get("content-length") ?? 0) > MAX_SOURCE_BYTES) {
    throw new Error("حجم الصورة الأصلية كبير جداً");
  }
  const source = Buffer.from(await response.arrayBuffer());
  if (source.length > MAX_SOURCE_BYTES) throw new Error("حجم الصورة الأصلية كبير جداً");
  const { default: sharp } = await import("sharp");
  // rotate() يطبّق اتجاه التصوير المحفوظ في صور الهاتف قبل إزالة بياناته.
  return sharp(source)
    .rotate()
    .resize({ width: 1000, height: 1000, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer();
}
