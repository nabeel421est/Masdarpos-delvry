import fs from "node:fs";
import path from "node:path";
import type { Express } from "express";

const manifestCandidates = [
  path.resolve(process.cwd(), "dist/public/updates/latest.yml"),
  path.resolve(process.cwd(), "client/public/updates/latest.yml"),
];

export function registerUpdateManifestRoute(app: Express) {
  app.get("/updates/latest.yml", (_req, res) => {
    const manifestPath = manifestCandidates.find(candidate => fs.existsSync(candidate));
    if (!manifestPath) {
      res.status(404).type("text/plain").send("Update manifest is not available");
      return;
    }
    res.setHeader("Cache-Control", "no-store, max-age=0");
    res.type("text/yaml").send(fs.readFileSync(manifestPath, "utf8"));
  });
}
