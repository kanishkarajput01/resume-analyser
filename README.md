# Resume Analyser

Upload or paste a resume and get:

1. **Section-by-section analysis.** A LangGraph map-reduce graph reviews every section in parallel, then writes an overall summary.
2. **Search.** Hybrid search over the resume (keywords + meaning). Click a result to jump to it in the resume.
3. **Ask.** Ask questions and get answers built only from your resume, with numbered citations you can click. If the answer isn't in the resume, it says so instead of guessing.
4. **Load sample resume.** Try it in one click.

**Stack:** React + Vite + TypeScript + SCSS modules + shadcn/ui · Node + Hono · LangGraph.js + LangChain.js · OpenAI · GitHub Actions + Docker.

---

## Quick start

```bash
nvm use                       # Node 22
yarn install
cp apps/api/.env.example apps/api/.env   # then put your key in OPENAI_API_KEY
yarn dev                      # API on :8787, web on http://localhost:5173
```

No key yet? `yarn dev:mock` runs everything with a fake LLM and local embeddings. It's free and deterministic, and the tests and CI use it too.

| Command             | What it does                                  |
| ------------------- | --------------------------------------------- |
| `yarn dev`          | API + web with hot reload                     |
| `yarn dev:mock`     | Same, no API key needed                       |
| `yarn lint`         | ESLint across the monorepo                    |
| `yarn typecheck`    | `tsc` for shared, api and web                 |
| `yarn test`         | Vitest: API graphs and RAG, web components    |
| `yarn build`        | Production build of web and API               |

### Environment (`apps/api/.env`)

| Variable                  | Default                  |                                      |
| ------------------------- | ------------------------ | ------------------------------------ |
| `OPENAI_API_KEY`          | none                     | Required unless `MOCK_LLM=true`      |
| `OPENAI_CHAT_MODEL`       | `gpt-6-luna`             | e.g. `gpt-6.2-sol` for higher quality |
| `OPENAI_EMBEDDINGS_MODEL` | `text-embedding-3-small` |                                      |
| `MOCK_LLM`                | `false`                  | `true` = fake LLM + local embeddings |
| `LANGSMITH_TRACING` / `LANGSMITH_API_KEY` | off      | Optional: trace every graph run      |

---

## Project layout

```
apps/
  api/        Hono server, LangGraph graphs, RAG
    src/graph/analysis.ts   section analysis (map-reduce with Send)
    src/graph/ask.ts        corrective RAG for Ask mode
    src/rag/                chunking, BM25, in-memory vector store, hybrid search
    src/llm/                OpenAI wiring + mock model
  web/        React app
    src/components/ui/      shadcn primitives (Tailwind)
    src/components/*.tsx    custom UI (SCSS modules)
packages/
  shared/     Zod schemas and types shared by the API, the LLM output and the UI
```

## How it works

### 1. Section analysis: map-reduce graph

```
START → splitSections ─┬─ Send → analyzeSection (Summary)    ─┐
                       ├─ Send → analyzeSection (Experience) ─┼─► summarize → END
                       └─ Send → analyzeSection (…)          ─┘
```

- `splitSections` is deterministic (no LLM). It detects headings and keeps character offsets so the UI can jump to any section.
- LangGraph's `Send` runs one `analyzeSection` per section **in parallel**. Each returns typed output (summary, strengths, improvements, rating) through `withStructuredOutput` + Zod.
- If one section fails, it's recorded and skipped, and you still get a partial result.
- Progress streams to the UI over **Server-Sent Events** as each node finishes.

### 2. Search: hybrid retrieval

- Each section is split separately (`RecursiveCharacterTextSplitter`), so a chunk never mixes two jobs. Every chunk keeps its offsets in the resume.
- **Semantic** search uses OpenAI embeddings in a `MemoryVectorStore`. **Keyword** search uses BM25.
- The two result lists are merged with **Reciprocal Rank Fusion**: exact terms like "GraphQL" always match, and so do differently worded ideas like "made the app faster".

### 3. Ask: corrective RAG graph

```
START → retrieve → gradeRelevance ─┬─ relevant ─────────────► generate → END   (answer + [n] citations)
           ▲                       ├─ none, 1st try ─► rewriteQuery ─┐
           └───────────────────────┼─────────────────────────────────┘
                                   └─ none, 2nd try ─► notFound → END  ("not in your resume")
```

The answer may only use passages the grader marked as relevant. Citation markers that don't point at a real passage are removed.

### Privacy

Resumes live **only in memory** for 30 minutes after the last use, then they're deleted. Nothing is written to disk or a database. Text is sent to OpenAI for analysis and embeddings.

---

## CI/CD (`.github/workflows/ci-cd.yml`)

```
push / PR ──► CI: yarn install → lint → typecheck → test (mock LLM) → build
                    │ main only
                    ▼
              Docker image → ghcr.io/<you>/<repo>:latest
                    │
                    ▼
              Deploy: POST to Render deploy hook (if the secret is set)
```

**Deploy on Render, one time:**
1. Push the repo to GitHub. The first run on `main` publishes the image to GitHub Container Registry. Make the package public under GitHub → Packages, or give Render registry credentials.
2. On Render, create a **Web Service** from the existing image `ghcr.io/<you>/<repo>:latest`.
3. In its environment, add `OPENAI_API_KEY`. The port is `8787`.
4. Copy the service's **Deploy Hook** URL into the GitHub repo secret `RENDER_DEPLOY_HOOK_URL`. After that, every merge to `main` deploys automatically.

**Run the container locally:**
```bash
docker build -t resume-analyser .
docker run -p 8787:8787 -e OPENAI_API_KEY=sk-... resume-analyser   # → http://localhost:8787
```

## shadcn/ui

The primitives in `apps/web/src/components/ui` follow shadcn's format, and `components.json` is set up, so you can add more with `npx shadcn@latest add dialog`. Tailwind is used only by these primitives. Everything custom uses SCSS modules, and `src/styles/_tokens.scss` maps the shared theme variables so both share one theme.
