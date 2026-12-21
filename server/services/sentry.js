import * as Sentry from '@sentry/node';
import { logger } from './logger.js';

let sentryEnabled = false;

export function initServerSentry() {
  const dsn = (process.env.SENTRY_DSN || '').trim();
  if (!dsn) return false;

  try {
    Sentry.init({
      dsn,
      environment: process.env.NODE_ENV || 'development',
      tracesSampleRate: Number(process.env.SENTRY_TRACES_RATE || 0.1),
      beforeSend(event) {
        if (event.request?.headers) {
          delete event.request.headers.authorization;
          delete event.request.headers.cookie;
        }
        return event;
      },
    });
    sentryEnabled = true;
    logger.info('Sentry server error tracking initialized');
    return true;
  } catch (err) {
    logger.warn({ err: err.message }, 'Failed initializing Sentry');
    return false;
  }
}

export function captureServerException(err, context = {}) {
  if (!sentryEnabled) return;
  Sentry.captureException(err, { extra: context });
}
