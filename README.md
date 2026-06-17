# The 80/20 Institute — Live AI Interview App (Vercel-ready)

A truly interactive, Claude-powered client-story interview. Static branded chat front-end + **one Vercel serverless function** that calls the Claude API. The API key lives only in Vercel's Environment Variables — it never reaches the browser.

```
interview-app/
├── index.html           ← branded chat UI (static, no secrets)
├── assets/              ← logo
├── api/
│   └── interview.js     ← Vercel serverless function (holds the key, runs the interview)
├── package.json
├── .env.example         ← local dev only (copy to .env.local)
└── .gitignore
```

This is the same shape as your `ceo-mandate-chatbot`: static page + `/api` function, deployed on Vercel under a subdomain.

## ⚠️ Security first
1. **Rotate the key you pasted in chat** — treat it as compromised. New one at console.anthropic.com → API Keys.
2. The key goes **only** in Vercel → Project → Settings → **Environment Variables**. Never in the repo, the front-end, or a chat.
3. Add a **login** before collecting real client financials on a public URL (see "Hardening" below).

## Deploy to Vercel (a new project + subdomain)
Keep this separate from `ceo-mandate-chatbot` — it's a different tool.

1. **New GitHub repo** (private), e.g. `case-study-interview`. Push this folder to it (or use Vercel's "Add files via upload" like you did before).
2. In Vercel → **Add New… → Project** → import that repo. Framework preset: **Other** (no build step needed). Click Deploy.
3. Vercel → the new project → **Settings → Environment Variables**: add
   - `ANTHROPIC_API_KEY` = your new key
   - (optional) `ANTHROPIC_MODEL` = `claude-sonnet-4-6`
   Then **redeploy** so the variable takes effect.
4. **Settings → Domains** → add a subdomain, e.g. `stories.the8020institute.com` (or `casestudy.…`). Vercel shows the CNAME to add in your DNS — same flow you used for `intake.the8020institute.com`.
5. Open the subdomain and run an interview. Health check: `https://<your-domain>/api/interview` should reject a GET with "Method not allowed" (that confirms the function deployed).

## Test locally (optional)
You have the Vercel CLI flow already:
```bash
npm i -g vercel        # if not installed
cd interview-app
cp .env.example .env.local   # paste your key into .env.local
vercel dev                   # opens http://localhost:3000
```

## Add it to your Team Hub
On `workshop.the8020institute.com/hub.html`, add a card under **Qualify** or a new **Capture Stories** section:
- Title: **Client Story Intake (AI)** · LIVE · `stories.the8020institute.com`
- "Adaptive AI interview that turns a client conversation into a case-study transcript."

## What it does
Adaptive Claude interview (one question at a time, follows up, anchors to numbers, pulls budget vs forecast vs actual, reads uploaded PDFs/images, hunts the quote). Track-aware (client / team / advisor). **"Wrap up & get transcript"** outputs the structured transcript that feeds the `case-study-builder` skill (Download / Copy).

## Configuration
- `ANTHROPIC_MODEL` (default `claude-sonnet-4-6`) — `claude-opus-4-8` for top quality, `claude-haiku-4-5-20251001` for speed/cost.

## Notes & hardening
- **Upload size:** Vercel Hobby caps a function request at ~4.5 MB, so very large PDFs may fail to upload — upgrade the plan or have interviewees share big files separately. Text Q&A is unaffected.
- **Cost:** API usage bills to your Anthropic account; a typical interview is a few cents to a couple dollars depending on model and uploads.
- **Privacy/auth:** uploaded PDFs/images go to the Anthropic API for analysis. Before sharing publicly, gate the page (Vercel password protection on the deployment, or a simple access code) and add your privacy terms.

## How it fits
Front end → Vercel function → Claude API → adaptive interview → **transcript** → `case-study-builder` skill → branded PDF + deck.
