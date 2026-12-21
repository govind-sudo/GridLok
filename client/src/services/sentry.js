export async function initClientSentry() {
  const dsn = (import.meta.env.VITE_SENTRY_DSN || '').trim();
  if (!dsn) return;
  try {
    const Sentry = await import('@sentry/react');
    Sentry.init({
      dsn,
      environment: import.meta.env.MODE || 'production',
      tracesSampleRate: Number(import.meta.env.VITE_SENTRY_TRACES_RATE || 0.1),
    });
  } catch {
    // Sentry initialization non-blocking
  }
}
