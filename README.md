# The 80/20 Institute — Live AI Interview App (Vercel-ready)

A truly interactive, Claude-powered client-story interview. Static branded chat front-end + **one Vercel serverless function** that calls the Claude API. The API key lives only in Vercel's Environment Variables — it never reaches the browser.

```
interview-app/
├── index.html           ← branded chat UI (static, no secrets)
├── assets/              ← logo
├── api/
│   ├── interview.js     ← Vercel serverless function (holds the key, runs the interview)
│   └── submit.js        ← Vercel serverless function (emails the finished transcript via Resend)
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
   - `RESEND_API_KEY` = your Resend key (required for transcript delivery — see below)
   - (optional) `MAIL_TO` = `bill@the8020institute.com` (default if omitted)
   - (optional) `MAIL_FROM` = `80/20 Institute Case Studies <noreply@the8020institute.com>` (must be a Resend-verified domain)
   - (optional) `ANTHROPIC_MODEL` = `claude-sonnet-4-6`
   Then **redeploy** so the variables take effect.
4. **Settings → Domains** → add a subdomain, e.g. `stories.the8020institute.com` (or `casestudy.…`). Vercel shows the CNAME to add in your DNS — same flow you used for `intake.the8020institute.com`.
5. Open the subdomain and run an interview. Health check: `https://<your-domain>/api/interview` and `https://<your-domain>/api/submit` should each reject a GET with "Method not allowed" (that confirms both functions deployed).

## Set up transcript delivery (Resend)
The **Finish & Send Transcript** button emails the transcript (plus uploaded documents) to the 80/20 team and CCs the interviewee. To enable it:

1. Create a free account at **resend.com**.
2. **Domains → Add Domain** → add `the8020institute.com` and add the DNS records Resend gives you (SPF/DKIM). Verification is what lets `MAIL_FROM` send as `@the8020institute.com`. *(Quick test before DNS is ready: use `MAIL_FROM=onboarding@resend.dev`.)*
3. **API Keys → Create** → copy the key into Vercel as `RESEND_API_KEY`, then redeploy.
4. Run a full interview, click Finish. You should see a green "Sent" banner; the transcript lands in `MAIL_TO` and the interviewee's inbox.

Free tier covers ~3,000 emails/month — far more than enough for case-study volume.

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
Adaptive Claude interview (one question at a time, follows up, anchors to numbers, pulls budget vs forecast vs actual, reads uploaded PDFs/images, hunts the quote). Track-aware (client / team / advisor). It collects the interviewee's name + email up front, then **"Finish & Send Transcript"** generates the structured transcript and **emails it (with attachments) to the 80/20 team via Resend**, CC'ing the interviewee — while still offering Download / Copy. The transcript feeds the `case-study-builder` skill.

## Configuration
- `ANTHROPIC_MODEL` (default `claude-sonnet-4-6`) — `claude-opus-4-8` for top quality, `claude-haiku-4-5-20251001` for speed/cost.

## Notes & hardening
- **Upload size:** Vercel Hobby caps a function request at ~4.5 MB. The interview reads files one message at a time, and on Finish the app **automatically trims the attachment bundle to stay under the limit** — any oversized files are skipped and clearly listed in the email and on-screen so they can be sent directly. Text Q&A is unaffected.
- **Delivery failures are safe:** if the email send fails (bad/missing `RESEND_API_KEY`, unverified domain, etc.), the user sees a red banner with a **Retry** button and the transcript remains downloadable — nothing is lost.
- **Cost:** API usage bills to your Anthropic account; a typical interview is a few cents to a couple dollars depending on model and uploads.
- **Privacy/auth:** uploaded PDFs/images go to the Anthropic API for analysis. Before sharing publicly, gate the page (Vercel password protection on the deployment, or a simple access code) and add your privacy terms.

## How it fits
Front end → `/api/interview` → Claude API → adaptive interview → **transcript** → `/api/submit` → Resend → email to 80/20 team (+ interviewee) → `case-study-builder` skill → branded PDF + deck.
