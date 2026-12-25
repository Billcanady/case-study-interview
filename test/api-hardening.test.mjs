import test from 'node:test';
import assert from 'node:assert/strict';
import interviewHandler from '../api/interview.js';
import submitHandler from '../api/submit.js';

function makeRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.body = payload; return this; },
  };
}

test('interview rejects GET, malformed JSON, and oversized conversations', async () => {
  process.env.ANTHROPIC_API_KEY = 'test-key';
  const r1 = makeRes();
  await interviewHandler({ method: 'GET', body: {} }, r1);
  assert.equal(r1.statusCode, 405);

  const r2 = makeRes();
  await interviewHandler({ method: 'POST', body: '{bad-json' }, r2);
  assert.equal(r2.statusCode, 400);

  const r3 = makeRes();
  const tooMany = Array.from({ length: 61 }, () => ({ role: 'user', content: 'hi' }));
  await interviewHandler({ method: 'POST', body: { messages: tooMany } }, r3);
  assert.equal(r3.statusCode, 400);
});

test('submit strips CR/LF from subject, sanitizes attachment filenames, and returns 502 on upstream failure', async () => {
  process.env.RESEND_API_KEY = 'test-resend-key';
  let sentBody = null;
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (_url, init) => {
    sentBody = JSON.parse(init.body);
    return { ok: true, status: 200, async json() { return { id: 'msg_1' }; } };
  };
  try {
    const res = makeRes();
    await submitHandler({
      method: 'POST',
      body: {
        transcript: '# Transcript\nGreat results.',
        email: 'ceo@acme.com',
        name: 'Jane\r\nBcc: evil@attacker.com',
        company: 'Acme\nCorp',
        files: [{ name: '../../etc/passwd', data: Buffer.from('abc').toString('base64') }],
      },
    }, res);
    assert.equal(res.statusCode, 200);
    assert.ok(!sentBody.subject.includes('\r') && !sentBody.subject.includes('\n'));
    assert.equal(sentBody.attachments[1].filename, 'passwd');
  } finally {
    globalThis.fetch = origFetch;
  }

  globalThis.fetch = async () => ({ ok: false, status: 500, async json() { return { message: 'secret leak' }; } });
  try {
    const res = makeRes();
    await submitHandler({
      method: 'POST',
      body: { transcript: 'ok', email: 'ceo@acme.com' },
    }, res);
    assert.equal(res.statusCode, 502);
    assert.ok(!JSON.stringify(res.body).includes('secret leak'));
  } finally {
    globalThis.fetch = origFetch;
  }
});
