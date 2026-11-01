const { app, BrowserWindow, dialog, globalShortcut, ipcMain, Menu, shell, session } = require("electron");
const { autoUpdater } = require("electron-updater");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const https = require("node:https");

// Windows Server/RDP environments often expose an unstable or unavailable GPU.
// Disable hardware acceleration before app.ready so Chromium uses software rendering.
// The sandbox remains enabled by default; disabling it is an explicit emergency opt-in.
if (process.platform === "win32") {
  app.disableHardwareAcceleration();
  app.commandLine.appendSwitch("disable-gpu");
  app.commandLine.appendSwitch("disable-gpu-compositing");
  if (process.env.MPOS_DISABLE_SANDBOX === "1") app.commandLine.appendSwitch("no-sandbox");
}

const DEFAULT_SERVER_URL = "https://delivdash-fptcqsw5.manus.space";
const SERVER_URL = (process.env.MPOS_SERVER_URL || DEFAULT_SERVER_URL).replace(/\/$/, "");
const SERVER_ORIGIN = new URL(SERVER_URL).origin;
const START_URL = `${SERVER_URL}/masdar-pos`;
const UPDATE_CONFIG_PATH = path.join(__dirname, "update-config.json");
const WINDOW_STATE_PATH = path.join(app.getPath("userData"), "window-state.json");

function getWindowsCompatibilityInfo() {
  return process.platform === "win32"
    ? { architecture: process.arch, release: os.release(), gpuDisabled: true, sandboxDisabled: process.env.MPOS_DISABLE_SANDBOX === "1" }
    : { architecture: process.arch, release: os.release(), gpuDisabled: false, sandboxDisabled: false };
}

function getUpdateFeedUrl() {
  if (process.env.MPOS_UPDATE_URL) return appendArchitecturePath(process.env.MPOS_UPDATE_URL);
  try {
    const config = JSON.parse(fs.readFileSync(UPDATE_CONFIG_PATH, "utf8"));
    return typeof config.feedUrl === "string" ? appendArchitecturePath(config.feedUrl.trim()) : "";
  } catch {
    return "";
  }
}

function appendArchitecturePath(url) {
  if (!url) return "";
  const normalized = url.endsWith("/") ? url : `${url}/`;
  const architecture = process.arch === "ia32" ? "ia32" : "x64";
  return normalized.endsWith(`${architecture}/`) ? normalized : `${normalized}${architecture}/`;
}

function getBackupUpdateFeedUrl() {
  try {
    const config = JSON.parse(fs.readFileSync(UPDATE_CONFIG_PATH, "utf8"));
    return typeof config.backupFeedUrl === "string" ? appendArchitecturePath(config.backupFeedUrl.trim()) : "";
  } catch {
    return "";
  }
}

let mainWindow;
let saveWindowStateTimer;
let fallbackUpdateAttempted = false;

function readWindowState() {
  try {
    const state = JSON.parse(fs.readFileSync(WINDOW_STATE_PATH, "utf8"));
    if (state && Number.isFinite(state.width) && Number.isFinite(state.height)) return state;
  } catch {}
  return { width: 1440, height: 920, isMaximized: true, isFullScreen: false };
}

function saveWindowState() {
  if (!mainWindow || mainWindow.isDestroyed() || mainWindow.isFullScreen()) return;
  const bounds = mainWindow.isMaximized() ? mainWindow.getNormalBounds() : mainWindow.getBounds();
  try {
    fs.mkdirSync(path.dirname(WINDOW_STATE_PATH), { recursive: true });
    fs.writeFileSync(WINDOW_STATE_PATH, JSON.stringify({ ...bounds, isMaximized: mainWindow.isMaximized(), isFullScreen: false }, null, 2));
  } catch {}
}

function scheduleWindowStateSave() {
  clearTimeout(saveWindowStateTimer);
  saveWindowStateTimer = setTimeout(saveWindowState, 250);
}

function sendUpdateStatus(status, details = {}) {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send("desktop-update-status", { status, ...details });
}

function diagnoseUpdateConnection(feedUrl) {
  return new Promise(resolve => {
    let parsed;
    try { parsed = new URL(feedUrl); } catch { resolve({ connectionIssue: "invalid-url" }); return; }
    if (parsed.protocol !== "https:") { resolve({ connectionIssue: "https-required" }); return; }
    const request = https.get(parsed, { timeout: 8000, headers: { "Cache-Control": "no-cache" } }, response => {
      response.resume();
      resolve({ connectionIssue: response.statusCode && response.statusCode >= 200 && response.statusCode < 400 ? null : `http-${response.statusCode || "unknown"}` });
    });
    request.on("timeout", () => { request.destroy(); resolve({ connectionIssue: "timeout" }); });
    request.on("error", error => {
      const code = error && typeof error === "object" && "code" in error ? String(error.code) : "network";
      resolve({ connectionIssue: code === "EPROTO" ? "tls-protocol" : code === "ENOTFOUND" ? "dns" : code === "ECONNREFUSED" ? "refused" : "network" });
    });
  });
}

function configureAutoUpdates() {
  if (!app.isPackaged) {
    sendUpdateStatus("not-configured");
    return;
  }
  const feedUrl = getUpdateFeedUrl();
  if (!feedUrl) {
    sendUpdateStatus("not-configured");
    return;
  }
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = false;
  autoUpdater.setFeedURL({ provider: "generic", url: feedUrl });
  autoUpdater.on("checking-for-update", () => sendUpdateStatus("checking"));
  autoUpdater.on("update-available", info => sendUpdateStatus("available", { version: info.version, currentVersion: app.getVersion() }));
  autoUpdater.on("update-not-available", info => sendUpdateStatus("up-to-date", { version: info.version }));
  autoUpdater.on("download-progress", progress => sendUpdateStatus("downloading", {
    percent: Math.round(progress.percent),
    transferred: progress.transferred,
    total: progress.total,
    bytesPerSecond: progress.bytesPerSecond,
  }));
  autoUpdater.on("update-downloaded", info => sendUpdateStatus("downloaded", { version: info.version, currentVersion: app.getVersion() }));
  autoUpdater.on("error", error => {
    const message = error instanceof Error ? error.message : String(error);
    const backupFeedUrl = getBackupUpdateFeedUrl();
    if (!fallbackUpdateAttempted && backupFeedUrl && backupFeedUrl !== feedUrl) {
      fallbackUpdateAttempted = true;
      autoUpdater.setFeedURL({ provider: "generic", url: backupFeedUrl });
      sendUpdateStatus("checking", { fallback: true, endpoint: backupFeedUrl });
      void autoUpdater.checkForUpdates().catch(() => {});
      return;
    }
    void diagnoseUpdateConnection(fallbackUpdateAttempted ? backupFeedUrl || feedUrl : feedUrl).then(diagnostic => sendUpdateStatus("error", { message, ...diagnostic, endpoint: fallbackUpdateAttempted ? backupFeedUrl || feedUrl : feedUrl, fallbackAttempted: fallbackUpdateAttempted }));
  });
  void autoUpdater.checkForUpdates().catch(() => {});
  setInterval(() => void autoUpdater.checkForUpdates().catch(() => {}), 6 * 60 * 60 * 1000);
}

function createWindow() {
  const windowState = readWindowState();
  mainWindow = new BrowserWindow({
    x: Number.isFinite(windowState.x) ? windowState.x : undefined,
    y: Number.isFinite(windowState.y) ? windowState.y : undefined,
    width: windowState.width,
    height: windowState.height,
    minWidth: 1024,
    minHeight: 680,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: "#eef8ff",
    title: "Masdar MPos",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
    },
  });

  mainWindow.once("ready-to-show", () => {
    if (windowState.isFullScreen) mainWindow.setFullScreen(true);
    else if (windowState.isMaximized) mainWindow.maximize();
    mainWindow.show();
  });

  ["resize", "move", "maximize", "unmaximize", "enter-full-screen", "leave-full-screen"].forEach(eventName => {
    mainWindow.on(eventName, () => {
      sendWindowMode();
      scheduleWindowStateSave();
    });
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("http://") || url.startsWith("https://")) void shell.openExternal(url);
    return { action: "deny" };
  });

  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (new URL(url).origin !== SERVER_ORIGIN) {
      event.preventDefault();
      if (url.startsWith("http://") || url.startsWith("https://")) void shell.openExternal(url);
    }
  });

  mainWindow.webContents.on("did-fail-load", (_event, errorCode, _errorDescription, validatedURL, isMainFrame) => {
    if (!isMainFrame || errorCode === -3) return;
    dialog.showMessageBox(mainWindow, {
      type: "warning",
      title: "تعذر الاتصال بالخادم",
      message: "تعذر فتح Masdar MPos حالياً.",
      detail: `تحقق من اتصال الإنترنت ثم أعد المحاولة.\n${validatedURL}`,
      buttons: ["إعادة المحاولة", "إغلاق"],
      defaultId: 0,
      cancelId: 1,
    }).then(({ response }) => {
      if (response === 0) mainWindow.loadURL(START_URL);
      else if (!mainWindow.isDestroyed()) mainWindow.close();
    });
  });

  mainWindow.loadURL(START_URL);
}

app.setAppUserModelId("com.masdar.mpos");
Menu.setApplicationMenu(null);
function sendWindowMode() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.webContents.send("desktop-window-mode", { isFullScreen: mainWindow.isFullScreen(), isMaximized: mainWindow.isMaximized() });
}

function toggleFullscreen() {
  if (!mainWindow || mainWindow.isDestroyed()) return { isFullScreen: false, isMaximized: false };
  mainWindow.setFullScreen(!mainWindow.isFullScreen());
  scheduleWindowStateSave();
  return { isFullScreen: mainWindow.isFullScreen(), isMaximized: mainWindow.isMaximized() };
}

ipcMain.handle("desktop-window-mode", () => ({
  isFullScreen: Boolean(mainWindow && !mainWindow.isDestroyed() && mainWindow.isFullScreen()),
  isMaximized: Boolean(mainWindow && !mainWindow.isDestroyed() && mainWindow.isMaximized()),
}));
ipcMain.handle("desktop-app-info", () => {
  let updatedAt = null;
  try {
    updatedAt = fs.statSync(process.execPath).mtime.toISOString();
  } catch {}
  return { version: app.getVersion(), updatedAt, compatibility: getWindowsCompatibilityInfo() };
});
ipcMain.handle("desktop-toggle-fullscreen", () => {
  return toggleFullscreen();
});
ipcMain.handle("desktop-update-check", async () => {
  if (!app.isPackaged || !getUpdateFeedUrl()) return { status: "not-configured" };
  try {
    await autoUpdater.checkForUpdates();
    return { status: "checking" };
  } catch (error) {
    const diagnostic = await diagnoseUpdateConnection(getUpdateFeedUrl());
    return { status: "error", message: error instanceof Error ? error.message : String(error), ...diagnostic, endpoint: getUpdateFeedUrl() };
  }
});
ipcMain.handle("desktop-update-install", () => {
  if (app.isPackaged) autoUpdater.quitAndInstall();
});
ipcMain.handle("desktop-update-download", async () => {
  if (!app.isPackaged || !getUpdateFeedUrl()) return { status: "not-configured" };
  try {
    sendUpdateStatus("download-starting", { version: app.getVersion() });
    await autoUpdater.downloadUpdate();
    return { status: "downloading" };
  } catch (error) {
    const feedUrl = getUpdateFeedUrl();
    const diagnostic = await diagnoseUpdateConnection(feedUrl);
    const details = {
      status: "error",
      phase: "download",
      message: error instanceof Error ? error.message : String(error),
      ...diagnostic,
      endpoint: feedUrl,
      fallbackAttempted: fallbackUpdateAttempted,
    };
    sendUpdateStatus("error", details);
    return details;
  }
});
ipcMain.handle("desktop-update-install-on-quit", () => {
  if (app.isPackaged) autoUpdater.autoInstallOnAppQuit = true;
  sendUpdateStatus("install-on-quit");
  return { status: "install-on-quit" };
});
app.whenReady().then(() => {
  const isMasdarPermissionOrigin = requestingOrigin => {
    try {
      return new URL(requestingOrigin || SERVER_URL).origin === SERVER_ORIGIN;
    } catch {
      return false;
    }
  };
  // Electron reports getUserMedia requests as "media" on some Chromium
  // versions and as "camera" on others. Accept both for the trusted Masdar
  // origin so the user grants the camera once per installed app/profile.
  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback, details) => {
    const origin = details?.requestingUrl || webContents?.getURL() || SERVER_URL;
    callback(isMasdarPermissionOrigin(origin) && ["media", "camera", "notifications", "fullscreen"].includes(permission));
  });
  session.defaultSession.setPermissionCheckHandler((_webContents, permission, requestingOrigin) => {
    return isMasdarPermissionOrigin(requestingOrigin) && ["media", "camera"].includes(permission);
  });
  globalShortcut.register("F11", toggleFullscreen);
  createWindow();
  mainWindow.webContents.once("did-finish-load", configureAutoUpdates);
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  saveWindowState();
  if (process.platform !== "darwin") app.quit();
});

app.on("will-quit", () => globalShortcut.unregister("F11"));
