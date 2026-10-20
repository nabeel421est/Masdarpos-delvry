const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("masdarDesktop", {
  isDesktop: true,
  platform: process.platform,
  appVersion: process.env.npm_package_version || "1.0.0",
  checkForUpdates: () => ipcRenderer.invoke("desktop-update-check"),
  installUpdate: () => ipcRenderer.invoke("desktop-update-install"),
  onUpdateStatus: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on("desktop-update-status", listener);
    return () => ipcRenderer.removeListener("desktop-update-status", listener);
  },
});
