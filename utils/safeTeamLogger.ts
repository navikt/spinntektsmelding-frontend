import { logger } from '@navikt/next-logger';
import { teamLogger } from '@navikt/next-logger/team-log';
import environment from '../config/environment';

const fallbackMelding = 'Kunne ikke skrive til teamloggen';

function medFallback(level: 'info' | 'warn' | 'error'): typeof teamLogger.info {
  return (...args: Parameters<typeof teamLogger.info>) => {
    try {
      teamLogger[level](...args);
    } catch {
      logger[level](fallbackMelding);
    }
  };
}

async function errorKunTeamlogg(data: Record<string, unknown>, melding: string): Promise<void> {
  try {
    const respons = await fetch(`${environment.baseUrl}/api/team-logger`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ level: { label: 'error' }, ts: Date.now(), messages: [data, melding] }),
      keepalive: true
    });
    if (respons.ok) return;
  } catch {
    logger.error(fallbackMelding);
    return;
  }
  logger.error(fallbackMelding);
}

export const safeTeamLogger = {
  info: medFallback('info'),
  warn: medFallback('warn'),
  error: medFallback('error'),
  errorKunTeamlogg
};
