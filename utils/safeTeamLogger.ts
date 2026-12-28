import { logger } from '@navikt/next-logger';
import { teamLogger } from '@navikt/next-logger/team-log';

function medFallback(level: 'info' | 'warn'): typeof teamLogger.info {
  return (...args: Parameters<typeof teamLogger.info>) => {
    try {
      teamLogger[level](...args);
    } catch {
      const [input, message] = args;
      logFallback(typeof input === 'string' ? input : `${message ?? ''} ${JSON.stringify(input)}`.trimStart());
    }
  };
}

function logFallback(message: string): void {
  const sanitizedMessage = message.replace(/\b(?:\d{11}|\d{9}|\d{8})\b/g, '[redacted]');
  logger.warn(sanitizedMessage);
}

export const safeTeamLogger: Pick<typeof teamLogger, 'info' | 'warn'> = {
  info: medFallback('info'),
  warn: medFallback('warn')
};
