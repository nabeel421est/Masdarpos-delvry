import type { RequestHandler } from "express";
import fs from "node:fs";
import path from "node:path";

/**
 * Serves /assets from the copies compressed at build time (scripts/build-cpanel.mjs).
 * Compressing the 4 MB main file for every visitor after an update used up the
 * shared host's processor time and held up every other request. The names hold
 * a hash of the content, so browsers may keep the files for good.
 */
export function hashedAssets(distPath: string): RequestHandler {
  const folder = path.join(distPath, "assets");
  return (req, res, next) => {
    const name = /^\/assets\/([\w.-]+)$/.exec(req.path)?.[1];
    if ((req.method !== "GET" && req.method !== "HEAD") || !name || /\.(br|gz)$/.test(name) || !fs.existsSync(path.join(folder, name))) return next();
    res.vary("Accept-Encoding");
    res.type(path.extname(name));
    let file = name;
    for (const [encoding, extension] of [["br", "br"], ["gzip", "gz"]]) {
      if (req.acceptsEncodings(encoding) && fs.existsSync(path.join(folder, `${name}.${extension}`))) {
        file = `${name}.${extension}`;
        res.setHeader("Content-Encoding", encoding);
        break;
      }
    }
    res.sendFile(file, { root: folder, maxAge: "365d", immutable: true }, error => {
      if (error && !res.headersSent) next(error);
    });
  };
}
