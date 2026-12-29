const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("pdiDesktop", {
  getInfo: () => ipcRenderer.invoke("app:get-info"),
  restart: () => ipcRenderer.invoke("app:restart-backend"),
  openConfig: () => ipcRenderer.invoke("app:open-config"),
  openLog: () => ipcRenderer.invoke("app:open-log"),
  openDataFolder: () => ipcRenderer.invoke("app:open-data-folder"),
});
