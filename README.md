# Sistema de Documentos — EMEF Alfredina Coelho

Aplicativo local (v3.1.0) para gerar documentos escolares em **Word (.docx)**. Preenche os dados na tela, aplica o modelo e permite **baixar o arquivo** ou **imprimir direto** (mantendo o registro salvo no histórico do banco de dados sem precisar baixar arquivos no computador).

Também cadastra funcionários, controla abonos (até **6 por ano**), possui **atualização integrada via GitHub** e guarda o histórico dos documentos gerados em uma API remota.

As pastas `modelos/` e `extras/` **não entram no Git** (arquivos da escola). A URL da API também não: fica só no `.env` da sua máquina.

---

## O que o sistema gera

| Tela | Uso |
| --- | --- |
| **Transferência** | Declaração de transferência |
| **Abonada** | Pedido de abono (conta no limite de 6 por ano) |
| **Eventos** | Datas comemorativas (ex.: Dia dos pais) — não conta como abono |
| **Dispensa** | Dispensa de funcionário |
| **Histórico escolar** | Histórico (incluindo modelo de transferência), notas e totais de aulas |
| **Matrícula** | Ficha de matrícula |
| **Colaborativo** | Quadro mensal de professores e semanas |
| **Controle de medicamento** | Alunos e histórico dos dias em que trouxeram o remédio |
| **Documentos extras** | Download de prontuários, termos e requisições prontos |

### Gestão

- **Funcionários** — cadastro, edição e consulta de abonos
- **Histórico de documentos** — lista o que já foi gerado, com data e download

---

## Requisitos

- [Node.js](https://nodejs.org/) 18 ou superior
- Windows (para o app Electron e o instalador `.exe`)
- Internet (funcionários, abonos e histórico passam pela API)
- Pasta `modelos/` com os `.docx` de template
- Pasta `extras/` com os arquivos de download direto (opcional)

---

## Passo a passo (clonar e rodar)

### 1. Instalar dependências

```bash
npm install
```

### 2. Configurar a API

Copie o arquivo de exemplo e informe a URL da API (sem barra no final):

```bash
cp .env.example .env
```

No Windows (Git Bash) o comando acima funciona. No Prompt do Windows:

```bat
copy .env.example .env
```

Edite o `.env`:

```
API_ORIGIN=https://sua-api.exemplo.com
```

O servidor local faz proxy de `/api` para essa URL (evita CORS). O front **não** guarda o endereço da API no código.

### 3. Colocar os modelos Word

Crie a pasta `modelos/` na raiz do projeto e coloque os `.docx` usados pelos formulários. Os placeholders precisam bater com os nomes usados nas telas do SPA (ex.: `{nome}`).

Sem esses arquivos a geração do Word falha ao buscar o modelo.

### 4. Colocar os documentos extras (opcional)

Crie `extras/` na raiz. Dentro dela:

- os arquivos para download (`.docx`, `.xlsx`, etc.)
- um `documentos.json` listando o que aparece na tela **Documentos Extras**:

```json
[
  {
    "nome": "Nome amigável na tela",
    "arquivo": "arquivo-real.docx"
  }
]
```

O campo `arquivo` deve ser o nome exato do arquivo na pasta `extras/`.

### 5. Subir o sistema

**Navegador (desenvolvimento, SPA em React):**

```bash
npm run dev
```

Abra [http://localhost:5173](http://localhost:5173). O servidor da API/modelos continua em `http://localhost:8000`.

**Navegador (produção local):**

```bash
npm run build:spa
npm start
```

Abra [http://localhost:8000](http://localhost:8000).

**App desktop:**

```bash
npm run app
```

Sobe o servidor na porta **8000** e abre o Electron.

---

## Instalador Windows e Atualizações Automáticas

```bash
npm run dist
```

O instalador fica em:

`dist/Sistema de Documentos Setup 3.1.0.exe`

Envie **esse** arquivo na primeira instalação de cada computador. Não envie só o `.exe` de `dist/win-unpacked/` — ele depende da pasta inteira.

O PC de destino precisa de Windows 64 bits e internet. Não precisa de Node nem desta pasta do projeto. O `.env` precisa estar no pacote no momento do `npm run dist` (o Electron usa o mesmo `server.js`).

### Atualizações sem reinstalar (Verificar atualizações)

Após instalar a versão **3.1.0+** nos computadores uma única vez:

1. Faça suas alterações normalmente e envie para a branch `main` (`git push`).
2. O workflow [`.github/workflows/update-release.yml`](.github/workflows/update-release.yml) compila o projeto e publica automaticamente o pacote leve `update-bundle.zip` na release `latest-build` do GitHub (sem incluir `.env`, `modelos/` ou `extras/`).
3. Nos computadores da escola, basta clicar em **Verificar atualizações** no canto superior direito e depois em **Atualizar agora** — o sistema baixa a nova versão e reinicia mantendo `.env`, `modelos/` e `extras/` intactos.

---

## Estrutura

```
├── index.html              # Entrada do SPA (Vite + React)
├── src/                    # Telas, layout e tema
├── main.js                 # Electron
├── server.js               # API proxy + modelos + SPA compilado
├── .env.example
├── modelos/                # Templates .docx (não versionado)
├── extras/                 # Downloads prontos (não versionado)
└── spa/                    # Build do front (gerado com npm run build:spa)
```

O front é um **SPA em React**, com **Tailwind** e cores personalizáveis no canto superior direito. Geração dos documentos: **PizZip + docxtemplater + FileSaver**. Comunicação com a API: **Axios** via `/api`.

---

## API

Rotas usadas pelo proxy (`API_ORIGIN` + caminho):

| Recurso | Função |
| --- | --- |
| `/employees` | Funcionários |
| `/allowance` | Abonos |
| `/docs` | Histórico e upload do Word gerado |

Cada funcionário pode ter no máximo **6 abonos por ano**. Excluir o documento gerado **não** libera a vaga; é preciso excluir o registro em `/allowance`.

---

## Scripts npm

| Comando | O que faz |
| --- | --- |
| `npm run dev` | SPA em `http://localhost:5173` + API em `:8000` |
| `npm run build:spa` | Gera a pasta `spa/` |
| `npm start` | Servidor em `http://localhost:8000` |
| `npm run app` | Compila o SPA e abre o Electron |
| `npm run dist` | Compila o SPA e gera o instalador Windows |

---

## Autor

[Gabriel Aguera Baria](https://github.com/gabrielbariaguera)
