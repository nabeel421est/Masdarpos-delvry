// يبني ملف zip للرفع على cPanel:  pnpm build && node scripts/build-cpanel.mjs [out.zip]
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { builtinModules } from "node:module";
import os from "node:os";
import path from "node:path";
import { brotliCompressSync, constants, gzipSync } from "node:zlib";
import { build } from "esbuild";

const root = path.resolve(import.meta.dirname, "..");
const out = path.resolve(process.argv[2] || path.join(root, "release", "masdar-cpanel.zip"));
const stage = fs.mkdtempSync(path.join(os.tmpdir(), "masdar-cpanel-"));
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));

// الحزم التي يستوردها الخادم فقط، بالإصدارات المجربة نفسها.
const { metafile } = await build({
  entryPoints: [path.join(root, "server/_core/index.ts")],
  bundle: true, platform: "node", format: "esm", packages: "external", write: false, metafile: true,
});
const names = new Set(["mysql2", "bcryptjs", "drizzle-orm", "dotenv"]);
for (const file of Object.values(metafile.outputs))
  for (const { path: id, external } of file.imports) {
    const name = id.split("/").slice(0, id.startsWith("@") ? 2 : 1).join("/");
    if (external && !id.startsWith("node:") && !builtinModules.includes(name) && name !== "vite") names.add(name);
  }
const dependencies = {};
for (const name of [...names].sort()) {
  const manifest = path.join(root, "node_modules", name, "package.json");
  dependencies[name] = JSON.parse(fs.readFileSync(manifest, "utf8")).version;
}
fs.writeFileSync(
  path.join(stage, "package.json"),
  JSON.stringify({ name: "masdar", version: pkg.version, private: true, type: "module", main: "app.cjs", dependencies }, null, 2)
);

fs.copyFileSync(path.join(root, "hosting/cpanel/app.cjs"), path.join(stage, "app.cjs"));
for (const dir of ["dist", "drizzle"]) fs.cpSync(path.join(root, dir), path.join(stage, dir), { recursive: true });
// نسخ مضغوطة جاهزة، حتى لا يضغطها خادم الاستضافة عند كل زيارة (server/_core/staticAssets.ts).
const assets = path.join(stage, "dist/public/assets");
for (const file of fs.readdirSync(assets)) {
  if (!/\.(js|css|svg|json)$/.test(file)) continue;
  const content = fs.readFileSync(path.join(assets, file));
  if (content.length < 1024) continue;
  fs.writeFileSync(path.join(assets, `${file}.br`), brotliCompressSync(content, { params: { [constants.BROTLI_PARAM_QUALITY]: 9 } }));
  fs.writeFileSync(path.join(assets, `${file}.gz`), gzipSync(content, { level: 9 }));
}
fs.mkdirSync(path.join(stage, "scripts"));
for (const file of ["start.mjs", "copy-manus-files.mjs", "set-admin-password.mjs", "cpanel-update.sh"])
  fs.copyFileSync(path.join(root, "scripts", file), path.join(stage, "scripts", file));
// خدمة واتساب يأخذها الخادم الصغير من الفرع نفسه.
execFileSync(process.execPath, [path.join(root, "scripts/build-whatsapp.mjs"), path.join(stage, "whatsapp")], { stdio: "inherit" });
// رقم النسخة يظهر في /healthz ليعرف السيرفر أن التحديث يعمل فعلاً.
if (process.env.BUILD_VERSION) fs.writeFileSync(path.join(stage, "version.txt"), process.env.BUILD_VERSION);
// مسارات الصور التي يشير إليها الكود، بدل إرسال الكود كله.
const keys = new Set();
for (const dir of ["client", "server"])
  for (const file of fs.readdirSync(path.join(root, dir), { recursive: true }))
    if (/\.(tsx?|css|html|yml)$/.test(file) && !/\.test\.ts$/.test(file))
      for (const [key] of fs.readFileSync(path.join(root, dir, file), "utf8").matchAll(/\/manus-storage\/[A-Za-z0-9_./-]+\.[a-z0-9]+/g)) keys.add(key);
fs.mkdirSync(path.join(stage, "client"));
fs.writeFileSync(path.join(stage, "client", "storage-files.html"), [...keys].join("\n"));

execFileSync("npm", ["install", "--package-lock-only", "--omit=dev", "--ignore-scripts", "--no-audit", "--no-fund"], { cwd: stage, stdio: "inherit" });
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.rmSync(out, { force: true });
execFileSync("zip", ["-qr", out, "."], { cwd: stage });
fs.rmSync(stage, { recursive: true });
console.log(out, Object.keys(dependencies).length, "packages");
