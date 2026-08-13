/**
 * ضغط صورة محلياً قبل الرفع. يحافظ على وضوح مناسب للشاشات مع تقليل البيانات
 * المرسلة، ولا يرسل أي بايت إلى الشبكة أثناء المعالجة.
 */
export type ImageMimeType = "image/png" | "image/jpeg" | "image/webp";

export type CompressedImage = {
  file: File;
  mimeType: ImageMimeType;
  originalSize: number;
  compressedSize: number;
  wasCompressed: boolean;
};

export const MAX_IMAGE_DIMENSION = 1600;
export const IMAGE_COMPRESSION_QUALITY = 0.82;
const MIN_SIZE_TO_COMPRESS = 280 * 1024;

const jpegName = (name: string) => {
  const base = name.replace(/\.[^/.]+$/, "").trim() || "image";
  return `${base}.jpg`;
};

const loadImage = (file: File) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    const url = URL.createObjectURL(file);
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("تعذر قراءة الصورة"));
    };
    image.src = url;
  });

const canvasToBlob = (canvas: HTMLCanvasElement) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", IMAGE_COMPRESSION_QUALITY));

/** يعيد الملف الأصلي عندما لا يكون الضغط مفيداً أو غير مدعوم في المتصفح. */
export async function compressImageFile(file: File): Promise<CompressedImage> {
  const original = {
    file,
    mimeType: file.type as ImageMimeType,
    originalSize: file.size,
    compressedSize: file.size,
    wasCompressed: false,
  };

  if (!file.type.startsWith("image/") || file.size < MIN_SIZE_TO_COMPRESS) return original;

  try {
    const image = await loadImage(file);
    const scale = Math.min(1, MAX_IMAGE_DIMENSION / Math.max(image.naturalWidth, image.naturalHeight));
    const width = Math.max(1, Math.round(image.naturalWidth * scale));
    const height = Math.max(1, Math.round(image.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) return original;

    // خلفية بيضاء تجعل ملفات PNG الشفافة مناسبة لتحويل JPEG الأصغر حجماً.
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);
    const blob = await canvasToBlob(canvas);
    if (!blob || blob.size >= file.size) return original;

    const compressedFile = new File([blob], jpegName(file.name), {
      type: "image/jpeg",
      lastModified: file.lastModified,
    });
    return {
      file: compressedFile,
      mimeType: "image/jpeg",
      originalSize: file.size,
      compressedSize: compressedFile.size,
      wasCompressed: true,
    };
  } catch {
    return original;
  }
}
