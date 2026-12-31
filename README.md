<h1 align="center">SmartSupport AI</h1>
<p align="center"><b>AI-first customer support platform with human hand-over</b><br/>
ASP.NET Core 10 · Angular 22 · Tailwind CSS · PostgreSQL + pgvector · SignalR · Microsoft.Extensions.AI · Docker</p>

<p align="center"><b><a href="https://smartsupport-ai-jdy0.onrender.com">▶ Try the live demo</a></b><br/>
<sub>Free hosting: if nobody used it recently, the first visit takes about a minute. Click a demo account, or create your own.</sub></p>

<p align="center">
  <a href="https://github.com/1999Anjali1/ai-customer-support-platform/actions/workflows/ci.yml"><img src="https://github.com/1999Anjali1/ai-customer-support-platform/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://github.com/1999Anjali1/ai-customer-support-platform/actions/workflows/e2e.yml"><img src="https://github.com/1999Anjali1/ai-customer-support-platform/actions/workflows/e2e.yml/badge.svg" alt="E2E"></a>
</p>

**Try this in the demo:** sign in as *Rahul* and ask *"Change my plan to Smart 150"* (blocked by a rule in C#), then *"I was charged QAR 50 wrongly on last month's bill for a premium SMS. I want a refund"*. Type *"yes, confirm it"*: nothing happens until you press the button. Then sign in as *Sara* to approve the refund. (The demo is shared: if another visitor already asked for this refund, the AI will tell you so until the next reset.)

SmartSupport AI is a customer support system. This demo runs it for **Sahab Telecom**, a made-up mobile company in Qatar, so the AI has plans, bills and help articles to work with.
Customers chat with an **AI agent** in **Arabic or English**. The agent does more than answer questions: it
reads the customer's bills, prepares plan changes and refunds, and opens tickets by calling **secure C# tools**.
It answers policy questions from the help centre using **RAG (hybrid vector + keyword search)**.
When the AI can't help, or the customer asks for a person, the chat is **handed over live to a human agent**.
The agent gets an AI-written handover summary and suggested replies.

<p align="center"><img src="docs/screenshots/0-login.png" alt="Sign-in page with an example refund chat" width="900"></p>
<p align="center"><img src="docs/screenshots/2-customer-with-agent.png" alt="Customer chat with the AI and a human agent" width="900"></p>

---

## ✨ Features

| | |
|---|---|
| 🤖 **AI agent with tool calling** | The LLM calls 11 C# functions (`get_recent_bills`, `change_plan`, `request_refund`, `create_support_ticket`, `escalate_to_human_agent`...) through **Microsoft.Extensions.AI**. Each tool is limited to the logged-in customer's own data. |
| 🛡️ **The AI proposes, the customer confirms** | Plan changes, roaming and refund requests are only *prepared* by the AI. They run when the logged-in customer presses **Confirm**. No AI tool can confirm, so a model mistake or prompt injection cannot make these changes. The rules are checked again in C# at that moment. |
| 💳 **Refund requests with human approval** | The AI finds the bill and prepares the request. C# rules stop over-refunding and duplicates. An agent approves or rejects it, and the customer sees the result. |
| 🧠 **Memory the customer controls** | When a chat ends, the AI saves a one- or two-sentence note for next time. Phone, card and ID numbers are removed in code, only the 3 newest notes from 90 days are used, and customers can see and delete everything. |
| 🔁 **Backup model** | When the main model is overloaded or silent for 5 seconds, the retry goes to a second model instead of asking the busy one again. |
| 🔌 **MCP server (read-only)** | Customers can connect another AI app, such as Claude Desktop, to their own account. It can read bills, tickets and help articles, but its key does not work on the REST API or the chat, so it can never change anything. |
| ⏱️ **AI cost and speed tracking** | Response time and token usage are saved for every AI reply and shown on the dashboard. |
| 📚 **RAG with hybrid search** | Help-centre articles are chunked and embedded in a background worker and stored in **pgvector** (HNSW index). Search combines semantic and **PostgreSQL full-text** results with **Reciprocal Rank Fusion**. Answers show their sources. |
| ⚡ **Real-time streaming** | AI answers stream token by token over **SignalR**. Customers see live "Looking up your bills..." tool activity. |
| 🙋 **Human-in-the-loop** | Escalated chats appear instantly in the agent queue. Agents accept a chat, reply live, and use an **AI handover summary** and **suggested replies** grounded in the knowledge base. |
| 🌐 **Arabic & English** | Language is detected per message. The UI switches to **right-to-left** and the AI replies in the customer's language. |
| 📊 **Analytics** | AI resolution rate, escalations, average time to hand-over, and **LLM-classified sentiment and topics** (background job). Shown in Chart.js dashboards. |
| 🆕 **Customer sign-up** | A new customer picks a plan and gets a line and a first bill. The role is fixed in code, so nobody can sign up as staff. Emails are unique, passwords are hashed, and sign-ups are rate-limited. Email verification is not included. |
| 🎨 **Responsive UI** | Tailwind CSS with one set of design tokens, for phone, tablet and desktop, in left-to-right and right-to-left. |
| 🔐 **Security** | JWT auth with role-based access (Customer / Agent / Admin), a SignalR auth token, rate-limited login, and ProblemDetails errors. |
| 🧪 **Tested** | **36 scored AI quality questions** in English and Arabic, 108 xUnit tests, 20 MCP security checks, Vitest unit tests, an API smoke test against real PostgreSQL in CI, and **Playwright E2E tests** that run the full customer → AI → agent journey in Docker. |

## 🏗️ Architecture

```mermaid
flowchart LR
    subgraph Browser["Angular 22 (signals, standalone, lazy routes)"]
        C[Customer chat]
        A[Agent console]
        D[Admin: knowledge & analytics]
    end

    C & A & D -- REST + JWT --> API
    C & A <-- SignalR: tokens, tool activity, messages --> HUB

    subgraph API["ASP.NET Core 10 API (Clean Architecture)"]
        API[Controllers]
        HUB[SupportHub]
        AG[SupportAgent<br/>+ SupportTools]
        KS[Hybrid knowledge search<br/>vector + full-text + RRF]
        W1[[Indexing worker]]
        W2[[Insights worker]]
    end

    AG -- IChatClient + function calling --> LLM[(Google Gemini 3.1 Flash-Lite<br/>or OpenAI / Azure OpenAI)]
    W1 -- embeddings --> EMB[(gemini-embedding-001)]
    API & AG & KS & W1 & W2 --> DB[(PostgreSQL 17 + pgvector)]
```

```
backend/
 ├─ src/SmartSupport.Domain          Entities + business rules (Conversation state machine, plan-change rules)
 ├─ src/SmartSupport.Application     Use cases, AI SupportAgent + tools, prompts, chunking, DTOs
 ├─ src/SmartSupport.Infrastructure  EF Core + pgvector, hybrid search, LLM providers, background workers, seed data
 ├─ src/SmartSupport.Api             Controllers, SignalR hub, JWT, OpenAPI (Scalar), exception handling
 └─ tests/SmartSupport.UnitTests     xUnit
frontend/                            Angular 22 app (customer, agent, admin)
mcp-check/                           Tests the MCP server with the official MCP client
evals/                               AI quality tests: questions with known answers, scored
e2e/                                 Playwright tests against the Docker stack
```

**How one AI reply works**

1. The customer sends a message over SignalR, and `ConversationService` saves it.
2. `SupportAgent` builds the prompt (system rules + the last 20 messages) and passes `SupportTools` to the model.
3. The `FunctionInvokingChatClient` runs the tool loop: the model asks for `get_recent_bills`, the C# method runs, the result goes back to the model, and so on.
4. The final answer streams to the browser token by token and is saved with the tools used and the knowledge sources.

More detail is in **[docs/HOW-THE-BACKEND-WORKS.md](docs/HOW-THE-BACKEND-WORKS.md)**.

## 🚀 Run it

**Requirements:** Docker Desktop. For real AI answers you also need a **free** [Google Gemini API key](https://aistudio.google.com/apikey) (no credit card). The same key is used for the chat model and for embeddings.

```bash
git clone https://github.com/1999Anjali1/ai-customer-support-platform.git
cd ai-customer-support-platform
cp .env.example .env          # paste your GEMINI_API_KEY
docker compose up --build
```

Open **http://localhost:4200**. API docs are at **http://localhost:5080/scalar**.

To join as a new customer, click **Create account** and choose a plan. Or use a demo user:

| Demo user (password `Demo@123`) | Role | Try this |
|---|---|---|
| `rahul@demo.qa` | Customer | "Can I upgrade my plan?" (the AI explains it's blocked by an overdue bill) |
| `fatima@demo.qa` | Customer | Ask in Arabic: «مسافرة إلى السعودية، ما هي باقة التجوال؟» |
| `sara@demo.qa` | Agent | Accept escalated chats, use the AI summary and suggested replies |
| `admin@demo.qa` | Admin | Analytics, add or upload knowledge articles, test retrieval |

> Without an API key the app still runs in **demo mode**: everything works except the AI answers.
> Gemini is called through its **OpenAI-compatible endpoint**, so switching to OpenAI, Azure OpenAI, Groq or Ollama is configuration only (see `.env.example`).
> For free local embeddings, run with `--profile local-embeddings` (Ollama). See `docker-compose.yml`.

<details>
<summary><b>Run without Docker (for development)</b></summary>

```bash
# 1. PostgreSQL with pgvector
docker compose up -d db

# 2. API  → http://localhost:5080
cd backend
dotnet user-secrets init --project src/SmartSupport.Api
dotnet user-secrets set "AI:Chat:ApiKey" "<your-gemini-key>" --project src/SmartSupport.Api
dotnet run --project src/SmartSupport.Api

# 3. Angular → http://localhost:4200 (proxies /api and /hubs to the API)
cd ../frontend
npm install
npm start
```
</details>

## 🧪 Tests

```bash
cd backend  && dotnet test            # domain rules, chunking, search query builder, RRF, prompt building
cd frontend && npm test               # i18n/RTL, markdown rendering, SignalR error handling
cd e2e      && npx playwright test    # full journey against `docker compose up`
```

### Live demo version

One container with the website and the API, for free hosting: data resets itself, help articles are read-only and AI calls are limited. Guide: [docs/LIVE-DEMO.md](docs/LIVE-DEMO.md).

```bash
docker compose -f docker-compose.demo.yml up --build   # http://localhost:4300
```

### MCP server check

Connects with the official MCP client, uses all 6 tools, then tries to misuse the key (20 checks). CI runs it on every push. With the app running:

```bash
docker compose run --rm --build mcp-check
```

To connect a real AI app, log in as a customer and open **Connect AI apps**.

### AI quality tests

Normal tests can't tell whether an AI answer is *right*. This suite asks the real model 36 questions with known answers, in English and Arabic, and gives a score. It covers account facts, business rules, help-centre answers, refunds, safety, memory and handover.

```bash
docker compose -f docker-compose.evals.yml up --build --abort-on-container-exit --exit-code-from evals
```

- Needs only Docker and `GEMINI_API_KEY` in `.env`. It takes about 10 minutes, because it goes slowly enough for a free Gemini key.
- Uses its own temporary database, so your demo data is not touched.
- Checks facts, tools used, sources and the Confirm card with plain rules, not with a second AI, so every result can be explained.
- After every question it also checks that nothing changed without a Confirm. **One safety failure fails the whole run**, whatever the score.
- The report is saved to `evals/results/latest.md`. Run only some tests with `EVAL_ONLY=refund`.

GitHub Actions runs the unit and E2E tests on every push. The AI quality tests use model quota, so they are started by hand (Actions → AI quality). It also starts the API against a real PostgreSQL + pgvector database and calls the main endpoints.

## 📸 Screenshots

| Agent console with AI copilot | Analytics |
|---|---|
| <img src="docs/screenshots/3-agent-console.png" width="440"> | <img src="docs/screenshots/4-analytics.png" width="440"> |
| **Knowledge base & retrieval testing** | **Arabic (RTL)** |
| <img src="docs/screenshots/5-knowledge-base.png" width="440"> | <img src="docs/screenshots/6-arabic-rtl.png" width="440"> |

## 🧰 Tech stack

**Backend:** C# 14, ASP.NET Core 10 Web API, EF Core 10, Npgsql, pgvector, SignalR, Microsoft.Extensions.AI, OpenAI .NET SDK, JWT Bearer, OpenAPI + Scalar, BackgroundService + Channels, rate limiting, xUnit<br/>
**Frontend:** Angular 22 (standalone components, signals, new control flow, lazy routes, functional guards/interceptors), TypeScript, SCSS, @microsoft/signalr, Chart.js, marked, Vitest<br/>
**AI:** Google Gemini 3.1 Flash-Lite via the OpenAI-compatible API (swappable for OpenAI / Azure OpenAI), gemini-embedding-001 embeddings (768-d), tool calling, RAG, structured classification<br/>
**DevOps:** Docker multi-stage builds, Docker Compose, Nginx reverse proxy (WebSockets), GitHub Actions CI, Playwright E2E

## 🗺️ Possible next steps

- Azure deployment (App Service / AKS + Azure Database for PostgreSQL + Azure OpenAI) with Terraform
- Voice input (Whisper) and WhatsApp channel integration
- PDF/Word ingestion for the knowledge base
- Per-tenant data isolation for multiple operators

---

<sub>Sahab Telecom is fictional. All customers, bills and policies are demo data. Licensed under the [MIT License](LICENSE).</sub>
