const fs = require('fs');
const os = require('os');
const path = require('path');
const { app, BrowserWindow, ipcMain } = require('electron');

let mainWindow;

function carregarModuloServidor() {
    process.env.APP_BUNDLE_ROOT = __dirname;
    process.env.APP_USER_DATA = app.getPath('userData');

    const baseServer = require('./server.js');
    try {
        const contexto = baseServer.obterContextoBuild?.();
        if (contexto?.source === 'ota') {
            const otaServerPath = path.join(contexto.rootDir, 'server.js');
            if (fs.existsSync(otaServerPath)) {
                return {
                    modulo: require(otaServerPath),
                    rootAtivo: contexto.rootDir
                };
            }
        }
    } catch (error) {
        console.warn('Falha ao carregar server.js atualizado, usando versão base:', error.message);
    }

    return {
        modulo: baseServer,
        rootAtivo: __dirname
    };
}

function resolverPreload(rootAtivo) {
    const candidato = path.join(rootAtivo, 'preload.js');
    if (fs.existsSync(candidato)) return candidato;
    return path.join(__dirname, 'preload.js');
}

function registrarHandlersIpc() {
    ipcMain.handle('app:relaunch', () => {
        app.relaunch();
        app.exit(0);
    });

    ipcMain.handle('app:print-html', async (_event, html) => {
        const tempHtmlPath = path.join(
            os.tmpdir(),
            `emef-print-${Date.now()}-${Math.random().toString(36).slice(2)}.html`
        );
        fs.writeFileSync(tempHtmlPath, String(html || ''), 'utf8');

        const printWindow = new BrowserWindow({
            width: 794,
            height: 1123,
            show: false,
            parent: mainWindow || undefined,
            webPreferences: {
                nodeIntegration: false,
                contextIsolation: true
            }
        });

        try {
            await printWindow.loadFile(tempHtmlPath);
            await printWindow.webContents.executeJavaScript(`
                Promise.all(
                    Array.from(document.images || []).map((img) =>
                        img.complete
                            ? Promise.resolve()
                            : new Promise((resolve) => {
                                  img.addEventListener('load', resolve, { once: true });
                                  img.addEventListener('error', resolve, { once: true });
                              })
                    )
                ).then(() => (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()))
                 .then(() => new Promise((r) => setTimeout(r, 150)));
            `);

            return await new Promise((resolve) => {
                printWindow.webContents.print(
                    { silent: false, printBackground: true },
                    (success, failureReason) => {
                        resolve({ success, failureReason });
                    }
                );
            });
        } finally {
            if (!printWindow.isDestroyed()) {
                printWindow.destroy();
            }
            fs.unlink(tempHtmlPath, () => {});
        }
    });
}

function createWindow(port, preloadPath) {
    mainWindow = new BrowserWindow({
        width: 1280,
        height: 800,
        show: false,
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            preload: preloadPath
        }
    });

    mainWindow.loadURL(`http://localhost:${port}`);
    mainWindow.once('ready-to-show', () => {
        mainWindow.show();
    });
}

app.whenReady().then(async () => {
    registrarHandlersIpc();
    const { modulo, rootAtivo } = carregarModuloServidor();
    await modulo.iniciarServidor();
    createWindow(modulo.PORT, resolverPreload(rootAtivo));
});

app.on('window-all-closed', () => {
    app.quit();
});
