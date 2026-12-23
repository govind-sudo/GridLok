import crypto from 'crypto';

const CSRF_EXEMPT_PATHS = new Set([
  '/api/auth/login',
  '/api/auth/signup',
  '/api/auth/forgot-password',
  '/api/auth/reset-password',
  '/api/auth/verify-email',
  '/api/auth/logout',
  '/api/auth/csrf',
  '/api/reports',
]);

/**
 * Recursively strips MongoDB query operator keys (`$...` or keys containing `.`)
 * from req.body, req.query, and req.params to mitigate NoSQL injection.
 */
export function stripMongoOperators(value) {
  if (Array.isArray(value)) {
    return value.map(stripMongoOperators);
  }
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    const clean = {};
    for (const [k, v] of Object.entries(value)) {
      if (k.startsWith('$') || k.includes('.')) continue;
      clean[k] = stripMongoOperators(v);
    }
    return clean;
  }
  return value;
}

export function sanitizeNoSqlMiddleware(req, _res, next) {
  if (req.body && typeof req.body === 'object') {
    req.body = stripMongoOperators(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    const cleanedQuery = stripMongoOperators(req.query);
    for (const k of Object.keys(req.query)) {
      if (!(k in cleanedQuery)) delete req.query[k];
      else req.query[k] = cleanedQuery[k];
    }
  }
  if (req.params && typeof req.params === 'object') {
    const cleanedParams = stripMongoOperators(req.params);
    for (const k of Object.keys(req.params)) {
      req.params[k] = cleanedParams[k];
    }
  }
  next();
}

export function getCookiePolicyOptions() {
  const isProd = process.env.NODE_ENV === 'production';
  const crossSubdomain = process.env.CROSS_SUBDOMAIN_AUTH === 'true';
  const cookieDomain = crossSubdomain && process.env.COOKIE_DOMAIN ? process.env.COOKIE_DOMAIN.trim() : undefined;
  const secure =
    process.env.COOKIE_SECURE === 'false'
      ? false
      : process.env.COOKIE_SECURE === 'true'
        ? true
        : isProd || crossSubdomain;

  return {
    sameSite: crossSubdomain ? 'none' : 'lax',
    secure,
    ...(cookieDomain ? { domain: cookieDomain } : {}),
    path: '/',
  };
}

export function issueCsrfCookie(res) {
  const token = crypto.randomBytes(24).toString('hex');
  const policy = getCookiePolicyOptions();
  res.cookie('gridlok_csrf', token, {
    ...policy,
    httpOnly: false,
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
  return token;
}

export function ensureCsrfCookieMiddleware(req, res, next) {
  if (!req.cookies?.gridlok_csrf) {
    issueCsrfCookie(res);
  }
  next();
}

/**
 * Double-submit CSRF guard for cookie-authenticated mutating requests.
 * Requests without cookies (e.g. pure Bearer token clients / initial login) or
 * safe HTTP methods are passed through.
 */
export function csrfProtection(req, res, next) {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return next();
  }

  const fullPath = `${req.baseUrl || ''}${req.path || ''}`.split('?')[0];
  if (CSRF_EXEMPT_PATHS.has(fullPath) || fullPath.startsWith('/api/auth/google')) {
    return next();
  }

  // Only enforce CSRF when request relies on auth cookies
  const usesAuthCookie = Boolean(req.cookies?.gridlok_access || req.cookies?.gridlok_refresh);
  if (!usesAuthCookie) {
    return next();
  }

  const cookieToken = req.cookies?.gridlok_csrf;
  const headerToken = req.headers['x-csrf-token'];

  if (!cookieToken || !headerToken || typeof headerToken !== 'string') {
    return res.status(403).json({ message: 'CSRF token missing' });
  }

  const a = Buffer.from(cookieToken, 'utf8');
  const b = Buffer.from(headerToken, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(403).json({ message: 'Invalid CSRF token' });
  }

  return next();
}

export function buildStrictCspOptions() {
  return {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'", 'https://cdn.jsdelivr.net', 'blob:'],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com', 'https://cdn.jsdelivr.net'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
        imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
        connectSrc: ["'self'", 'ws:', 'wss:', 'https:'],
        workerSrc: ["'self'", 'blob:'],
        frameAncestors: ["'none'"],
        objectSrc: ["'none'"],
      },
    },
    crossOriginEmbedderPolicy: false,
  };
}
