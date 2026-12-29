const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("mochi", {
  onState: (cb) => ipcRenderer.on("state", (_e, s) => cb(s)),
  onDockState: (cb) => ipcRenderer.on("dock-state", (_e, d) => cb(d)),
  minimize: () => ipcRenderer.send("minimize"),
  undock: () => ipcRenderer.send("undock"),
  toggleDock: () => ipcRenderer.send("toggle-dock"),
  quit: () => ipcRenderer.send("quit"),
  notify: (title, body) => ipcRenderer.send("notify", title, body),
});
