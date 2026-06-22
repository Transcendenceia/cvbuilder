const path = require("node:path");
const { app, BrowserWindow, shell } = require("electron");

const isMac = process.platform === "darwin";

function isExternalUrl(url) {
    try {
        const parsed = new URL(url);
        return ["http:", "https:", "mailto:"].includes(parsed.protocol);
    } catch {
        return false;
    }
}

function createMainWindow() {
    const mainWindow = new BrowserWindow({
        width: 1440,
        height: 1000,
        minWidth: 1100,
        minHeight: 760,
        backgroundColor: "#f8fafc",
        show: false,
        title: "CVBuilder",
        webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true
        }
    });

    mainWindow.once("ready-to-show", () => {
        mainWindow.show();
    });

    mainWindow.webContents.setWindowOpenHandler(({ url }) => {
        if (isExternalUrl(url)) {
            shell.openExternal(url);
        }

        return { action: "deny" };
    });

    mainWindow.webContents.on("will-navigate", (event, url) => {
        if (url !== mainWindow.webContents.getURL() && isExternalUrl(url)) {
            event.preventDefault();
            shell.openExternal(url);
        }
    });

    if (process.env.CVBUILDER_E2E_QUIT_AFTER_LOAD === "1") {
        mainWindow.webContents.once("did-finish-load", () => {
            setTimeout(() => app.quit(), 250);
        });
    }

    mainWindow.loadFile(path.join(__dirname, "..", "public", "index.html"));
}

app.whenReady().then(() => {
    createMainWindow();

    app.on("activate", () => {
        if (BrowserWindow.getAllWindows().length === 0) {
            createMainWindow();
        }
    });
});

app.on("window-all-closed", () => {
    if (!isMac) {
        app.quit();
    }
});
