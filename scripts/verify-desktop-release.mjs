import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const releaseDir = join(root, "release");
const manifestPaths = [join(releaseDir, "latest.yml")];
for (const channelPath of [join(releaseDir, "x64", "latest.yml"), join(releaseDir, "ia32", "latest.yml")]) {
  if (existsSync(channelPath)) manifestPaths.push(channelPath);
}

const referencedFiles = new Set();
for (const manifestPath of manifestPaths) {
  if (!existsSync(manifestPath)) throw new Error(`Missing update manifest: ${manifestPath}`);
  const manifest = readFileSync(manifestPath, "utf8");
  if (!/^version:\s*\d+\.\d+\.\d+/m.test(manifest)) throw new Error(`Manifest has no valid version: ${manifestPath}`);
  if (!/files:\s*\n[\s\S]*url:/m.test(manifest)) throw new Error(`Manifest has no downloadable file: ${manifestPath}`);
  if (!/sha512:/m.test(manifest)) throw new Error(`Manifest has no SHA-512 checksum: ${manifestPath}`);
  for (const match of manifest.matchAll(/^\s+- url:\s*(.+)$/gm)) referencedFiles.add(match[1].trim());
}

const missingLocalFiles = [...referencedFiles].filter((fileName) => !existsSync(join(releaseDir, fileName)));
if (missingLocalFiles.length > 0) {
  console.log(`Manifests are valid. ${missingLocalFiles.length} referenced installer(s) are remote-only.`);
} else {
  console.log(`Desktop release contract passed for ${referencedFiles.size} installer artifact(s).`);
}
