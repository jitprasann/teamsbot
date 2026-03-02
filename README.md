# Teams BI NLP Bot

A Microsoft Teams bot that forwards natural language questions to an on-premise BI system's NLP REST API. Supports 1:1 chat, group chat (@mention), multi-turn conversations, and per-user web-based authentication.

---

## Table of Contents

- [Prerequisites](#prerequisites)
- [Quick Start (Local Testing)](#quick-start-local-testing)
- [Configuration (.env)](#configuration-env)
- [Authentication Flow](#authentication-flow)
- [Deploy to Azure (Production)](#deploy-to-azure-production)
- [Sideload to Microsoft Teams](#sideload-to-microsoft-teams)
- [Testing Checklist](#testing-checklist)
- [Project Structure](#project-structure)
- [Troubleshooting](#troubleshooting)

---

## Prerequisites

| Requirement | Version | Notes |
|---|---|---|
| **Node.js** | 18+ | [Download](https://nodejs.org/) |
| **npm** | 9+ | Comes with Node.js |
| **TypeScript** | 5+ | Installed as devDependency |
| **ngrok** or **Dev Tunnels** | Latest | Required to expose localhost to Teams cloud |
| **Azure subscription** | — | Only needed for Azure Bot registration (production) |
| **Microsoft 365 tenant** | — | With sideloading enabled for testing |

---

## Quick Start (Local Testing)

### 1. Install Dependencies

```bash
cd d:\Project\TeamsBot
npm install
```

### 2. Configure Environment

Copy the example env file and update the BI server URLs:

```bash
cp .env.example .env
```

Edit `.env`:
```env
# Keep LOCAL_MODE=true for local testing (no Azure credentials needed)
LOCAL_MODE=true

# Point these to your actual BI server
BI_LOGIN_URL=http://your-bi-server:port/login
BI_NLP_URL=http://your-bi-server:port/api/nlp/query

# Your bot's public-facing URL (will be set after starting the tunnel)
BOT_BASE_URL=https://your-tunnel-url.ngrok-free.app
```

### 3. Build & Start the Bot

```bash
# Option A: Development mode (auto-restarts on file changes)
npm run dev

# Option B: Production build
npm run build
npm start
```

You should see:
```
============================================================
  Teams BI NLP Bot
  Mode: LOCAL (no Azure credentials)
  Server: http://localhost:3978
  Messages endpoint: http://localhost:3978/api/messages
  Auth callback: http://localhost:3978/auth/callback
============================================================
```

### 4. Expose to the Internet (Required for Teams)

Teams cloud needs to reach your local bot. Use **ngrok** or **Dev Tunnels**:

#### Option A: ngrok
```bash
ngrok http 3978
```
Note the HTTPS forwarding URL (e.g., `https://abc123.ngrok-free.app`).

#### Option B: VS Code Dev Tunnels
```bash
devtunnel create --allow-anonymous
devtunnel port create -p 3978
devtunnel host
```

### 5. Update BOT_BASE_URL

After starting the tunnel, update `.env` with your tunnel URL:
```env
BOT_BASE_URL=https://abc123.ngrok-free.app
```
Restart the bot for the change to take effect.

### 6. Verify the Bot is Running

Open your browser and navigate to:
```
http://localhost:3978/
```
You should see a JSON response:
```json
{
  "status": "ok",
  "bot": "Teams BI NLP Bot",
  "mode": "local",
  "timestamp": "2026-03-02T..."
}
```

Also verify the tunnel works:
```
https://abc123.ngrok-free.app/
```

---

## Configuration (.env)

| Variable | Default | Description |
|---|---|---|
| `LOCAL_MODE` | `true` | `true` = no Azure creds needed. `false` = Azure mode. |
| `MICROSOFT_APP_ID` | *(empty)* | Azure Bot registration App ID (only when `LOCAL_MODE=false`) |
| `MICROSOFT_APP_PASSWORD` | *(empty)* | Azure Bot registration App Password (only when `LOCAL_MODE=false`) |
| `PORT` | `3978` | Local HTTP server port |
| `BOT_BASE_URL` | `http://localhost:3978` | Public-facing URL (ngrok/devtunnel URL in production) |
| `BI_LOGIN_URL` | `http://bi-server:port/login` | BI system's web login page URL |
| `BI_NLP_URL` | `http://bi-server:port/api/nlp/query` | BI NLP query REST endpoint |
| `AUTH_CALLBACK_PATH` | `/auth/callback` | Path where BI login redirects after success |

---

## Authentication Flow

```
User clicks "Login" in Teams
        │
        ▼
┌─────────────────────────────┐
│  Task Module opens (iframe) │ ← Primary method
│  Shows BI login page        │
└──────────┬──────────────────┘
           │  (or external browser → Magic Code fallback)
           ▼
User completes login (MFA, etc.)
           │
           ▼
BI redirects browser to:
  /auth/callback?userId=<aadId>&ticket=<ticket>
  (with session cookies in headers)
           │
           ▼
Bot captures cookies + ticket → stores in Session Store
           │
           ▼
Task Module closes → Bot sends "✅ Logged in!"
           │
           ▼
All subsequent NLP calls carry:
  Cookie: <session cookies>
  ticket: <ticket value>
```

**Session expiry**: No timers. The bot only prompts re-login when the BI API returns **401** or **403**.

---

## Deploy to Azure (Production)

### Step 1: Register the Bot in Azure

1. Go to [Azure Portal](https://portal.azure.com/) → **Create a resource** → search **Azure Bot**.
2. Fill in:
   - **Bot handle**: `bi-nlp-bot`
   - **Pricing tier**: F0 (free)
   - **Microsoft App ID**: Click **Create New** → note down the **App ID** and **App Password**.
3. Click **Create**.

### Step 2: Enable the Teams Channel

1. Open your newly created Azure Bot resource.
2. Go to **Channels** → click **Microsoft Teams** → **Save**.

### Step 3: Set the Messaging Endpoint

1. In Azure Bot → **Configuration** → **Messaging endpoint**:
   ```
   https://your-tunnel-url.ngrok-free.app/api/messages
   ```
   (Replace with your actual tunnel/production URL.)
2. Click **Apply**.

### Step 4: Update `.env` with Azure Credentials

```env
LOCAL_MODE=false
MICROSOFT_APP_ID=<your-app-id-from-step-1>
MICROSOFT_APP_PASSWORD=<your-app-password-from-step-1>
BOT_BASE_URL=https://your-tunnel-url.ngrok-free.app
```

### Step 5: Restart the Bot

```bash
npm run dev
```

You should now see:
```
  Mode: AZURE
```

---

## Sideload to Microsoft Teams

### Step 1: Update the Manifest

Edit `manifest/manifest.json` and replace `{{MICROSOFT_APP_ID}}` with your actual Azure Bot **App ID**:

```json
"id": "your-actual-app-id-here",
...
"bots": [{
  "botId": "your-actual-app-id-here",
  ...
}]
```

### Step 2: Add App Icons

Place two icon files in the `manifest/` folder:
- `color.png` — 192×192 pixels (full color app icon)
- `outline.png` — 32×32 pixels (transparent outline icon)

### Step 3: Create the App Package

Zip the contents of the `manifest/` folder:

```powershell
cd d:\Project\TeamsBot\manifest
Compress-Archive -Path .\* -DestinationPath ..\bi-nlp-bot.zip -Force
```

### Step 4: Sideload in Teams

1. Open **Microsoft Teams**.
2. Click **Apps** (left sidebar) → **Manage your apps** → **Upload an app**.
3. Click **Upload a custom app** → select `bi-nlp-bot.zip`.
4. Click **Add** to install the bot.

> **Note**: Your M365 admin may need to enable sideloading. Go to **Teams Admin Center** → **Teams apps** → **Setup policies** → enable **Upload custom apps**.

### Step 5: Start Chatting

- **1:1 chat**: Click the bot in your chat list and type any question.
- **Group chat**: Add the bot to a group chat and @mention it: `@BI Assistant what were sales last month?`

---

## Testing Checklist

### Local Testing (no Azure)

| # | Test | Expected Result |
|---|------|-----------------|
| 1 | `GET http://localhost:3978/` | JSON health check response |
| 2 | `GET http://localhost:3978/auth/callback?userId=test&ticket=abc` | Auth callback HTML page loads |
| 3 | Bot starts without errors | Console shows "Mode: LOCAL" |

### Teams Integration Testing

| # | Test | Expected Result |
|---|------|-----------------|
| 1 | Send a message in 1:1 chat (first time) | Bot sends Adaptive Card with "Login" button |
| 2 | Click "Login" button | Task Module (iframe) opens with BI login page |
| 3 | Complete BI login | Task Module closes, bot confirms "✅ Logged in!" |
| 4 | Send a question after login | Bot shows typing indicator → returns NLP answer |
| 5 | Send follow-up question | Bot sends previous history + new question to NLP API |
| 6 | Force session expiry (BI returns 401) | Bot says "⚠️ Session expired" and shows Login card again |
| 7 | Type `/logout` | Bot confirms logout, next message triggers Login card |
| 8 | @mention bot in group chat | Bot responds to the mentioned user only |
| 9 | Message in group chat (no @mention) | Bot does NOT respond |
| 10 | Click "Open in Browser" on Login card | BI login opens in external browser (Magic Code flow) |

---

## Project Structure

```
d:\Project\TeamsBot\
├── .env                              # Environment variables (gitignored)
├── .env.example                      # Template for .env
├── .gitignore
├── package.json                      # Dependencies & scripts
├── tsconfig.json                     # TypeScript config
├── plan.md                           # Architecture & design decisions
├── README.md                         # ← You are here
├── src/
│   ├── index.ts                      # Express server + CloudAdapter + routes
│   ├── handlers/
│   │   └── messageHandler.ts         # Message + Task Module handlers
│   ├── services/
│   │   └── biService.ts              # BI login URL, auth callback, NLP query
│   ├── state/
│   │   └── sessionStore.ts           # In-memory session + history store
│   └── auth/
│       └── authCallback.html         # Post-login page (closes Task Module / Magic Code)
└── manifest/
    ├── manifest.json                 # Teams app manifest
    ├── color.png                     # 192x192 app icon (TODO)
    └── outline.png                   # 32x32 outline icon (TODO)
```

---

## Troubleshooting

| Problem | Solution |
|---------|----------|
| Bot doesn't respond in Teams | Check that ngrok/tunnel is running and the messaging endpoint in Azure matches your tunnel URL |
| `LOCAL_MODE` but Teams can't reach bot | You still need a tunnel even in local mode — Teams cloud must reach `http://localhost:3978` |
| Login card shows but Task Module won't open | Your BI login page may block iframes (X-Frame-Options). Use the "Open in Browser" fallback instead |
| 401/403 after login | Check that the BI redirect is sending both `ticket` query param and cookies to `/auth/callback` |
| `npm run dev` crashes on start | Ensure `.env` file exists. Run `cp .env.example .env` if missing |
| TypeScript build errors | Run `npm install` to ensure all dependencies + type definitions are installed |
| Bot says "session expired" immediately | The BI server may be rejecting the stored cookies/ticket. Check BI server logs |
| Magic Code not appearing | Ensure the BI redirect URL includes `?code=<value>` query param for external browser flow |

---

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start dev server with auto-reload (ts-node + nodemon) |
| `npm run build` | Compile TypeScript to `dist/` |
| `npm start` | Run compiled JS from `dist/` |
