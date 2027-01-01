import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Express } from "express";

const MIN_INTERVAL_MS = 5_000;

/**
 * GitHub calls this when a new package is ready. It carries no instructions and
 * needs no key: the script only installs what the repository has already
 * published, so a stranger calling it can at most make the host look again.
 * Only the cPanel host has the route.
 */
export function registerUpdateCheckRoute(
  app: Express,
  script = path.resolve(import.meta.dirname, "..", "scripts/cpanel-update.sh")
) {
  if (!process.env.CPANEL_APP) return;
  let lastRun = 0;
  app.post("/api/update-check", (_req, res) => {
    if (Date.now() - lastRun < MIN_INTERVAL_MS || !fs.existsSync(script)) {
      res.status(429).json({ started: false });
      return;
    }
    lastRun = Date.now();
    // Detached, because the update restarts this process. The app's passwords
    // and keys are not passed on.
    const child = spawn("/bin/bash", [script, "--wait"], {
      cwd: os.homedir(),
      detached: true,
      stdio: "ignore",
      env: { HOME: os.homedir(), PATH: "/usr/local/bin:/usr/bin:/bin" },
    });
    child.on("error", error =>
      console.error("[Update] could not start:", error.message)
    );
    child.unref();
    res.status(202).json({ started: true });
  });
}
