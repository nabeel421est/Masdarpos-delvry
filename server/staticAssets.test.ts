import express from "express";
import fs from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { brotliCompressSync, brotliDecompressSync } from "node:zlib";
import { afterAll, beforeAll, expect, it } from "vitest";
import { hashedAssets } from "./_core/staticAssets";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "assets-"));
const code = "console.log('مصدر');";
let server: http.Server;
const get = (url: string, encoding = "") => new Promise<{ status: number; headers: http.IncomingHttpHeaders; body: Buffer }>((resolve, reject) =>
  http.get({ port: (server.address() as AddressInfo).port, path: url, headers: { "accept-encoding": encoding } }, res => {
    const chunks: Buffer[] = [];
    res.on("data", chunk => chunks.push(chunk)).on("end", () => resolve({ status: res.statusCode!, headers: res.headers, body: Buffer.concat(chunks) }));
  }).on("error", reject));

beforeAll(async () => {
  fs.mkdirSync(path.join(dir, "assets"));
  fs.writeFileSync(path.join(dir, "assets/a-1.js"), code);
  fs.writeFileSync(path.join(dir, "assets/a-1.js.br"), brotliCompressSync(code));
  fs.writeFileSync(path.join(dir, "secret.txt"), "no");
  const app = express().use(hashedAssets(dir)).use((_req, res) => void res.status(404).end("page"));
  await new Promise<void>(resolve => (server = app.listen(0, resolve)));
});
afterAll(() => {
  server.close();
  fs.rmSync(dir, { recursive: true });
});

it("sends the ready-made copy to browsers that accept it, and the plain file to others", async () => {
  const packed = await get("/assets/a-1.js", "gzip, br");
  expect(packed.headers["content-encoding"]).toBe("br");
  expect(packed.headers["content-type"]).toContain("javascript");
  expect(packed.headers["cache-control"]).toContain("immutable");
  expect(packed.headers.vary).toContain("Accept-Encoding");
  expect(brotliDecompressSync(packed.body).toString()).toBe(code);
  const plain = await get("/assets/a-1.js");
  expect(plain.headers["content-encoding"]).toBeUndefined();
  expect(plain.body.toString()).toBe(code);
});

it("leaves missing files and other folders to the rest of the server", async () => {
  for (const url of ["/assets/none.js", "/assets/..%2Fsecret.txt", "/secret.txt", "/assets/a-1.js.br"]) expect((await get(url, "br")).body.toString()).toBe("page");
});
