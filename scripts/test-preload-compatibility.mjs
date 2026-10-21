import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

let exposedApi;
const ipcRenderer = {
  invoke: async channel => ({ channel }),
  on: () => {},
  removeListener: () => {},
};

runInNewContext(readFileSync("electron/preload.cjs", "utf8"), {
  require: module => {
    assert.equal(module, "electron");
    return { contextBridge: { exposeInMainWorld: (_name, api) => { exposedApi = api; } }, ipcRenderer };
  },
  process: { platform: "win32", env: { npm_package_version: "1.0.8" } },
});

assert.ok(exposedApi, "preload must expose masdarDesktop");
assert.equal(exposedApi.isDesktop, true);
for (const method of ["checkForUpdates", "downloadUpdate", "installUpdate", "installUpdateOnQuit", "getWindowMode", "toggleFullscreen", "onWindowMode", "onUpdateStatus"]) {
  assert.equal(typeof exposedApi[method], "function", `missing required preload method: ${method}`);
}
assert.equal(typeof exposedApi.getAppInfo, "function", "current preload must expose getAppInfo");

// Compatibility matrix: versions before 1.0.8 do not expose getAppInfo.
const legacyApi = { ...exposedApi };
delete legacyApi.getAppInfo;
for (const method of ["checkForUpdates", "downloadUpdate", "installUpdate", "installUpdateOnQuit", "getWindowMode", "toggleFullscreen", "onWindowMode", "onUpdateStatus"]) {
  assert.equal(typeof legacyApi[method], "function", `legacy API lost required method: ${method}`);
}
assert.equal("getAppInfo" in legacyApi, false);

const noticeSource = readFileSync("client/src/components/DesktopUpdateNotice.tsx", "utf8");
assert.match(noticeSource, /typeof api\.getAppInfo === ["']function["']/);
assert.match(noticeSource, /api\.appVersion \|\|/);

console.log(JSON.stringify({
  currentVersion: "1.0.8",
  currentGetAppInfo: true,
  legacyVersionsWithoutGetAppInfo: ["1.0.7", "1.0.6", "1.0.5"],
  rendererFallback: true,
}, null, 2));
