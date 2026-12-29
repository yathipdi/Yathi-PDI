const { app, BrowserWindow, ipcMain, Menu, session, shell } = require("electron");
const { spawn } = require("node:child_process");
const net = require("node:net");
const path = require("node:path");
const fs = require("node:fs");
const { spawnSync } = require("node:child_process");

const APP_NAME = "Yathi Pumps PDI Automation System";
const isDevelopment = !app.isPackaged;
let backendProcess = null;
let backendLogs = "";
let backendReady = false;
let backendPort = null;
let mainWindow = null;
let isQuitting = false;

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });
}

function getAppDataRoot() {
  try {
    return path.join(app.getPath("localAppData"), "YathiPDI");
  } catch {
    const fallback = process.env.LOCALAPPDATA
      || process.env.APPDATA
      || path.join(process.env.USERPROFILE || process.cwd(), "AppData", "Local");
    return path.join(fallback, "YathiPDI");
  }
}

function ensureDirectory(directory) {
  fs.mkdirSync(directory, { recursive: true });
}

function readDesktopEnvironment(configPath) {
  const values = {};
  if (!fs.existsSync(configPath)) return values;
  for (const rawLine of fs.readFileSync(configPath, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const separator = line.indexOf("=");
    if (separator < 1) continue;
    const key = line.slice(0, separator).trim();
    const value = line.slice(separator + 1).trim().replace(/^['"]|['"]$/g, "");
    values[key] = value;
  }
  return values;
}

function protectDesktopDataDirectory(desktopPaths) {
  if (process.platform !== "win32") return;
  const account = process.env.USERDOMAIN
    ? `${process.env.USERDOMAIN}\\${process.env.USERNAME || ""}`
    : process.env.USERNAME;
  if (!account) return;
  spawnSync("icacls", [
    desktopPaths.data,
    "/inheritance:r",
    "/grant:r",
    `${account}:(OI)(CI)F`,
  ], { windowsHide: true, stdio: "ignore" });
  if (fs.existsSync(desktopPaths.config)) {
    spawnSync("icacls", [
      desktopPaths.config,
      "/inheritance:r",
      "/grant:r",
      `${account}:F`,
    ], { windowsHide: true, stdio: "ignore" });
  }
}

function getDesktopDataPaths() {
  const root = getAppDataRoot();
  const data = path.join(root, "data");
  return {
    root,
    data,
    database: path.join(data, "pdi_system.db"),
    uploads: path.join(data, "uploads"),
    reports: path.join(data, "generated_reports"),
    templates: path.join(data, "user_templates"),
    backups: path.join(data, "backups"),
    logs: path.join(data, "logs"),
    config: path.join(data, "desktop.env"),
    logFile: path.join(data, "logs", "pdi.log"),
  };
}

function getBackendDataEnvironment(port) {
  const desktopPaths = getDesktopDataPaths();
  const paths = {
    PDI_DATA_DIR: desktopPaths.data,
    PDI_DATABASE_PATH: desktopPaths.database,
    PDI_UPLOAD_DIR: desktopPaths.uploads,
    PDI_REPORTS_DIR: desktopPaths.reports,
    PDI_TEMPLATE_STORAGE_DIR: desktopPaths.templates,
    PDI_BACKUP_DIR: desktopPaths.backups,
    PDI_LOG_DIR: desktopPaths.logs,
  };

  Object.values(paths).forEach((value) => {
    if (value !== paths.PDI_DATABASE_PATH) ensureDirectory(value);
  });
  ensureDirectory(desktopPaths.data);
  protectDesktopDataDirectory(desktopPaths);
  const desktopEnvironment = readDesktopEnvironment(desktopPaths.config);

  return {
    ...process.env,
    ...desktopEnvironment,
    APP_ENV: "desktop",
    APP_VERSION: app.getVersion(),
    PDI_DESKTOP: "1",
    HOST: "127.0.0.1",
    PORT: String(port),
    PDI_ENV_FILE: desktopPaths.config,
    PDI_LEGACY_DATABASE_PATH: isDevelopment
      ? path.join(__dirname, "..", "backend", "pdi_system.db")
      : "",
    PUBLIC_APP_ORIGIN: `http://127.0.0.1:${port}`,
    ...paths,
  };
}

function reserveLoopbackPort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : null;
      server.close((error) => {
        if (error) reject(error);
        else if (!port) reject(new Error("Could not allocate a loopback port."));
        else resolve(port);
      });
    });
  });
}

function getBackendCommand() {
  if (app.isPackaged) {
    return {
      command: path.join(process.resourcesPath, "backend", "PDIBackend.exe"),
      args: [],
    };
  }

  const repoRoot = path.resolve(__dirname, "..");
  return {
    command: path.join(repoRoot, "backend", ".venv", "Scripts", "python.exe"),
    args: ["-m", "backend.desktop_server"],
  };
}

function appendBackendLog(chunk) {
  const text = String(chunk || "").trimEnd();
  if (!text) return;
  backendLogs = `${backendLogs}${text}\n`.slice(-12000);
  if (!isDevelopment) return;
  process.stdout.write(`${text}\n`);
}

function startBackend(port) {
  const { command, args } = getBackendCommand();
  const resolvedArgs = args.map((argument) => argument === "PORT" ? String(port) : argument);

  backendProcess = spawn(command, resolvedArgs, {
    cwd: app.isPackaged ? path.join(process.resourcesPath, "backend") : path.resolve(__dirname, ".."),
    env: getBackendDataEnvironment(port),
    windowsHide: true,
  });

  const processHandle = backendProcess;
  processHandle.stdout?.on("data", appendBackendLog);
  processHandle.stderr?.on("data", appendBackendLog);
  processHandle.on("error", (error) => {
    appendBackendLog(error.stack || error.message);
  });
  processHandle.on("exit", (code, signal) => {
    if (backendProcess === processHandle) backendProcess = null;
    if (!isQuitting && backendReady) {
      backendReady = false;
      showBackendError(
        `The PDI backend stopped unexpectedly (${signal || `exit code ${code ?? "unknown"}`}).`,
      );
    }
  });
}

function waitForBackend(port, timeoutMs = 45000) {
  const deadline = Date.now() + timeoutMs;

  return new Promise((resolve, reject) => {
    const probe = async () => {
      if (Date.now() >= deadline) {
        reject(new Error(`The PDI backend did not become ready.\n\n${backendLogs}`));
        return;
      }

      try {
        const response = await fetch(`http://127.0.0.1:${port}/api/health`, {
          cache: "no-store",
        });
        if (response.ok) {
          resolve();
          return;
        }
      } catch {
        // The backend is still starting.
      }
      setTimeout(probe, 250);
    };

    probe();
  });
}

function createLoadingWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1000,
    minHeight: 650,
    title: APP_NAME,
    icon: path.join(__dirname, "..", "frontend", "public", "icons", "pdi-icon-512.png"),
    show: false,
    autoHideMenuBar: true,
    backgroundColor: "#f8fafc",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
    },
  });

  mainWindow.removeMenu();
  mainWindow.once("ready-to-show", () => mainWindow.show());
  mainWindow.loadFile(path.join(__dirname, "loading.html"));
  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

function showBackendError(message) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.loadFile(path.join(__dirname, "error.html")).then(() => {
    const safeMessage = JSON.stringify(message);
    mainWindow.webContents.executeJavaScript(
      `document.getElementById("error-message").textContent = ${safeMessage};`,
    ).catch(() => {});
  });
}

function configureSecurity() {
  if (!backendPort) return;

  const trustedOrigin = `http://127.0.0.1:${backendPort}`;
  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    callback(
      permission === "media"
      || permission === "camera"
      || permission === "microphone"
      || permission === "clipboard-read"
      || permission === "clipboard-sanitized-write",
    );
  });

  session.defaultSession.webRequest.onBeforeSendHeaders(
    { urls: ["http://127.0.0.1/*"] },
    (details, callback) => callback({ requestHeaders: details.requestHeaders }),
  );

  app.on("web-contents-created", (_event, contents) => {
    contents.on("will-navigate", (event, navigationUrl) => {
      let isTrustedOrigin = false;
      try {
        const url = new URL(navigationUrl);
        isTrustedOrigin = url.origin === trustedOrigin;
      } catch {
        isTrustedOrigin = false;
      }
      const trustedNavigation =
        isTrustedOrigin
        || navigationUrl.startsWith("file://");
      if (!trustedNavigation) event.preventDefault();
    });
    contents.setWindowOpenHandler(({ url }) => {
      try {
        if (new URL(url).origin === trustedOrigin) return { action: "allow" };
      } catch {
        // External or malformed URLs are denied.
      }
      return { action: "deny" };
    });
  });
}

async function boot() {
  backendReady = false;
  backendPort = await reserveLoopbackPort();
  configureSecurity();
  startBackend(backendPort);

  try {
    await waitForBackend(backendPort);
    backendReady = true;
    if (!mainWindow || mainWindow.isDestroyed()) return;
    await mainWindow.loadURL(`http://127.0.0.1:${backendPort}/`);
  } catch (error) {
    backendReady = false;
    showBackendError(error.message || "The PDI backend failed to start.");
  }
}

async function stopBackend() {
  const processHandle = backendProcess;
  if (!processHandle || processHandle.killed) return;

  const exited = new Promise((resolve) => {
    processHandle.once("exit", resolve);
  });

  if (process.platform === "win32") {
    await new Promise((resolve) => {
      const killer = spawn("taskkill", ["/PID", String(processHandle.pid), "/T", "/F"], {
        windowsHide: true,
        stdio: "ignore",
      });
      killer.once("exit", resolve);
      killer.once("error", resolve);
    });
  } else {
    processHandle.kill("SIGTERM");
  }

  await Promise.race([
    exited,
    new Promise((resolve) => setTimeout(resolve, 3000)),
  ]);
  if (backendProcess === processHandle) backendProcess = null;
}

ipcMain.handle("app:get-info", () => ({
  name: APP_NAME,
  version: app.getVersion(),
  backendReady,
  dataDirectory: getDesktopDataPaths().data,
}));

ipcMain.handle("app:restart-backend", async () => {
  backendReady = false;
  await stopBackend();
  backendLogs = "";
  mainWindow?.loadFile(path.join(__dirname, "loading.html"));
  await boot();
});

ipcMain.handle("app:open-config", async () => {
  const configPath = getDesktopDataPaths().config;
  const result = await shell.openPath(configPath);
  return { opened: !result, error: result || null };
});

ipcMain.handle("app:open-log", async () => {
  const logPath = getDesktopDataPaths().logFile;
  if (fs.existsSync(logPath)) {
    const result = await shell.openPath(logPath);
    return { opened: !result, error: result || null };
  }
  const result = await shell.openPath(getDesktopDataPaths().logs);
  return { opened: !result, error: result || null };
});

ipcMain.handle("app:open-data-folder", async () => {
  const result = await shell.openPath(getDesktopDataPaths().data);
  return { opened: !result, error: result || null };
});

app.on("before-quit", () => {
  isQuitting = true;
  void stopBackend();
});

app.on("window-all-closed", () => {
  app.quit();
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) createLoadingWindow();
});

app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);
  createLoadingWindow();
  await boot();
});
