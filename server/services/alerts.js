import { execSync } from 'child_process';
import { logger } from './logger.js';

const lastSentAt = new Map();

export async function sendAlert(key, title, details = {}) {
  const webhookUrl = (process.env.ALERT_WEBHOOK_URL || '').trim();
  const now = Date.now();
  const prev = lastSentAt.get(key) || 0;
  // Rate limit identical alerts to once per 5 minutes
  if (now - prev < 5 * 60 * 1000) return false;
  lastSentAt.set(key, now);

  logger.error({ alertKey: key, ...details }, `ALERT: ${title}`);

  if (!webhookUrl) return false;
  try {
    await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        service: 'gridlok',
        key,
        title,
        details,
        timestamp: new Date().toISOString(),
      }),
    });
    return true;
  } catch (err) {
    logger.warn({ err: err.message }, 'Failed delivering alert webhook');
    return false;
  }
}

export function getDiskUsagePercent() {
  try {
    const out = execSync('df -P / | tail -1', { encoding: 'utf8' });
    const parts = out.trim().split(/\s+/);
    const pct = parseInt(parts[4]?.replace('%', ''), 10);
    return Number.isFinite(pct) ? pct : null;
  } catch {
    return null;
  }
}
