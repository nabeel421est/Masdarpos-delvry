import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, statSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
// كل دورة إصدار عادية ترفع patch تلقائياً حتى لا يُعاد نشر نفس إصدار EXE.
// يمكن تمرير --bump minor أو --bump major للإصدارات الكبيرة.
const bump = process.argv.includes("--bump")
  ? process.argv[process.argv.indexOf("--bump") + 1]
  : "patch";
const publicBase = (process.env.UPDATE_PUBLIC_BASE_URL || "https://delivdash-fptcqsw5.manus.space").replace(/\/$/, "");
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

const installer = path.join(root, "release", `Masdar-MPos-Setup-${version}.exe`);
const installerStats = statSync(installer);
const sha512 = createHash("sha512").update(readFileSync(installer)).digest("hex");
const uploadOutput = execFileSync("manus-upload-file", ["--webdev", installer], { cwd: root, encoding: "utf8" });
const storagePath = uploadOutput.match(/Storage Path:\s*(\/manus-storage\/\S+)/)?.[1];
if (!storagePath) throw new Error(`Could not parse storage path from upload output:\n${uploadOutput}`);

const installerUrl = `${publicBase}${storagePath}`;
const manifest = [
  `version: ${version}`,
  "files:",
  "  - url: " + installerUrl,
  "    sha512: " + sha512,
  "    size: " + installerStats.size,
  "path: " + installerUrl,
  "sha512: " + sha512,
  `releaseDate: ${new Date().toISOString()}`,
  "",
].join("\n");
const manifestPath = path.join(root, "client/public/updates/latest.yml");
mkdirSync(path.dirname(manifestPath), { recursive: true });
writeFileSync(manifestPath, manifest);
// desktop:dist يبني الواجهة قبل إنشاء latest.yml، لذلك يجب إعادة بناء ملفات
// الإنتاج بعد كتابته حتى يقرأ مسار الخادم manifest الجديد بدلاً من النسخة القديمة.
execFileSync("pnpm", ["run", "build"], { cwd: root, stdio: "inherit", env: buildEnv });
const productionManifestPath = path.join(root, "dist/public/updates/latest.yml");
const productionManifest = readFileSync(productionManifestPath, "utf8");
if (!productionManifest.startsWith(`version: ${version}\n`)) {
  throw new Error(`Production manifest is stale; expected version ${version}`);
}
const manifestUploadOutput = execFileSync("manus-upload-file", ["--webdev", manifestPath], { cwd: root, encoding: "utf8" });
console.log(`Published desktop update ${version}`);
console.log(`Installer: ${installerUrl}`);
console.log(`Manifest route: ${publicBase}/updates/latest.yml`);
console.log(manifestUploadOutput.trim());
