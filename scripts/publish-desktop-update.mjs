import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, statSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import "dotenv/config";

const root = process.cwd();
// كل دورة إصدار عادية ترفع patch تلقائياً حتى لا يُعاد نشر نفس إصدار EXE.
// يمكن تمرير --bump minor أو --bump major للإصدارات الكبيرة.
const bump = process.argv.includes("--bump")
  ? process.argv[process.argv.indexOf("--bump") + 1]
  : "patch";
const requireEnv = name => {
  const value = process.env[name];
  if (!value) throw new Error(`Set ${name}`);
  return value.replace(/\/+$/, "");
};
// عنوان الموقع الذي يخدم /manus-storage و/updates.
const publicBase = requireEnv("PUBLIC_APP_URL");
const supabaseUrl = requireEnv("SUPABASE_URL");
const secretKey = requireEnv("SUPABASE_SECRET_KEY");
const bucket = process.env.SUPABASE_STORAGE_BUCKET || "masdar-files";

async function uploadInstaller(filePath, sha512) {
  const suffix = Buffer.from(sha512, "base64").toString("hex").slice(0, 8);
  const key = path.basename(filePath).replace(/\.exe$/, `_${suffix}.exe`);
  const response = await fetch(`${supabaseUrl}/storage/v1/object/${bucket}/${key}`, {
    method: "POST",
    headers: {
      apikey: secretKey,
      // مفاتيح Supabase الجديدة (sb_secret_) ليست JWT، فتُرسل في apikey وحده.
      ...(secretKey.startsWith("sb_") ? {} : { Authorization: `Bearer ${secretKey}` }),
      "Content-Type": "application/octet-stream",
      "x-upsert": "true",
    },
    body: new Blob([readFileSync(filePath)]),
  });
  if (!response.ok) throw new Error(`Upload failed (${response.status}): ${await response.text()}`);
  return `/manus-storage/${key}`;
}

const buildEnv = {
  ...process.env,
  WINEPREFIX: process.env.WINEPREFIX || path.join(process.env.HOME || "/tmp", ".wine-mpos"),
  WINEARCH: process.env.WINEARCH || "win64",
  WINEDEBUG: process.env.WINEDEBUG || "-all",
};
if (!buildEnv.CSC_LINK || !buildEnv.CSC_KEY_PASSWORD) {
  console.warn("Authenticode certificate not configured: set CSC_LINK and CSC_KEY_PASSWORD to produce a signed Windows installer.");
}

if (!["patch", "minor", "major"].includes(bump)) throw new Error("--bump must be patch, minor, or major");
execFileSync("pnpm", ["version", bump, "--no-git-tag-version"], { cwd: root, stdio: "inherit" });

const packageJson = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
const version = packageJson.version;
execFileSync("pnpm", ["run", "desktop:dist"], { cwd: root, stdio: "inherit", env: buildEnv });

const installers = [];
for (const arch of ["x64", "ia32"]) {
  const filePath = path.join(root, "release", `Masdar-MPos-Setup-${version}-${arch}.exe`);
  const stats = statSync(filePath);
  const sha512 = createHash("sha512").update(readFileSync(filePath)).digest("base64");
  const storagePath = await uploadInstaller(filePath, sha512);
  installers.push({ arch, filePath, url: `${publicBase}${storagePath}`, size: stats.size, sha512 });
}

const releaseDate = new Date().toISOString();
const manifestPaths = installers.map(installer => {
  const manifest = [
    `version: ${version}`,
    "files:",
    "  - url: " + installer.url,
    "    sha512: " + installer.sha512,
    "    size: " + installer.size,
    "path: " + installer.url,
    "sha512: " + installer.sha512,
    `releaseDate: ${releaseDate}`,
    "",
  ].join("\n");
  const manifestPath = path.join(root, "client/public/updates", installer.arch, "latest.yml");
  mkdirSync(path.dirname(manifestPath), { recursive: true });
  writeFileSync(manifestPath, manifest);
  return manifestPath;
});
// Keep the legacy root route pointed at x64 for older 1.0.18 clients.
const legacyManifestPath = path.join(root, "client/public/updates/latest.yml");
writeFileSync(legacyManifestPath, readFileSync(manifestPaths[0], "utf8"));
// desktop:dist يبني الواجهة قبل إنشاء latest.yml، لذلك يجب إعادة بناء ملفات
// الإنتاج بعد كتابته حتى يقرأ مسار الخادم manifest الجديد بدلاً من النسخة القديمة.
execFileSync("pnpm", ["run", "build"], { cwd: root, stdio: "inherit", env: buildEnv });
const productionManifestPath = path.join(root, "dist/public/updates/latest.yml");
const productionManifest = readFileSync(productionManifestPath, "utf8");
if (!productionManifest.startsWith(`version: ${version}\n`)) {
  throw new Error(`Production manifest is stale; expected version ${version}`);
}
console.log(`Published desktop update ${version}`);
for (const installer of installers) console.log(`${installer.arch} installer: ${installer.url}`);
console.log(`Manifest route: ${publicBase}/updates/latest.yml`);
console.log("أعد نشر الخادم حتى تظهر ملفات latest.yml الجديدة للأجهزة.");
