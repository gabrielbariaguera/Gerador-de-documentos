import { NavLink, Outlet } from "react-router-dom";
import {
    Archive,
    CalendarDays,
    CalendarRange,
    CheckCircle2,
    DownloadCloud,
    FileText,
    FolderOpen,
    GraduationCap,
    Palette,
    Pill,
    RefreshCw,
    Users
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { aplicarTema, carregarTema, salvarTema, TEMA_PADRAO } from "../lib/theme.js";
import {
    aplicarAtualizacaoSistema,
    mensagemErroApi,
    obterVersaoSistema,
    verificarAtualizacaoSistema
} from "../lib/api.js";
import { useToast } from "./Toast.jsx";

const MENU = [
    { to: "/", label: "Transferência", icon: FileText, end: true },
    { to: "/abonada", label: "Abonada", icon: FileText },
    { to: "/eventos", label: "Eventos", icon: CalendarDays },
    { to: "/dispensa", label: "Dispensa", icon: FileText },
    { to: "/historico", label: "Histórico Escolar", icon: GraduationCap },
    { to: "/matricula", label: "Matrícula", icon: FileText },
    { to: "/funcionarios", label: "Funcionários", icon: Users },
    { to: "/colaborativo", label: "Colaborativo", icon: CalendarRange },
    { to: "/medicamentos", label: "Controle de medicamento", icon: Pill },
    { to: "/arquivos", label: "Histórico de documentos", icon: Archive },
    { to: "/extras", label: "Documentos Extras", icon: FolderOpen }
];

function UpdatePanel({ versaoInfo, onVersaoCarregada }) {
    const { toast } = useToast();
    const [aberto, setAberto] = useState(false);
    const [verificando, setVerificando] = useState(false);
    const [aplicando, setAplicando] = useState(false);
    const [resultado, setResultado] = useState(null);

    const verificar = useCallback(async (silencioso = false) => {
        setVerificando(true);
        try {
            const dados = await verificarAtualizacaoSistema();
            setResultado(dados);
            if (dados?.current) {
                onVersaoCarregada(dados.current);
            }
            if (!silencioso) {
                if (dados.hasUpdate) {
                    toast("Nova atualização encontrada! Clique em Atualizar agora.", "success");
                } else {
                    toast(dados.message || "O sistema já está na versão mais recente.", "success");
                }
            }
        } catch (error) {
            if (!silencioso) {
                toast(mensagemErroApi(error), "error");
            }
        } finally {
            setVerificando(false);
        }
    }, [onVersaoCarregada, toast]);

    useEffect(() => {
        verificar(true);
    }, [verificar]);

    async function instalarAtualizacao() {
        setAplicando(true);
        try {
            const resposta = await aplicarAtualizacaoSistema();
            toast("Atualização instalada com sucesso! Reiniciando...", "success");
            setTimeout(() => {
                if (resposta?.needsRestart && window.electronAPI?.relaunchApp) {
                    window.electronAPI.relaunchApp();
                } else {
                    window.location.reload();
                }
            }, 800);
        } catch (error) {
            toast(mensagemErroApi(error), "error");
            setAplicando(false);
        }
    }

    function alternarPainel() {
        const proximo = !aberto;
        setAberto(proximo);
        if (proximo && !verificando && !aplicando) {
            verificar(true);
        }
    }

    const temUpdate = Boolean(resultado?.hasUpdate);

    return (
        <div className="relative">
            <button
                type="button"
                className="relative inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-2 text-xs font-bold transition hover:opacity-90"
                style={{
                    borderColor: temUpdate ? "var(--app-primary)" : "var(--app-border)",
                    background: temUpdate ? "var(--app-primary)" : "var(--app-primary-light)",
                    color: temUpdate ? "var(--app-on-primary)" : "var(--app-primary)"
                }}
                onClick={alternarPainel}
            >
                <RefreshCw size={14} className={verificando || aplicando ? "animate-spin" : ""} />
                <span className="max-sm:hidden">
                    {temUpdate ? "Atualização disponível" : "Verificar atualizações"}
                </span>
                {temUpdate ? (
                    <span className="h-2 w-2 rounded-full bg-amber-300" aria-hidden="true" />
                ) : null}
            </button>

            {aberto ? (
                <div
                    className="absolute right-0 z-50 mt-2 w-80 rounded-[10px] border p-4 shadow-lg animate-fade-up"
                    style={{ borderColor: "var(--app-border)", background: "var(--app-card)" }}
                >
                    <p className="mb-1 text-sm font-extrabold" style={{ color: "var(--app-primary)" }}>
                        Atualizações do sistema
                    </p>
                    <p className="mb-3 text-xs" style={{ color: "var(--app-muted)" }}>
                        Versão instalada:{" "}
                        <strong>
                            v{versaoInfo?.version || "3.1.0"}
                            {versaoInfo?.shortCommit ? ` (${versaoInfo.shortCommit})` : ""}
                        </strong>
                    </p>

                    {verificando ? (
                        <div className="mb-3 flex items-center gap-2 rounded-md border p-3 text-xs" style={{ borderColor: "var(--app-border)" }}>
                            <RefreshCw size={14} className="animate-spin" style={{ color: "var(--app-primary)" }} />
                            Consultando atualizações no GitHub...
                        </div>
                    ) : temUpdate ? (
                        <div className="mb-3 rounded-md border p-3 text-xs" style={{ borderColor: "var(--app-primary)", background: "var(--app-primary-light)" }}>
                            <strong className="block text-sm" style={{ color: "var(--app-primary)" }}>
                                Nova versão v{resultado.remote?.version}
                                {resultado.remote?.shortCommit ? ` · ${resultado.remote.shortCommit}` : ""}
                            </strong>
                            {resultado.remote?.message ? (
                                <p className="mt-1" style={{ color: "var(--app-text)" }}>
                                    {resultado.remote.message}
                                </p>
                            ) : null}
                            <p className="mt-1.5" style={{ color: "var(--app-muted)" }}>
                                Seus modelos, documentos extras e configurações locais (.env) serão mantidos.
                            </p>
                        </div>
                    ) : (
                        <div className="mb-3 flex items-start gap-2 rounded-md border p-3 text-xs" style={{ borderColor: "var(--app-border)" }}>
                            <CheckCircle2 size={16} className="mt-0.5 shrink-0" style={{ color: "var(--app-primary)" }} />
                            <span>
                                {resultado?.message || "Você já está utilizando a versão mais recente do sistema."}
                            </span>
                        </div>
                    )}

                    <div className="flex flex-col gap-2">
                        {temUpdate ? (
                            <button
                                type="button"
                                className="btn-primary w-full disabled:opacity-70"
                                disabled={aplicando || verificando}
                                onClick={instalarAtualizacao}
                            >
                                <DownloadCloud size={15} />
                                {aplicando ? "Baixando e atualizando..." : "Atualizar agora"}
                            </button>
                        ) : null}
                        <button
                            type="button"
                            className="btn-secondary w-full disabled:opacity-70"
                            disabled={verificando || aplicando}
                            onClick={() => verificar(false)}
                        >
                            <RefreshCw size={14} className={verificando ? "animate-spin" : ""} />
                            Verificar novamente
                        </button>
                    </div>
                </div>
            ) : null}
        </div>
    );
}

function ThemePanel() {
    const [aberto, setAberto] = useState(false);
    const [tema, setTema] = useState(carregarTema);

    function atualizar(chave, valor) {
        const proximo = { ...tema, [chave]: valor };
        setTema(proximo);
        salvarTema(proximo);
    }

    return (
        <div className="relative">
            <button
                type="button"
                className="inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-2 text-xs font-bold"
                style={{ borderColor: "var(--app-border)", background: "var(--app-primary-light)", color: "var(--app-primary)" }}
                onClick={() => setAberto((v) => !v)}
            >
                <Palette size={14} />
                Cores
            </button>
            {aberto ? (
                <div className="absolute right-0 z-50 mt-2 w-72 rounded-[10px] border p-4 shadow-lg animate-fade-up" style={{ borderColor: "var(--app-border)", background: "var(--app-card)" }}>
                    <p className="mb-3 text-sm font-extrabold" style={{ color: "var(--app-primary)" }}>Personalizar cores</p>
                    {[
                        ["primary", "Cor principal"],
                        ["accent", "Cor de destaque"],
                        ["background", "Fundo"]
                    ].map(([chave, label]) => (
                        <label key={chave} className="mb-3 flex items-center justify-between gap-3 text-sm">
                            {label}
                            <input
                                type="color"
                                value={tema[chave]}
                                onChange={(e) => atualizar(chave, e.target.value)}
                                className="h-9 w-12 cursor-pointer rounded border bg-transparent"
                            />
                        </label>
                    ))}
                    <button
                        type="button"
                        className="btn-secondary w-full"
                        onClick={() => {
                            setTema(TEMA_PADRAO);
                            salvarTema(TEMA_PADRAO);
                        }}
                    >
                        Restaurar padrão
                    </button>
                </div>
            ) : null}
        </div>
    );
}

export default function Layout() {
    const [versaoInfo, setVersaoInfo] = useState({ version: "3.1.0", shortCommit: "" });

    useEffect(() => {
        aplicarTema(carregarTema());
        obterVersaoSistema()
            .then((dados) => {
                if (dados?.version) setVersaoInfo(dados);
            })
            .catch(() => {});
    }, []);

    return (
        <div className="grid h-screen w-screen grid-cols-[280px_1fr] grid-rows-[64px_1fr] overflow-hidden bg-white max-md:grid-cols-1 max-md:grid-rows-[auto_1fr]">
            <header className="col-span-2 flex items-center justify-between border-b-[3px] px-6" style={{ borderColor: "var(--app-accent)" }}>
                <div className="flex items-center gap-3">
                    <span className="grid h-10 w-10 place-items-center rounded-md text-white" style={{ background: "var(--app-primary)" }}>
                        <FileText size={18} />
                    </span>
                    <h1 className="text-lg font-extrabold tracking-tight" style={{ color: "var(--app-primary)" }}>
                        Sistema de Documentos
                    </h1>
                </div>
                <div className="flex items-center gap-2.5">
                    <UpdatePanel versaoInfo={versaoInfo} onVersaoCarregada={setVersaoInfo} />
                    <ThemePanel />
                </div>
            </header>

            <aside className="flex flex-col overflow-y-auto animate-slide-in max-md:hidden" style={{ background: "var(--app-primary)", color: "var(--app-on-primary)" }}>
                <div className="flex items-center gap-3 border-b border-white/20 px-[18px] py-5">
                    <span className="grid h-[34px] w-[34px] place-items-center rounded-md" style={{ background: "var(--app-accent)" }}>
                        <Archive size={16} />
                    </span>
                    <span className="text-[13px] font-bold uppercase tracking-[0.08em]">Menu</span>
                </div>
                <nav className="flex flex-col gap-1 px-2.5 py-3">
                    {MENU.map(({ to, label, icon: Icon, end }) => (
                        <NavLink
                            key={to}
                            to={to}
                            end={end}
                            className={({ isActive }) =>
                                `flex items-center gap-3 rounded-md px-3 py-3 text-sm transition duration-200 hover:translate-x-0.5 ${isActive ? "font-bold" : "font-medium"}`
                            }
                            style={({ isActive }) => ({
                                background: isActive ? "rgba(255,255,255,0.18)" : "transparent",
                                borderLeft: isActive ? "3px solid #fff" : "3px solid transparent"
                            })}
                        >
                            <Icon size={16} />
                            {label}
                        </NavLink>
                    ))}
                </nav>
                <div className="mt-auto border-t border-white/20 px-[18px] py-5 text-xs text-white/75">
                    v{versaoInfo.version}
                    {versaoInfo.shortCommit ? ` (${versaoInfo.shortCommit})` : ""} —{" "}
                    <a className="text-white underline-offset-2 hover:underline" href="https://github.com/gabrielbariaguera" target="_blank" rel="noreferrer">
                        Gabriel Aguera Baria
                    </a>
                </div>
            </aside>

            <main className="overflow-y-auto p-7 animate-fade-up max-md:p-4" style={{ background: "var(--app-bg)" }}>
                <Outlet />
            </main>
        </div>
    );
}
