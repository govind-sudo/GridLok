import pino from 'pino';

export const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  base: { service: 'gridlok-server' },
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'password',
      '*.password',
      'email',
      '*.email',
      'token',
      '*.token',
      'refreshToken',
      '*.refreshToken',
      'code',
      '*.code',
      'submittedCode',
      '*.submittedCode',
      'referenceSolution',
      '*.referenceSolution',
      'bruteForceSolution',
      '*.bruteForceSolution',
      'totpSecret',
      '*.totpSecret',
    ],
    censor: '[REDACTED]',
  },
});
