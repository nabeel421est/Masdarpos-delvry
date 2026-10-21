const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("masdarDesktop", {
  isDesktop: true,
  platform: process.platform,
  appVersion: process.env.npm_package_version || "1.0.0",
  getAppInfo: () => ipcRenderer.invoke("desktop-app-info"),
  checkForUpdates: () => ipcRenderer.invoke("desktop-update-check"),
  downloadUpdate: () => ipcRenderer.invoke("desktop-update-download"),
  installUpdateOnQuit: () => ipcRenderer.invoke("desktop-update-install-on-quit"),
  installUpdate: () => ipcRenderer.invoke("desktop-update-install"),
  getWindowMode: () => ipcRenderer.invoke("desktop-window-mode"),
  toggleFullscreen: () => ipcRenderer.invoke("desktop-toggle-fullscreen"),
  onWindowMode: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on("desktop-window-mode", listener);
    return () => ipcRenderer.removeListener("desktop-window-mode", listener);
  },
  onUpdateStatus: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on("desktop-update-status", listener);
    return () => ipcRenderer.removeListener("desktop-update-status", listener);
  },
});
