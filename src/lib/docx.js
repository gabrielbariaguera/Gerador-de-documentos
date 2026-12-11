import PizZip from "pizzip";
import Docxtemplater from "docxtemplater";
import { renderAsync } from "docx-preview";
import { saveAs } from "file-saver";
import { criarDocumento, mensagemErroApi } from "./api.js";

const MESES = [
    "janeiro", "fevereiro", "março", "abril", "maio", "junho",
    "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"
];

export function formatarDataBr(data) {
    if (!data) return "";
    const [ano, mes, dia] = String(data).split("-");
    return `${dia.padStart(2, "0")}/${mes.padStart(2, "0")}/${ano}`;
}

export function formatarDataPorExtenso(data = new Date()) {
    const dataObj = data instanceof Date ? data : new Date(`${data}T00:00`);
    if (Number.isNaN(dataObj.getTime())) return "";
    return `${dataObj.getDate()} de ${MESES[dataObj.getMonth()]} de ${dataObj.getFullYear()}`;
}

export function camposVazios(valores, rotulos) {
    return Object.entries(rotulos)
        .filter(([chave]) => {
            const valor = String(valores[chave] ?? "").trim();
            return !valor || valor === "#";
        })
        .map(([, nome]) => nome);
}

export function caminhoModelo(arquivo) {
    return `/modelos/${arquivo}`;
}

function escaparHtml(texto) {
    return String(texto ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function montarHtmlImpressao(stylesHtml, bodyHtml, titulo) {
    return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<title>${escaparHtml(titulo)}</title>
<style>${stylesHtml}</style>
<style>
  *, *::before, *::after {
    box-sizing: border-box;
  }
  @page {
    size: A4 portrait;
    margin: 0;
  }
  html, body {
    margin: 0 !important;
    padding: 0 !important;
    background: #ffffff !important;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }
  .docx-wrapper {
    background: #ffffff !important;
    padding: 0 !important;
    margin: 0 !important;
    display: block !important;
  }
  .docx-wrapper > section.docx {
    box-sizing: border-box !important;
    margin: 0 auto !important;
    box-shadow: none !important;
    max-width: 210mm !important;
    min-height: 296.5mm !important;
    page-break-after: always;
    break-after: page;
  }
  .docx-wrapper > section.docx:last-child {
    page-break-after: auto !important;
    break-after: auto !important;
  }
</style>
</head>
<body>${bodyHtml}</body>
</html>`;
}

async function aguardarRecursosFrame(doc) {
    const imagens = Array.from(doc.images || []);
    await Promise.all(
        imagens.map((img) => {
            if (img.complete) return Promise.resolve();
            return new Promise((resolve) => {
                img.addEventListener("load", resolve, { once: true });
                img.addEventListener("error", resolve, { once: true });
            });
        })
    );
    if (doc.fonts?.ready) {
        try {
            await doc.fonts.ready;
        } catch {
            // Ignora falha de carregamento de fonte
        }
    }
    await new Promise((resolve) => setTimeout(resolve, 120));
}

export async function imprimirBlobDocx(blob, titulo = "Documento") {
    const host = document.createElement("div");
    host.style.cssText = "position:fixed;left:-99999px;top:0;width:210mm;visibility:hidden;pointer-events:none;";
    const styleContainer = document.createElement("div");
    const bodyContainer = document.createElement("div");
    host.appendChild(styleContainer);
    host.appendChild(bodyContainer);
    document.body.appendChild(host);

    let html = "";
    try {
        await renderAsync(blob, bodyContainer, styleContainer, {
            className: "docx",
            inWrapper: true,
            ignoreWidth: false,
            ignoreHeight: false,
            ignoreFonts: false,
            breakPages: true,
            ignoreLastRenderedPageBreak: false,
            experimental: true,
            trimXmlDeclaration: true,
            useBase64URL: true,
            renderHeaders: true,
            renderFooters: true,
            renderFootnotes: true,
            renderEndnotes: true
        });
        html = montarHtmlImpressao(styleContainer.innerHTML, bodyContainer.innerHTML, titulo);
    } finally {
        host.remove();
    }

    if (window.electronAPI?.printHtml) {
        await window.electronAPI.printHtml(html);
        return;
    }

    const iframe = document.createElement("iframe");
    iframe.setAttribute("aria-hidden", "true");
    iframe.style.cssText = "position:fixed;right:0;bottom:0;width:210mm;height:297mm;opacity:0;pointer-events:none;border:0;z-index:-1;";
    document.body.appendChild(iframe);

    const removerIframe = () => {
        setTimeout(() => iframe.remove(), 500);
    };

    const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!iframeDoc || !iframe.contentWindow) {
        iframe.remove();
        throw new Error("Não foi possível preparar a janela de impressão.");
    }

    iframeDoc.open();
    iframeDoc.write(html);
    iframeDoc.close();

    await aguardarRecursosFrame(iframeDoc);

    iframe.contentWindow.addEventListener("afterprint", removerIframe, { once: true });
    setTimeout(removerIframe, 60000);
    iframe.contentWindow.focus();
    iframe.contentWindow.print();
}

export async function gerarDocumentoDocx({
    modeloRelativo,
    dados,
    outputName,
    modo = "download",
    successMessage,
    registro,
    toast
} = {}) {
    const resposta = await fetch(modeloRelativo.startsWith("/") ? modeloRelativo : `/${modeloRelativo}`);
    if (!resposta.ok) {
        throw new Error("Não foi possível carregar o modelo Word.");
    }

    const content = await resposta.arrayBuffer();
    const zip = new PizZip(content);
    const doc = new Docxtemplater().loadZip(zip);
    doc.setData(dados);
    doc.render();
    const blob = doc.getZip().generate({
        type: "blob",
        mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    });

    let salvoNoBanco = true;
    if (registro?.type) {
        const dataHoje = new Date().toISOString().slice(0, 10);
        try {
            await criarDocumento({
                file: blob,
                fileName: outputName,
                name: `${registro.name || outputName} | ${dataHoje}`,
                type: registro.type,
                employeeId: registro.employeeId
            });
        } catch (error) {
            salvoNoBanco = false;
            toast?.(`Documento gerado, mas não foi salvo no histórico: ${mensagemErroApi(error)}`, "warning");
        }
    }

    if (modo === "print") {
        await imprimirBlobDocx(blob, registro?.name || outputName);
        if (salvoNoBanco) {
            toast?.(successMessage || "Documento salvo no histórico e enviado para impressão!", "success");
        }
        return;
    }

    saveAs(blob, outputName);
    if (salvoNoBanco) {
        toast?.(successMessage || "Documento gerado com sucesso!", "success");
    }
}
