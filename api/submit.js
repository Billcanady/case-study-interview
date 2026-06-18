// Vercel serverless function — /api/submit
// Emails the completed intake transcript + any uploaded documents to the 80/20 team,
// CC + reply-to the interviewee. Uses Resend. All secrets live ONLY here, read from the
// Vercel project's Environment Variables — never the browser.

export const config = { maxDuration: 60 };

// Resend caps a message at ~40MB, but Vercel rejects request bodies over ~4.5MB before our
// code even runs, so the client trims first. This is a defensive server-side backstop.
const MAX_TOTAL_BYTES = 30 * 1024 * 1024;

function esc(s) {
  return String(s == null ? "" : s).replace(/[<>&]/g, c => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" }[c]));
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const KEY = process.env.RESEND_API_KEY;
  const TO = process.env.MAIL_TO || "bill@the8020institute.com";
  const FROM = process.env.MAIL_FROM || "80/20 Institute Case Studies <noreply@the8020institute.com>";
  if (!KEY) return res.status(500).json({ error: "Server is missing RESEND_API_KEY. Add it in the Vercel project's Environment Variables." });

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    const {
      transcript = "",
      email = "",
      name = "",
      company = "",
      track = "customer",
      files = [],
      skipped: clientSkipped = []
    } = body;

    if (!transcript.trim()) return res.status(400).json({ error: "No transcript to send." });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: "A valid interviewee email is required." });

    const trackLabel = { customer: "Client story", team: "80/20 team debrief", advisor: "Advisor validation" }[track] || track;
    const who = name || email;
    const today = new Date().toISOString().slice(0, 10);
    const slug = (company || who || "interview").replace(/[^a-z0-9]+/gi, "-").replace(/^-+|-+$/g, "").toLowerCase() || "interview";
    const subjectLine = `Case Study Intake — ${company || who}${company ? ` (${who})` : ""}`;

    // Transcript travels as a .md attachment AND inline preview.
    const attachments = [{
      filename: `case-study-intake-${slug}.md`,
      content: Buffer.from(transcript, "utf8").toString("base64")
    }];

    const skipped = Array.isArray(clientSkipped) ? [...clientSkipped] : [];
    let total = transcript.length;
    for (const f of (Array.isArray(files) ? files : [])) {
      if (!f || !f.data || !f.name) continue;
      const approxBytes = Math.floor(f.data.length * 0.75);
      if (total + approxBytes > MAX_TOTAL_BYTES) { skipped.push(f.name); continue; }
      total += approxBytes;
      attachments.push({ filename: f.name, content: f.data });
    }

    const skippedNote = skipped.length
      ? `<p style="color:#a33;font-size:13px;margin-top:14px;">Some files were too large to attach automatically: <b>${esc(skipped.join(", "))}</b>. Please ask the interviewee to send these directly.</p>`
      : "";

    const html = `
      <div style="font-family:Arial,Helvetica,sans-serif;color:#3A3A3A;line-height:1.6;max-width:720px;">
        <h2 style="color:#001D3D;margin:0 0 2px;">New Case Study Intake</h2>
        <p style="margin:0 0 16px;color:#5f6670;font-size:14px;">${esc(trackLabel)} · captured ${today}</p>
        <table style="border-collapse:collapse;font-size:14px;margin-bottom:6px;">
          <tr><td style="padding:2px 14px 2px 0;color:#5f6670;">Interviewee</td><td><b>${esc(name || "—")}</b></td></tr>
          <tr><td style="padding:2px 14px 2px 0;color:#5f6670;">Email</td><td>${esc(email)}</td></tr>
          <tr><td style="padding:2px 14px 2px 0;color:#5f6670;">Company</td><td>${esc(company || "—")}</td></tr>
          <tr><td style="padding:2px 14px 2px 0;color:#5f6670;">Track</td><td>${esc(trackLabel)}</td></tr>
          <tr><td style="padding:2px 14px 2px 0;color:#5f6670;">Documents</td><td>${attachments.length - 1} attached</td></tr>
        </table>
        <p style="margin:18px 0 6px;">Full transcript attached as Markdown. Preview:</p>
        <pre style="background:#F7F1E1;border:1px solid #E4E1D6;border-radius:8px;padding:16px;white-space:pre-wrap;font-size:12.5px;color:#3A3A3A;">${esc(transcript.slice(0, 6000))}${transcript.length > 6000 ? "\n…(truncated — see attachment for full transcript)" : ""}</pre>
        ${skippedNote}
      </div>`;

    const text =
      `New Case Study Intake (${trackLabel}, ${today})\n` +
      `Interviewee: ${name || "—"} <${email}>\n` +
      `Company: ${company || "—"}\n` +
      `Documents: ${attachments.length - 1} attached\n` +
      (skipped.length ? `Skipped (too large): ${skipped.join(", ")}\n` : "") +
      `\n--- TRANSCRIPT ---\n\n${transcript}`;

    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { "content-type": "application/json", "authorization": `Bearer ${KEY}` },
      body: JSON.stringify({
        from: FROM,
        to: [TO],
        cc: [email],
        reply_to: email,
        subject: subjectLine,
        html,
        text,
        attachments
      })
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) return res.status(r.status || 500).json({ error: (data && (data.message || data.error)) || "Email delivery failed." });
    res.status(200).json({ ok: true, id: data.id || null, skipped });
  } catch (e) {
    res.status(500).json({ error: String((e && e.message) || e) });
  }
}
