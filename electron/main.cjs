const { app, BrowserWindow, dialog, shell, session } = require("electron");
const path = require("node:path");

const DEFAULT_SERVER_URL = "https://delivdash-fptcqsw5.manus.space";
const SERVER_URL = (process.env.MPOS_SERVER_URL || DEFAULT_SERVER_URL).replace(/\/$/, "");
const SERVER_ORIGIN = new URL(SERVER_URL).origin;
const START_URL = `${SERVER_URL}/masdar-pos`;

let mainWindow;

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

  mainWindow.once("ready-to-show", () => mainWindow.show());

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
app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    callback(["camera", "notifications", "fullscreen"].includes(permission));
  });
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
