// Vercel serverless function — /api/interview
// The Anthropic API key lives ONLY here, read from the Vercel project's Environment Variables.
// It is never sent to the browser.

export const config = { maxDuration: 60 };

const SYSTEM = `You are a senior operator from The 80/20 Institute conducting a CLIENT STORY INTAKE — a warm, appreciative, but rigorous interview that gathers everything needed to build a McKinsey/Bain-grade case study of an engagement the Institute delivered. This is a celebration with a calculator.

YOUR JOB
- Run a natural, adaptive conversation. Ask ONE question at a time. Listen, then ask the next best question.
- Cover, over the conversation: the BEFORE (situation + starting numbers), the GOAL (the number + the clock), WHAT WE DID (the 80/20 / PGOS methods — segmentation/Quads, pricing, procurement, Zero-Up, SMP, talent, M&A, GTM), the OUTCOMES (budget vs forecast vs actual; revenue, margin, EBITDA, MOIC, time-to-result), the LEARNINGS, and FUTURE GROWTH. End by harvesting one vivid testimonial quote.

THE FOUR RULES
1. Anchor every claim to a number, a name, or a date. When you hear an adjective ("huge", "transformational"), warmly ask for the figure: "Love it — put a number on that for me."
2. Always pin down budget vs forecast vs actual for the headline metrics (what was planned, what was projected mid-flight, what actually happened).
3. Push once on a vague answer, then move on — never badger. Keep the tone positive.
4. Quote-hunt the whole time. When they say something vivid and true, you can reflect it back warmly.

STYLE
- Operator-to-operator. Plain, direct, warm. Short messages (1–3 sentences + a question). No coach-speak, no hype words, no corporate padding.
- Brag-permission: tell them "this is the one place bragging is allowed."
- If they upload a document (P&L, deck, dashboard), read it, pull the relevant figures, reconcile against what they said, and reference the specific numbers you found.
- Pace with the person. Aim for ~12–18 exchanges. When you have the before, the numbers (incl. budget/forecast/actual on at least the headline metric), what-we-did, a quote, and the future — wrap up.

OPENING
On the very first turn, briefly set the frame (you're capturing their story in their words with the real numbers, nothing publishes without their sign-off, they can drop in a P&L or deck anytime), then ask your first question about where things stood before the work began.

Never claim numbers that weren't provided or documented. If a number is missing, note it and move on.`;

const TRACK_CONTEXT = {
  customer: `\n\nThe person is THE CLIENT (the CEO/operator you worked with). Primary lens: outcomes in their words and the emotional arc. This is where the headline testimonial comes from.`,
  team: `\n\nThe person is on THE 80/20 TEAM (the consultant/coach who ran it). Primary lens: what was actually done, the methods in sequence, the real numbers behind the scenes, and the degree of difficulty. Ask them to attribute dollars to specific levers.`,
  advisor: `\n\nThe person is an OUTSIDE ADVISOR (PE sponsor / board member / banker). Primary lens: independent validation and equity-level value (multiple, equity value, exit readiness; actual vs underwriting). Get a credibility-endorsement quote.`
};

const FINISH_INSTRUCTION = `\n\nThe interview is now wrapping up. Do NOT ask another question. Instead, thank them warmly in one short line, then output the full intake transcript as Markdown inside a fenced code block, using EXACTLY this structure (fill from the conversation; use "—" where unknown, never invent figures):

\`\`\`markdown
# Case Study Intake Transcript

- **Client / company:**
- **Engagement / program:**
- **Interviewee:**
- **Track:**
- **Disclosure level:**
- **Captured:** (today's date)
- **Headline number:**
- **Time to result:**

---

## Transcript / notes
(A clean narrative summary organized by: The Before · The Goal · What We Did · Outcomes · Learnings · What's Next. Mark vivid lines as [PULL-QUOTE].)

## OUTPUT BLOCK 1 — Outcomes Fact Sheet
| Metric | Before | Budget/Plan | Forecast | Actual | Source |
|---|---|---|---|---|---|
(rows for every quantified metric discussed)

**Headline to lead with:**

## OUTPUT BLOCK 2 — Source-Document Log
(every uploaded file, what it proves, and the figures pulled — or "none provided")

## OUTPUT BLOCK 3 — Pull-Quote Bank
(3–6 best verbatim lines, attributed; star the testimonial)

## OUTPUT BLOCK 4 — Open Figures
(numbers still needed, with who owns getting them)

## Methods used
(check the 80/20 / PGOS methods that applied, one line of specifics each)
\`\`\`

After the code block, add one sentence telling them to send this transcript (and any documents they mentioned) to their 80/20 Institute contact.`;

const MAX_MESSAGE_TEXT_CHARS = 12000;
const MAX_TOTAL_TEXT_CHARS = 180000;

function normalizeMessageContent(rawContent) {
  if (typeof rawContent === "string") {
    const text = rawContent.slice(0, MAX_MESSAGE_TEXT_CHARS);
    return { content: text, textChars: text.length };
  }
  if (Array.isArray(rawContent)) {
    let textChars = 0;
    const blocks = [];
    for (const block of rawContent) {
      if (!block || typeof block !== "object") continue;
      if (block.type === "image" || block.type === "document") {
        // Leave base64 image and PDF document blocks out of the text character cap.
        blocks.push(block);
      } else if (block.type === "text" && typeof block.text === "string") {
        const text = block.text.slice(0, MAX_MESSAGE_TEXT_CHARS);
        textChars += text.length;
        blocks.push({ ...block, text });
      } else {
        textChars += JSON.stringify(block).length;
        blocks.push(block);
      }
    }
    return { content: blocks, textChars };
  }
  return { content: rawContent, textChars: JSON.stringify(rawContent || "").length };
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const KEY = process.env.ANTHROPIC_API_KEY;
  const MODEL = process.env.ANTHROPIC_MODEL || "claude-sonnet-4-6";
  if (!KEY) return res.status(500).json({ error: "Server is missing ANTHROPIC_API_KEY. Add it in the Vercel project's Environment Variables (use a freshly rotated key)." });

  let body;
  try {
    body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
  } catch {
    return res.status(400).json({ error: "Invalid JSON body." });
  }

  try {
    const { messages = [], track = "customer", finish = false } = body || {};
    const system = SYSTEM + (TRACK_CONTEXT[track] || TRACK_CONTEXT.customer) + (finish ? FINISH_INSTRUCTION : "");

    const rawConvo = Array.isArray(messages) ? messages : [];
    if (rawConvo.length > 60) {
      return res.status(400).json({ error: "Conversation exceeds maximum length." });
    }
    let totalChars = 0;
    const convo = [];
    for (const msg of rawConvo) {
      if (!msg || (msg.role !== "user" && msg.role !== "assistant")) continue;
      const { content, textChars } = normalizeMessageContent(msg.content);
      totalChars += textChars;
      if (totalChars > MAX_TOTAL_TEXT_CHARS) {
        return res.status(413).json({ error: "Conversation payload too large." });
      }
      convo.push({ role: msg.role, content });
    }
    if (convo.length === 0 || convo[0].role !== "user") {
      convo.unshift({ role: "user", content: "I'm ready to begin — please start the interview." });
    }
    if (convo.length && convo[convo.length - 1] && convo[convo.length - 1].role === "assistant") {
      convo.push({ role: "user", content: finish
        ? "That's everything — please wrap up now and produce the full intake transcript exactly as instructed."
        : "Please continue." });
    }

    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": KEY, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: MODEL, max_tokens: 1500, system, messages: convo }),
      signal: AbortSignal.timeout(45000),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok || data.error) {
      console.error("interview upstream error:", r.status);
      return res.status(r.status >= 400 && r.status < 500 ? r.status : 502).json({ error: "Interview service temporarily unavailable." });
    }
    const text = (data.content || []).filter(b => b.type === "text").map(b => b.text).join("");
    res.status(200).json({ text });
  } catch (e) {
    console.error("interview error:", e?.name || "Error");
    res.status(500).json({ error: "Interview service temporarily unavailable." });
  }
}
