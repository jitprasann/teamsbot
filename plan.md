# Teams BI NLP Bot — Implementation Plan

## Goal
Build a Microsoft Teams bot (Node.js/TypeScript) that forwards user questions to an on-premise BI product's NLP REST endpoint and returns plain-text answers. The bot supports **1:1 chat**, **group chat (@mention)**, **multi-turn conversations**, and **per-user authentication** against the BI system (cookie/ticket-based). Designed for a fast local demo using **dev tunnels / ngrok**.

## Framework: Teams SDK (Latest)

> [!IMPORTANT]
> Using **Bot Framework SDK** (`botbuilder@4.23.3`) + **Teams AI Library** (`@microsoft/teams-ai@1.7.4`).
> - The newer `@microsoft/teams-sdk` package (renamed Teams AI Library) is not yet published on npm — we use its predecessor.
> - When `@microsoft/teams-sdk` becomes available, migration will be straightforward.
> - Project is manually scaffolded (not CLI-generated).

## Confirmed Decisions

| # | Topic | Decision |
|---|-------|----------|
| 1 | **BI Auth method** | Custom web login page (no OAuth). Use **Task Module (iframe)** as primary auth, **Magic Code (external browser)** as fallback. |
| 2 | **Post-login session capture** | BI redirects to a bot-hosted **callback URL** (`/auth/callback`). Bot captures **cookies + ticket** from that redirect response. |
| 3 | **NLP API auth** | Pass both **`Cookie` header** (session cookies) and **`ticket` header** (ticket value) with every NLP request. |
| 4 | **Azure / Hosting** | **Local-only by default** (no Azure Bot registration needed). Swap to full Azure mode by changing a single `.env` flag when App ID + Password are ready. |
| 5 | **NLP request format** | `POST` with JSON body: `{ "question": "...", "history": [...] }`. Bot sends full conversation history with every request. |
| 6 | **NLP response format** | **Plain text** string. No JSON parsing needed — forward directly to Teams chat. |
| 7 | **Conversation history** | Keep **all** Q&A pairs for the session (no trimming). Clear on session expiry / logout. |
| 8 | **Session expiry** | **Reactive only** — re-login prompted when BI API returns **401/403**. No fixed timeout. |
| 9 | **BI URLs** | Fully configurable via `.env` (`BI_LOGIN_URL`, `BI_NLP_URL`). No hardcoded URLs. |

## Project Structure

```
d:\Project\TeamsBot\
├── .env                           # Environment variables
├── package.json                   # Dependencies & scripts
├── tsconfig.json                  # TypeScript config
├── src/
│   ├── index.ts                   # Entry point — HTTP server + Teams app setup
│   ├── handlers/
│   │   └── messageHandler.ts      # Message activity handler (1:1 + group @mention)
│   ├── services/
│   │   └── biService.ts           # BI login + NLP query (cookie/ticket auth)
│   └── state/
│       └── sessionStore.ts        # Per-user session & conversation history store
└── manifest/
    ├── manifest.json              # Teams app manifest (personal + group scopes)
    ├── color.png                  # 192x192 app icon
    └── outline.png                # 32x32 outline icon
```

## Key Design Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| **Framework** | Teams SDK (`@microsoft/teams-sdk`) | Latest Microsoft recommendation, replaces Bot Framework SDK |
| **CLI** | `@microsoft/teams.cli` | Official scaffolding tool for Teams SDK projects |
| **Language** | TypeScript | Type safety, better DX |
| **Auth (BI)** | Task Module iframe → `/auth/callback` captures cookies + ticket | Custom web login, no OAuth needed |
| **NLP API auth** | `Cookie` header + `ticket` header on every call | Matches BI server contract |
| **Azure mode** | `.env` flag: `LOCAL_MODE=true` (default) / `false` for Azure | One change to go from local to full Teams deployment |
| **Slow responses** | Typing indicator + async processing | NLP takes 10+ seconds |
| **Group chat** | @mention only | Avoids noise in group conversations |
| **Multi-turn** | Conversation history stored per user | Supports follow-up questions |
| **Demo hosting** | Local + dev tunnel / ngrok | Fastest path to demo |

## Architecture Flow

```
Teams User → MS Teams Cloud → Dev Tunnel/ngrok → Bot (localhost:3978) → BI Server (on-prem)
                                                        ↕
                                               /auth/callback  ← BI login redirect lands here
                                               Session Store (cookies + ticket per user)
                                               History Store (conversation context per user)
```

**Auth Flow (Custom Web Login):**
1. User sends a message in Teams (1:1 or @mentions bot in group).
2. Bot checks Session Store for a valid ticket. If none → sends a card with a **"Login"** button.
3. User clicks **Login** → Teams opens a **Task Module (iframe)** showing the BI login page.
4. User completes login (including any MFA steps in the browser).
5. BI server redirects browser to bot's **`/auth/callback`** URL.
6. Bot captures **cookies** and **ticket** from the redirect, stores them in Session Store.
7. Task Module closes; bot confirms login and processes the original question.
8. Every NLP call carries `Cookie: <session>` + `ticket: <value>` headers.

> [!TIP]
> **Switching to Azure mode**: Set `LOCAL_MODE=false` in `.env` and add `MICROSOFT_APP_ID` + `MICROSOFT_APP_PASSWORD`. No code changes needed.

## Implementation Steps

### Step 1: Scaffold Project
```bash
npx @microsoft/teams.cli@latest new typescript bi-nlp-bot --template echo
```
- Generates boilerplate with Teams SDK
- Modify generated code to fit our architecture

### Step 2: BI Auth Service (`src/services/biService.ts`)
- `generateLoginUrl(userId)` → builds the BI login URL with `redirectUrl=/auth/callback?userId=<id>`
- `/auth/callback` route → captures cookies + ticket from BI redirect, saves to Session Store
- `isSessionValid(session)` → checks if ticket/session is still active
- `query(question, history, session)` → calls NLP endpoint with `Cookie` + `ticket` headers
- Uses `axios` + `tough-cookie` for cookie jar management

### Step 3: Message Handler (`src/handlers/messageHandler.ts`)
- Handle `message` activity via `app.on('message', ...)`
- 1:1 chat → process every message.
- Group chat → only respond when @mentioned (strip mention text).
- Login flow: Send Adaptive Card with "Login" button → opens Task Module (iframe). Fallback: Sign-In Card → external browser + Magic Code.
- On **401/403** from NLP call → clear session, prompt re-login.
- Send typing indicator before calling NLP service.
- Return plain-text response directly to chat.

### Step 4: Session & History Store (`src/state/sessionStore.ts`)
- In-memory Map keyed by user AAD ID
- Stores: BI cookies, ticket (no fixed expiry — expires on 401/403)
- Stores: full conversation history `{ role: 'user'|'bot', text: string }[]` (no trimming)
- Clear session + history on logout or 401/403 re-auth

### Step 5: Teams Manifest (`manifest/`)
- App manifest v1.16+ with scopes: `personal`, `team`, `groupChat`
- Placeholder icons

## Verification Plan

### Step 1: Local Testing (no Azure needed)
- Run `npm run dev`
- Use Teams SDK built-in devtools at `http://localhost:3979/devtools` for testing
- Test: welcome message, login flow, NLP query, typing indicator, multi-turn

### Step 2: Teams Integration (requires Azure Bot registration)
- Start dev tunnel or `ngrok http 3978`
- Set messaging endpoint in Azure Bot Service
- Zip `manifest/` → sideload in Teams
- Test: 1:1 chat, group chat @mention, multi-turn context
