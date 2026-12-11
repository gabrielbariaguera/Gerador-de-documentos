import { useEffect, useState } from "react";
import { File, FileSpreadsheet, FileText, FolderOpen, Printer } from "lucide-react";
import { PageHeader } from "../components/Ui.jsx";
import { useToast } from "../components/Toast.jsx";
import { imprimirBlobDocx } from "../lib/docx.js";

function extensao(arquivo) {
    return String(arquivo || "").split(".").pop()?.toLowerCase() || "";
}

function icone(arquivo) {
    const ext = extensao(arquivo);
    if (["xlsx", "xls"].includes(ext)) return FileSpreadsheet;
    if (["pdf"].includes(ext)) return FileText;
    if (["docx", "doc"].includes(ext)) return FileText;
    return File;
}

export default function Extras() {
    const { toast } = useToast();
    const [documentos, setDocumentos] = useState([]);
    const [imprimindo, setImprimindo] = useState(null);

    useEffect(() => {
        fetch("/extras/documentos.json")
            .then((res) => {
                if (!res.ok) throw new Error("lista indisponível");
                return res.json();
            })
            .then((lista) => setDocumentos(Array.isArray(lista) ? lista : []))
            .catch(() => toast("Erro ao carregar a lista de documentos extras.", "error"));
    }, [toast]);

    async function imprimirExtra(documento) {
        setImprimindo(documento.arquivo);
        try {
            const resposta = await fetch(`/extras/${encodeURIComponent(documento.arquivo)}`);
            if (!resposta.ok) throw new Error("Não foi possível carregar o arquivo para impressão.");
            const blob = await resposta.blob();
            await imprimirBlobDocx(blob, documento.nome);
        } catch (error) {
            toast(error.message || "Erro ao preparar impressão.", "error");
        } finally {
            setImprimindo(null);
        }
    }

    return (
        <>
            <PageHeader title="Documentos Extras" description="Baixe ou imprima documentos auxiliares disponíveis" />
            <div className="flex flex-col gap-3">
                {documentos.length === 0 ? (
                    <div className="card-app p-10 text-center" style={{ color: "var(--app-muted)" }}>
                        <FolderOpen className="mx-auto mb-3" />
                        Nenhum documento extra disponível no momento.
                    </div>
                ) : documentos.map((documento) => {
                    const Icon = icone(documento.arquivo);
                    const suportaImpressao = extensao(documento.arquivo) === "docx";
                    return (
                        <div key={documento.arquivo} className="card-app flex flex-wrap items-center justify-between gap-4 p-4">
                            <div className="flex min-w-0 items-center gap-3">
                                <Icon style={{ color: "var(--app-primary)" }} />
                                <div>
                                    <strong className="block">{documento.nome}</strong>
                                    <span className="text-sm" style={{ color: "var(--app-muted)" }}>{documento.arquivo}</span>
                                </div>
                            </div>
                            <div className="flex items-center gap-2">
                                {suportaImpressao ? (
                                    <button
                                        type="button"
                                        className="btn-outline disabled:opacity-70"
                                        disabled={imprimindo === documento.arquivo}
                                        onClick={() => imprimirExtra(documento)}
                                    >
                                        <Printer size={15} />
                                        {imprimindo === documento.arquivo ? "Abrindo..." : "Imprimir"}
                                    </button>
                                ) : null}
                                <a className="btn-primary" href={`/extras/${encodeURIComponent(documento.arquivo)}`} download>
                                    Download
                                </a>
                            </div>
                        </div>
                    );
                })}
            </div>
        </>
    );
}
