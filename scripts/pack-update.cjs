const fs = require('fs');
const path = require('path');
const PizZip = require('pizzip');

const ROOT = path.resolve(__dirname, '..');
const SPA_DIR = path.join(ROOT, 'spa');
const OUT_DIR = path.join(ROOT, 'release-update');

function adicionarPastaNoZip(zip, pastaAbsoluta, prefixoZip) {
    const entradas = fs.readdirSync(pastaAbsoluta, { withFileTypes: true });
    for (const entrada of entradas) {
        const caminhoCompleto = path.join(pastaAbsoluta, entrada.name);
        const caminhoZip = `${prefixoZip}/${entrada.name}`;
        if (entrada.isDirectory()) {
            adicionarPastaNoZip(zip, caminhoCompleto, caminhoZip);
        } else if (entrada.isFile()) {
            zip.file(caminhoZip, fs.readFileSync(caminhoCompleto));
        }
    }
}

function empacotarAtualizacao() {
    const indexHtml = path.join(SPA_DIR, 'index.html');
    if (!fs.existsSync(indexHtml)) {
        throw new Error('Pasta spa/ não encontrada. Execute "npm run build:spa" antes de empacotar.');
    }

    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
    const buildInfoPath = path.join(SPA_DIR, 'build-info.json');
    const buildInfo = fs.existsSync(buildInfoPath)
        ? JSON.parse(fs.readFileSync(buildInfoPath, 'utf8'))
        : {
            version: pkg.version,
            commit: process.env.GITHUB_SHA || '',
            shortCommit: (process.env.GITHUB_SHA || '').slice(0, 7),
            message: '',
            builtAt: new Date().toISOString()
        };

    const manifest = {
        version: buildInfo.version || pkg.version,
        commit: buildInfo.commit || '',
        shortCommit: buildInfo.shortCommit || (buildInfo.commit || '').slice(0, 7),
        message: buildInfo.message || '',
        builtAt: buildInfo.builtAt || new Date().toISOString(),
        assetName: 'update-bundle.zip'
    };

    const zip = new PizZip();
    adicionarPastaNoZip(zip, SPA_DIR, 'spa');

    for (const pastaOpcional of ['modelos', 'extras']) {
        const dirAbsoluto = path.join(ROOT, pastaOpcional);
        if (fs.existsSync(dirAbsoluto)) {
            adicionarPastaNoZip(zip, dirAbsoluto, pastaOpcional);
        }
    }

    for (const arquivo of ['server.js', 'preload.js', 'package.json']) {
        const origem = path.join(ROOT, arquivo);
        if (fs.existsSync(origem)) {
            zip.file(arquivo, fs.readFileSync(origem));
        }
    }

    zip.file('manifest.json', JSON.stringify(manifest, null, 2));

    fs.mkdirSync(OUT_DIR, { recursive: true });
    const zipBuffer = zip.generate({
        type: 'nodebuffer',
        compression: 'DEFLATE',
        compressionOptions: { level: 9 }
    });

    fs.writeFileSync(path.join(OUT_DIR, 'update-bundle.zip'), zipBuffer);
    fs.writeFileSync(path.join(OUT_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2));

    console.log(`Pacote de atualização gerado em release-update/ (v${manifest.version} ${manifest.shortCommit})`);
}

empacotarAtualizacao();
