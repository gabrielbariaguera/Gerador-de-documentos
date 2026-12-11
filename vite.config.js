import fs from "fs";
import path from "path";
import { execSync } from "child_process";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

function gitCmd(comando) {
    try {
        return execSync(comando, { stdio: ["ignore", "pipe", "ignore"] }).toString("utf8").trim();
    } catch {
        return "";
    }
}

function buildInfoPlugin() {
    return {
        name: "emef-build-info",
        generateBundle() {
            const pkg = JSON.parse(fs.readFileSync(path.resolve("package.json"), "utf8"));
            const commit = process.env.GITHUB_SHA || gitCmd("git rev-parse HEAD");
            const info = {
                version: pkg.version,
                commit,
                shortCommit: commit ? commit.slice(0, 7) : "",
                message: gitCmd("git log -1 --pretty=%s"),
                builtAt: new Date().toISOString()
            };
            this.emitFile({
                type: "asset",
                fileName: "build-info.json",
                source: JSON.stringify(info, null, 2)
            });
        }
    };
}

export default defineConfig({
    plugins: [react(), tailwindcss(), buildInfoPlugin()],
    build: {
        outDir: "spa",
        emptyOutDir: true
    },
    server: {
        port: 5173,
        proxy: {
            "/api": "http://localhost:8000",
            "/__local": "http://localhost:8000",
            "/modelos": "http://localhost:8000",
            "/extras": "http://localhost:8000"
        }
    }
});
