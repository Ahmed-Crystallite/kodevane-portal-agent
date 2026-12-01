# Setup

The demo has two parts:

- **Website** (Vercel): the dashboard at `/`, run logs at `/runs/<id>`, and the fake Halden Supply portal at `/portal`.
- **Agent** (GitHub Actions): `agent/run.ts` opens the portal in Chromium, does the work and writes every step to Supabase.

## 1. Supabase
1. Create a new project (free plan is fine).
2. SQL editor → paste `supabase/schema.sql` → Run. It creates the tables, the starting stock and the public `run-shots` bucket for screenshots.
3. Project Settings → API Keys: copy the project URL and a **secret** key.

## 2. Google Sheet
1. Create a Google Sheet, e.g. "Halden Supply orders".
2. Extensions → Apps Script → paste `docs/google-sheet.gs` → Save.
3. Project Settings → Script properties → add `SHEET_WEBHOOK_SECRET` (same value as in `.env.local`).
4. Deploy → New deployment → Web app → Execute as **Me**, Who has access **Anyone** → Deploy → copy the web app URL (`SHEET_WEBHOOK_URL`).
5. Share → "Anyone with the link: Viewer" → copy the link (`NEXT_PUBLIC_SHEET_URL`), so visitors can see the rows arrive.
6. After changing the script later: Deploy → **Manage deployments** → ✏️ → Version: **New version** → Deploy. This keeps the same web app URL.

## 3. GitHub
1. Create a repo `kodevane-portal-agent` and push.
2. Settings → Secrets and variables → Actions:
   - **Secrets:** `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `PORTAL_USER`, `PORTAL_PASSWORD`, `OPENAI_API_KEY`, `SHEET_WEBHOOK_URL`, `SHEET_WEBHOOK_SECRET`, optional `RESEND_API_KEY`, `ALERT_EMAIL`.
   - **Variables:** `SITE_URL` (the Vercel URL), `OPENAI_MODEL` (e.g. `gpt-5-mini`).
3. Create a fine-grained personal access token: only this repo, permission **Actions: Read and write**. This is `GITHUB_TOKEN` for Vercel.

## 4. Vercel
Import the repo and add: `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `PORTAL_USER`, `PORTAL_PASSWORD`, `SESSION_SECRET`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_SHEET_URL`, `GITHUB_TOKEN`, `GITHUB_REPO` (`user/kodevane-portal-agent`), `GITHUB_WORKFLOW` (`agent.yml`), `GITHUB_REF` (`main`).

The agent and the website must share the same `PORTAL_USER` and `PORTAL_PASSWORD`. Use a long random password (20+ characters): login attempts are limited per network, and a random password makes guessing hopeless even across many networks.

Before going live, delete local test runs so the public run log starts clean (SQL editor: `delete from pa_runs;` then empty the `run-shots` bucket).

## 5. Try it
- Dashboard → **Run the agent now**. The run page fills in step by step with screenshots.
- Switch the portal to **Redesign** and run again: steps that had to adapt show "Healed with AI".
- When stock is low, approve the restock on the dashboard; a second run posts it and checks the new totals.

## Run the agent locally
```
bunx playwright install chromium
node --env-file=.env.local --experimental-strip-types agent/run.ts
```
With `bun dev` running, set `SITE_URL=http://localhost:3000`.

## Costs and limits
- GitHub Actions: free minutes cover a daily run plus demos (about 1 minute each).
- OpenAI: only called when a step has to heal (redesign layout), a few cents at most per run.
- Runs from the dashboard ("Run now" plus approvals): 3 per hour per visitor, 30 per day in total. One run at a time, enforced by the database.
- Runs and screenshots older than 30 days are deleted by the daily run.
