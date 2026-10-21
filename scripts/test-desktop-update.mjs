import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const feedUrl = (process.env.MPOS_UPDATE_URL || "https://delivdash-fptcqsw5.manus.space/updates/latest.yml").replace(/\/$/, "");
const expectedOlderVersion = process.argv[2] || "1.0.0";
const manifestText = await (await fetch(feedUrl, { cache: "no-store" })).text();
if (!manifestText.startsWith("version:")) throw new Error(`Manifest is not YAML: ${manifestText.slice(0, 80)}`);
const version = manifestText.match(/^version:\s*(\S+)/m)?.[1];
const url = manifestText.match(/^path:\s*(\S+)/m)?.[1];
const sha512 = manifestText.match(/^sha512:\s*(\S+)/m)?.[1];
const size = Number(manifestText.match(/^    size:\s*(\d+)/m)?.[1]);
if (!version || !url || !sha512 || !size) throw new Error("Manifest is missing version, path, sha512, or size");
const newer = version.localeCompare(expectedOlderVersion, undefined, { numeric: true }) > 0;
if (!newer) throw new Error(`Expected ${version} to be newer than ${expectedOlderVersion}`);
const response = await fetch(url, { headers: { Range: "bytes=0-1023" } });
if (!response.ok || ![200, 206].includes(response.status)) throw new Error(`Installer download failed with HTTP ${response.status}`);
const chunk = Buffer.from(await response.arrayBuffer());
if (!chunk.length) throw new Error("Installer response was empty");
console.log(JSON.stringify({ feedUrl, fromVersion: expectedOlderVersion, detectedVersion: version, installerUrl: url, manifestSize: size, rangeStatus: response.status, downloadedBytes: chunk.length, sha512Prefix: sha512.slice(0, 16) }, null, 2));
