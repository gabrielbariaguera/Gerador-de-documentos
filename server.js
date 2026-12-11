const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');

const BUNDLE_ROOT = process.env.APP_BUNDLE_ROOT || __dirname;
const USER_DATA_DIR = process.env.APP_USER_DATA || path.join(BUNDLE_ROOT, '.app-data');
const STORAGE_DIR = path.join(USER_DATA_DIR, 'storage');
const UPDATES_DIR = path.join(USER_DATA_DIR, 'updates');
const UPDATES_CURRENT_DIR = path.join(UPDATES_DIR, 'current');

function copiarArquivosFaltantes(origemDir, destinoDir) {
    if (!fs.existsSync(origemDir)) return;
    fs.mkdirSync(destinoDir, { recursive: true });
    for (const entrada of fs.readdirSync(origemDir, { withFileTypes: true })) {
        const origem = path.join(origemDir, entrada.name);
        const destino = path.join(destinoDir, entrada.name);
        if (entrada.isDirectory()) {
            copiarArquivosFaltantes(origem, destino);
        } else if (entrada.isFile() && !fs.existsSync(destino)) {
            fs.copyFileSync(origem, destino);
        }
    }
}

function sincronizarStorageInicial() {
    if (!process.env.APP_USER_DATA) return;
    try {
        fs.mkdirSync(STORAGE_DIR, { recursive: true });
        const envBundle = path.join(BUNDLE_ROOT, '.env');
        const envStorage = path.join(STORAGE_DIR, '.env');
        if (fs.existsSync(envBundle) && !fs.existsSync(envStorage)) {
            fs.copyFileSync(envBundle, envStorage);
        }
        copiarArquivosFaltantes(path.join(BUNDLE_ROOT, 'modelos'), path.join(STORAGE_DIR, 'modelos'));
        copiarArquivosFaltantes(path.join(BUNDLE_ROOT, 'extras'), path.join(STORAGE_DIR, 'extras'));
    } catch (error) {
        console.warn('Aviso ao sincronizar arquivos locais:', error.message);
    }
}

function lerArquivoEnv(envPath) {
    if (!fs.existsSync(envPath)) return;
    for (const linha of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
        const texto = linha.trim();
        if (!texto || texto.startsWith('#')) continue;
        const separador = texto.indexOf('=');
        if (separador === -1) continue;
        const chave = texto.slice(0, separador).trim();
        const valor = texto.slice(separador + 1).trim().replace(/^["']|["']$/g, '');
        if (chave && process.env[chave] === undefined) {
            process.env[chave] = valor;
        }
    }
}

function carregarEnv() {
    lerArquivoEnv(path.join(BUNDLE_ROOT, '.env'));
    lerArquivoEnv(path.join(STORAGE_DIR, '.env'));
}

sincronizarStorageInicial();
carregarEnv();

const PORT = 8000;
const API_ORIGIN = (process.env.API_ORIGIN || '').replace(/\/$/, '');
const GITHUB_REPO = (process.env.GITHUB_REPO || 'gabrielbariaguera/Gerador-de-documentos').trim();

const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.svg': 'image/svg+xml',
    '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.map': 'application/json'
};

function lerJsonSeguro(caminho) {
    try {
        if (!fs.existsSync(caminho)) return null;
        return JSON.parse(fs.readFileSync(caminho, 'utf8'));
    } catch {
        return null;
    }
}

function compararVersoes(a = '0.0.0', b = '0.0.0') {
    const pa = String(a).replace(/^v/i, '').split('.').map((n) => Number(n) || 0);
    const pb = String(b).replace(/^v/i, '').split('.').map((n) => Number(n) || 0);
    const len = Math.max(pa.length, pb.length, 3);
    for (let i = 0; i < len; i += 1) {
        const diff = (pa[i] || 0) - (pb[i] || 0);
        if (diff !== 0) return diff > 0 ? 1 : -1;
    }
    return 0;
}

function infoBuildPadrao(raizDir) {
    const pkg = lerJsonSeguro(path.join(raizDir, 'package.json')) || lerJsonSeguro(path.join(BUNDLE_ROOT, 'package.json')) || {};
    const buildInfo = lerJsonSeguro(path.join(raizDir, 'spa', 'build-info.json')) || lerJsonSeguro(path.join(raizDir, 'manifest.json')) || {};
    return {
        version: buildInfo.version || pkg.version || '3.0.0',
        commit: buildInfo.commit || '',
        shortCommit: buildInfo.shortCommit || (buildInfo.commit ? String(buildInfo.commit).slice(0, 7) : ''),
        message: buildInfo.message || '',
        builtAt: buildInfo.builtAt || ''
    };
}

function otaMaisRecenteQueBundle(otaInfo, bundleInfo) {
    const cmp = compararVersoes(otaInfo.version, bundleInfo.version);
    if (cmp > 0) return true;
    if (cmp < 0) return false;
    if (otaInfo.commit && bundleInfo.commit && otaInfo.commit === bundleInfo.commit) {
        return false;
    }
    if (otaInfo.builtAt && bundleInfo.builtAt) {
        return Date.parse(otaInfo.builtAt) > Date.parse(bundleInfo.builtAt);
    }
    return Boolean(otaInfo.commit);
}

function obterContextoBuild() {
    const bundleInfo = infoBuildPadrao(BUNDLE_ROOT);
    const otaIndex = path.join(UPDATES_CURRENT_DIR, 'spa', 'index.html');
    if (fs.existsSync(otaIndex)) {
        const otaInfo = infoBuildPadrao(UPDATES_CURRENT_DIR);
        if (otaMaisRecenteQueBundle(otaInfo, bundleInfo)) {
            return {
                spaDir: path.join(UPDATES_CURRENT_DIR, 'spa'),
                rootDir: UPDATES_CURRENT_DIR,
                info: otaInfo,
                source: 'ota'
            };
        }
    }
    return {
        spaDir: path.join(BUNDLE_ROOT, 'spa'),
        rootDir: BUNDLE_ROOT,
        info: bundleInfo,
        source: 'bundle'
    };
}

function corsHeaders() {
    return {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    };
}

function responderJson(res, status, payload) {
    res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        ...corsHeaders()
    });
    res.end(JSON.stringify(payload));
}

function requisicaoBuffer(urlString, redirectsRestantes = 6) {
    return new Promise((resolve, reject) => {
        const alvo = new URL(urlString);
        const cliente = alvo.protocol === 'http:' ? http : https;
        const req = cliente.get(
            alvo,
            {
                headers: {
                    'User-Agent': 'Sistema-de-Documentos-EMEF-Updater',
                    'Accept': '*/*',
                    'Cache-Control': 'no-cache'
                }
            },
            (res) => {
                const status = res.statusCode || 500;
                if ([301, 302, 303, 307, 308].includes(status) && res.headers.location) {
                    res.resume();
                    if (redirectsRestantes <= 0) {
                        reject(new Error('Muitos redirecionamentos ao consultar atualização.'));
                        return;
                    }
                    const proximo = new URL(res.headers.location, urlString).toString();
                    resolve(requisicaoBuffer(proximo, redirectsRestantes - 1));
                    return;
                }

                const partes = [];
                res.on('data', (chunk) => partes.push(chunk));
                res.on('end', () => {
                    resolve({ statusCode: status, buffer: Buffer.concat(partes) });
                });
            }
        );

        req.setTimeout(25000, () => {
            req.destroy(new Error('Tempo limite esgotado ao conectar com o GitHub.'));
        });
        req.on('error', reject);
    });
}

async function consultarAtualizacaoRemota() {
    const contexto = obterContextoBuild();
    const urlManifesto = `https://github.com/${GITHUB_REPO}/releases/download/latest-build/manifest.json?t=${Date.now()}`;
    const resposta = await requisicaoBuffer(urlManifesto);

    if (resposta.statusCode === 404) {
        return {
            hasUpdate: false,
            notPublishedYet: true,
            current: contexto.info,
            source: contexto.source,
            repo: GITHUB_REPO,
            message: 'Nenhuma release automática publicada ainda no GitHub. Assim que você fizer git push na branch main, o pacote será gerado automaticamente.'
        };
    }

    if (resposta.statusCode !== 200) {
        throw new Error(`Falha ao verificar atualizações no GitHub (HTTP ${resposta.statusCode}).`);
    }

    let remoto;
    try {
        remoto = JSON.parse(resposta.buffer.toString('utf8'));
    } catch {
        throw new Error('Manifesto de atualização inválido retornado pelo GitHub.');
    }

    let hasUpdate = false;
    const cmp = compararVersoes(remoto.version, contexto.info.version);
    if (cmp > 0) {
        hasUpdate = true;
    } else if (cmp === 0) {
        if (remoto.commit && contexto.info.commit) {
            if (remoto.commit !== contexto.info.commit) {
                hasUpdate = !contexto.info.builtAt || !remoto.builtAt || Date.parse(remoto.builtAt) > Date.parse(contexto.info.builtAt);
            }
        } else if (remoto.commit && !contexto.info.commit) {
            hasUpdate = true;
        }
    }

    return {
        hasUpdate,
        current: contexto.info,
        remote: remoto,
        source: contexto.source,
        repo: GITHUB_REPO
    };
}

function copiarDiretorioRecursivo(origemDir, destinoDir) {
    fs.mkdirSync(destinoDir, { recursive: true });
    for (const entrada of fs.readdirSync(origemDir, { withFileTypes: true })) {
        const origem = path.join(origemDir, entrada.name);
        const destino = path.join(destinoDir, entrada.name);
        if (entrada.isDirectory()) {
            copiarDiretorioRecursivo(origem, destino);
        } else if (entrada.isFile()) {
            fs.copyFileSync(origem, destino);
        }
    }
}

function arquivoDiferente(caminhoExistente, novoBuffer) {
    if (!fs.existsSync(caminhoExistente)) return true;
    try {
        const atual = fs.readFileSync(caminhoExistente);
        return !atual.equals(novoBuffer);
    } catch {
        return true;
    }
}

async function aplicarAtualizacaoRemota() {
    const status = await consultarAtualizacaoRemota();
    if (!status.remote) {
        throw new Error(status.message || 'Nenhum pacote de atualização disponível.');
    }

    const assetName = status.remote.assetName || 'update-bundle.zip';
    const urlBundle = `https://github.com/${GITHUB_REPO}/releases/download/latest-build/${encodeURIComponent(assetName)}?t=${Date.now()}`;
    const download = await requisicaoBuffer(urlBundle);
    if (download.statusCode !== 200) {
        throw new Error(`Falha ao baixar pacote de atualização (HTTP ${download.statusCode}).`);
    }

    const PizZip = require(path.join(BUNDLE_ROOT, 'node_modules', 'pizzip'));
    const zip = new PizZip(download.buffer);
    if (!zip.file('spa/index.html')) {
        throw new Error('O pacote baixado não contém a interface compilada (spa/index.html).');
    }

    const contextoAtual = obterContextoBuild();
    let needsRestart = false;
    for (const arqCritico of ['server.js', 'preload.js']) {
        const entry = zip.file(arqCritico);
        if (entry) {
            const buf = entry.asNodeBuffer();
            const refPath = path.join(contextoAtual.rootDir, arqCritico);
            if (arquivoDiferente(refPath, buf)) {
                needsRestart = true;
            }
        }
    }

    fs.mkdirSync(UPDATES_DIR, { recursive: true });
    const stagingDir = path.join(UPDATES_DIR, `staging-${Date.now()}`);
    const stagingResolved = path.resolve(stagingDir);
    fs.mkdirSync(stagingResolved, { recursive: true });

    try {
        for (const [relPath, entry] of Object.entries(zip.files)) {
            if (entry.dir) continue;
            const limpo = relPath.replace(/\\/g, '/').replace(/^\/+/, '');
            const destino = path.resolve(stagingResolved, limpo);
            if (!destino.startsWith(stagingResolved + path.sep)) continue;
            fs.mkdirSync(path.dirname(destino), { recursive: true });
            fs.writeFileSync(destino, entry.asNodeBuffer());
        }

        if (!fs.existsSync(path.join(stagingResolved, 'manifest.json'))) {
            fs.writeFileSync(path.join(stagingResolved, 'manifest.json'), JSON.stringify(status.remote, null, 2));
        }

        fs.rmSync(UPDATES_CURRENT_DIR, { recursive: true, force: true });
        try {
            fs.renameSync(stagingResolved, UPDATES_CURRENT_DIR);
        } catch {
            copiarDiretorioRecursivo(stagingResolved, UPDATES_CURRENT_DIR);
            fs.rmSync(stagingResolved, { recursive: true, force: true });
        }
    } catch (error) {
        fs.rmSync(stagingResolved, { recursive: true, force: true });
        throw error;
    }

    return {
        ok: true,
        applied: status.remote,
        needsRestart
    };
}

async function tratarRotasLocais(req, res) {
    if (req.method === 'OPTIONS') {
        res.writeHead(204, corsHeaders());
        res.end();
        return;
    }

    const urlPath = req.url.split('?')[0];

    if (req.method === 'GET' && urlPath === '/__local/version') {
        const contexto = obterContextoBuild();
        responderJson(res, 200, {
            ...contexto.info,
            source: contexto.source,
            repo: GITHUB_REPO
        });
        return;
    }

    if (req.method === 'GET' && urlPath === '/__local/update/check') {
        try {
            const resultado = await consultarAtualizacaoRemota();
            responderJson(res, 200, resultado);
        } catch (error) {
            responderJson(res, 502, { message: error.message || 'Erro ao verificar atualizações.' });
        }
        return;
    }

    if (req.method === 'POST' && urlPath === '/__local/update/apply') {
        try {
            const resultado = await aplicarAtualizacaoRemota();
            responderJson(res, 200, resultado);
        } catch (error) {
            responderJson(res, 500, { message: error.message || 'Erro ao aplicar atualização.' });
        }
        return;
    }

    responderJson(res, 404, { message: 'Rota local não encontrada.' });
}

function proxyApi(req, res) {
    if (req.method === 'OPTIONS') {
        res.writeHead(204, corsHeaders());
        res.end();
        return;
    }

    if (!API_ORIGIN) {
        res.writeHead(500, { 'Content-Type': 'application/json', ...corsHeaders() });
        res.end(JSON.stringify({
            message: 'API_ORIGIN não configurada. Copie .env.example para .env e informe a URL da API.'
        }));
        return;
    }

    const target = new URL(req.url.replace(/^\/api/, '') || '/', API_ORIGIN);
    const headers = { ...req.headers, host: target.host };
    delete headers['connection'];
    const cliente = target.protocol === 'http:' ? http : https;

    const proxyReq = cliente.request({
        hostname: target.hostname,
        port: target.port || (target.protocol === 'http:' ? 80 : 443),
        path: target.pathname + target.search,
        method: req.method,
        headers
    }, (proxyRes) => {
        res.writeHead(proxyRes.statusCode || 500, {
            ...proxyRes.headers,
            ...corsHeaders()
        });
        proxyRes.pipe(res);
    });

    proxyReq.on('error', (error) => {
        res.writeHead(502, { 'Content-Type': 'application/json', ...corsHeaders() });
        res.end(JSON.stringify({ message: `Falha ao contatar a API: ${error.message}` }));
    });

    req.pipe(proxyReq);
}

function resolverArquivoLocal(relUrlPath) {
    const { rootDir } = obterContextoBuild();
    const bases = [rootDir, BUNDLE_ROOT, STORAGE_DIR];
    for (const base of bases) {
        const resolvido = path.resolve(base, `.${relUrlPath}`);
        if (resolvido.startsWith(path.resolve(base) + path.sep) && fs.existsSync(resolvido)) {
            return resolvido;
        }
    }
    return null;
}

function servirArquivo(req, res) {
    const urlPath = decodeURIComponent(req.url.split('?')[0]);

    if (urlPath.startsWith('/modelos/') || urlPath.startsWith('/extras/')) {
        const resolvido = resolverArquivoLocal(urlPath);
        if (!resolvido) {
            res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('Arquivo não encontrado');
            return;
        }
        return enviarArquivo(resolvido, res, null);
    }

    const { spaDir } = obterContextoBuild();
    const spaResolved = path.resolve(spaDir);
    const spaPath = path.resolve(spaResolved, urlPath === '/' ? 'index.html' : `.${urlPath}`);
    if (spaPath === spaResolved || spaPath.startsWith(spaResolved + path.sep)) {
        return enviarArquivo(spaPath, res, spaResolved);
    }

    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
}

function enviarArquivo(filePath, res, fallbackSpaDir) {
    fs.stat(filePath, (err, stats) => {
        if (err || !stats.isFile()) {
            if (fallbackSpaDir) {
                const index = path.join(fallbackSpaDir, 'index.html');
                return fs.stat(index, (indexErr, indexStats) => {
                    if (indexErr || !indexStats.isFile()) {
                        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
                        res.end('SPA não gerado. Rode npm run build:spa.');
                        return;
                    }
                    res.writeHead(200, {
                        'Content-Type': 'text/html; charset=utf-8',
                        'Cache-Control': 'no-cache'
                    });
                    fs.createReadStream(index).pipe(res);
                });
            }
            res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('Arquivo não encontrado');
            return;
        }

        const ext = path.extname(filePath).toLowerCase();
        const headers = { 'Content-Type': MIME[ext] || 'application/octet-stream' };
        if (ext === '.html' || path.basename(filePath) === 'build-info.json') {
            headers['Cache-Control'] = 'no-cache';
        }
        res.writeHead(200, headers);
        fs.createReadStream(filePath).pipe(res);
    });
}

function iniciarServidor() {
    return new Promise((resolve, reject) => {
        const servidor = http.createServer((req, res) => {
            if (req.url.startsWith('/__local')) {
                tratarRotasLocais(req, res);
                return;
            }
            if (req.url.startsWith('/api')) {
                proxyApi(req, res);
                return;
            }
            servirArquivo(req, res);
        });

        servidor.on('error', (error) => {
            if (error.code === 'EADDRINUSE') {
                console.log(`Porta ${PORT} já em uso — reutilizando http://localhost:${PORT}`);
                resolve(false);
                return;
            }
            reject(error);
        });

        servidor.listen(PORT, () => {
            const apiInfo = API_ORIGIN ? 'API via /api' : 'defina API_ORIGIN no .env';
            console.log(`Servidor em http://localhost:${PORT} (${apiInfo})`);
            resolve(true);
        });
    });
}

if (require.main === module) {
    iniciarServidor().catch((error) => {
        console.error(error);
        process.exit(1);
    });
}

module.exports = { iniciarServidor, PORT, obterContextoBuild };
