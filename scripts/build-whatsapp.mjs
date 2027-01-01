// يبني خدمة واتساب المستقلة:  node scripts/build-whatsapp.mjs <folder>
// يأخذها الخادم الصغير من الفرع cpanel-build (hosting/whatsapp/update.sh).
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { build } from "esbuild";

const root = path.resolve(import.meta.dirname, "..");
const out = path.resolve(process.argv[2] || path.join(root, "release", "whatsapp"));
fs.mkdirSync(out, { recursive: true });
await build({
  absWorkingDir: root,
  entryPoints: ["server/whatsappServer.main.ts"],
  outfile: path.join(out, "whatsapp.cjs"),
  bundle: true, platform: "node", target: "node22", format: "cjs", minifyWhitespace: true, legalComments: "none",
  // إضافات اختيارية في Baileys لا نستخدمها.
  external: ["jimp", "sharp", "link-preview-js", "audio-decode"],
  logLevel: "warning",
});
const sum = createHash("sha256").update(fs.readFileSync(path.join(out, "whatsapp.cjs"))).digest("hex");
fs.writeFileSync(path.join(out, "whatsapp.cjs.sha256"), `${sum}  whatsapp.cjs\n`);
for (const file of ["install.sh", "update.sh"]) fs.copyFileSync(path.join(root, "hosting/whatsapp", file), path.join(out, file));
