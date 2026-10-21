const { app, BrowserWindow, dialog, ipcMain, shell, session } = require("electron");
const { autoUpdater } = require("electron-updater");
const fs = require("node:fs");
const path = require("node:path");

const DEFAULT_SERVER_URL = "https://delivdash-fptcqsw5.manus.space";
const SERVER_URL = (process.env.MPOS_SERVER_URL || DEFAULT_SERVER_URL).replace(/\/$/, "");
const SERVER_ORIGIN = new URL(SERVER_URL).origin;
const START_URL = `${SERVER_URL}/masdar-pos`;
const UPDATE_CONFIG_PATH = path.join(__dirname, "update-config.json");

function getUpdateFeedUrl() {
  if (process.env.MPOS_UPDATE_URL) return process.env.MPOS_UPDATE_URL;
  try {
    const config = JSON.parse(fs.readFileSync(UPDATE_CONFIG_PATH, "utf8"));
    return typeof config.feedUrl === "string" ? config.feedUrl.trim() : "";
  } catch {
    return "";
  }
}

let mainWindow;

function sendUpdateStatus(status, details = {}) {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send("desktop-update-status", { status, ...details });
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
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.setFeedURL({ provider: "generic", url: feedUrl });
  autoUpdater.on("checking-for-update", () => sendUpdateStatus("checking"));
  autoUpdater.on("update-available", info => sendUpdateStatus("available", { version: info.version }));
  autoUpdater.on("update-not-available", info => sendUpdateStatus("up-to-date", { version: info.version }));
  autoUpdater.on("download-progress", progress => sendUpdateStatus("downloading", { percent: Math.round(progress.percent) }));
  autoUpdater.on("update-downloaded", info => sendUpdateStatus("downloaded", { version: info.version }));
  autoUpdater.on("error", error => sendUpdateStatus("error", { message: error instanceof Error ? error.message : String(error) }));
  void autoUpdater.checkForUpdates().catch(() => {});
  setInterval(() => void autoUpdater.checkForUpdates().catch(() => {}), 6 * 60 * 60 * 1000);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1024,
    minHeight: 680,
    show: false,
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
    mainWindow.maximize();
    mainWindow.show();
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
ipcMain.handle("desktop-update-check", async () => {
  if (!app.isPackaged || !getUpdateFeedUrl()) return { status: "not-configured" };
  try {
    await autoUpdater.checkForUpdates();
    return { status: "checking" };
  } catch (error) {
    return { status: "error", message: error instanceof Error ? error.message : String(error) };
  }
});
ipcMain.handle("desktop-update-install", () => {
  if (app.isPackaged) autoUpdater.quitAndInstall();
});
app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    callback(["camera", "notifications", "fullscreen"].includes(permission));
  });
  createWindow();
  mainWindow.webContents.once("did-finish-load", configureAutoUpdates);
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
