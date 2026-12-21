import { Queue, Worker } from 'bullmq';
import nodemailer from 'nodemailer';
import { logger } from './logger.js';
import { getRedisClient, isRedisReady } from './redis.js';

let smtpTransport = null;
let emailQueue = null;
let emailWorker = null;
const memoryOutbox = [];

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderEmailTemplate({ title, preheader, username, bodyHtml, ctaLabel, ctaUrl }) {
  const safeTitle = escapeHtml(title);
  const safeUser = escapeHtml(username || 'Operative');
  const safeUrl = escapeHtml(ctaUrl || '');
  const buttonHtml = ctaUrl
    ? `<div style="margin:26px 0;">
         <a href="${safeUrl}" style="display:inline-block;background:#00ff88;color:#0b0d14;font-weight:800;font-family:monospace;font-size:14px;padding:12px 24px;text-decoration:none;border-radius:4px;text-transform:uppercase;letter-spacing:1px;">
           ${escapeHtml(ctaLabel || 'Continue')}
         </a>
       </div>`
    : '';

  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>${safeTitle}</title>
  </head>
  <body style="margin:0;padding:24px;background:#090b10;color:#e4e4e7;font-family:system-ui,-apple-system,sans-serif;">
    <div style="display:none;max-height:0;overflow:hidden;">${escapeHtml(preheader || safeTitle)}</div>
    <div style="max-width:560px;margin:0 auto;background:#111420;border:1px solid #00ff8855;border-radius:8px;padding:32px;">
      <div style="font-family:monospace;font-size:12px;font-weight:800;letter-spacing:3px;color:#00ff88;text-transform:uppercase;">
        GRIDLOK // ARENA CIRCUIT
      </div>
      <h1 style="margin:14px 0 12px;font-size:22px;color:#ffffff;">${safeTitle}</h1>
      <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#d4d4d8;">
        Hello <strong>${safeUser}</strong>,
      </p>
      <div style="font-size:14px;line-height:1.65;color:#d4d4d8;">
        ${bodyHtml}
      </div>
      ${buttonHtml}
      ${
        ctaUrl
          ? `<p style="margin:16px 0 0;font-size:12px;color:#71717a;word-break:break-all;">Or open: ${safeUrl}</p>`
          : ''
      }
      <hr style="margin:26px 0 16px;border:none;border-top:1px solid #27272a;" />
      <p style="margin:0;font-family:monospace;font-size:11px;color:#71717a;">
        Automated GridLok security & circuit notice. Never share reset or verification links.
      </p>
    </div>
  </body>
</html>`;
}

function getSmtpTransporter() {
  if (smtpTransport) return smtpTransport;
  smtpTransport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
      : undefined,
  });
  return smtpTransport;
}

export async function deliverEmailDirect({ to, subject, html, text }) {
  const provider = String(process.env.EMAIL_PROVIDER || 'console').toLowerCase();
  const from = process.env.EMAIL_FROM || 'GridLok <noreply@gridlok.gg>';

  if (provider === 'resend') {
    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) throw new Error('RESEND_API_KEY is missing');
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from, to: [to], subject, html, text }),
    });
    if (!res.ok) {
      const errBody = await res.text();
      throw new Error(`Resend API error (${res.status}): ${errBody}`);
    }
    return { provider: 'resend', delivered: true };
  }

  if (provider === 'smtp') {
    if (!process.env.SMTP_HOST) throw new Error('SMTP_HOST is missing');
    const tx = getSmtpTransporter();
    await tx.sendMail({ from, to, subject, html, text });
    return { provider: 'smtp', delivered: true };
  }

  // Console / in-memory fallback when no external mailer is configured
  memoryOutbox.push({ to, subject, html, text, sentAt: new Date().toISOString() });
  if (memoryOutbox.length > 50) memoryOutbox.shift();
  logger.info({ subject, provider: 'console' }, 'Email queued (console/outbox fallback)');
  return { provider: 'console', delivered: true };
}

export function initEmailQueue() {
  const redis = getRedisClient();
  if (!redis || !isRedisReady() || emailQueue) return;

  const conn = redis.duplicate({ maxRetriesPerRequest: null });
  emailQueue = new Queue('gridlok-email', {
    connection: conn,
    defaultJobOptions: {
      attempts: 3,
      backoff: { type: 'exponential', delay: 2000 },
      removeOnComplete: 100,
      removeOnFail: 200,
    },
  });

  emailWorker = new Worker(
    'gridlok-email',
    async (job) => deliverEmailDirect(job.data),
    { connection: redis.duplicate({ maxRetriesPerRequest: null }), concurrency: 3 }
  );

  emailWorker.on('failed', (job, err) => {
    logger.error({ jobId: job?.id, err: err.message }, 'Email delivery job failed');
  });
}

export async function closeEmailQueue() {
  await Promise.allSettled([
    emailWorker ? emailWorker.close() : null,
    emailQueue ? emailQueue.close() : null,
  ]);
  emailWorker = null;
  emailQueue = null;
}

export async function sendTemplatedEmail({ to, subject, title, preheader, username, bodyHtml, ctaLabel, ctaUrl }) {
  const html = renderEmailTemplate({ title, preheader, username, bodyHtml, ctaLabel, ctaUrl });
  const text = `${title}\n\n${ctaLabel ? `${ctaLabel}: ` : ''}${ctaUrl || ''}`.trim();

  if (emailQueue && isRedisReady()) {
    await emailQueue.add('send-email', { to, subject, html, text });
    return { queued: true, driver: 'bullmq' };
  }

  // In-process retry queue fallback (up to 3 attempts)
  const maxAttempts = 3;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const res = await deliverEmailDirect({ to, subject, html, text });
      return { queued: false, driver: res.provider };
    } catch (err) {
      if (attempt >= maxAttempts) {
        logger.error({ attempt, err: err.message }, 'Email delivery exhausted retries');
        throw err;
      }
      await new Promise((r) => setTimeout(r, attempt * 500));
    }
  }
  return { queued: false };
}

export function getMemoryEmailOutbox() {
  return [...memoryOutbox];
}

export function clearMemoryEmailOutbox() {
  memoryOutbox.length = 0;
}
