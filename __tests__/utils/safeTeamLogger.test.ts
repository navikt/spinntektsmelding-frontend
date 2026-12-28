import { logger } from '@navikt/next-logger';
import { teamLogger } from '@navikt/next-logger/team-log';
import { describe, expect, it, vi } from 'vitest';
import { safeTeamLogger } from '../../utils/safeTeamLogger';

vi.mock('@navikt/next-logger', () => ({ logger: { warn: vi.fn() } }));
vi.mock('@navikt/next-logger/team-log', () => ({ teamLogger: { info: vi.fn(), warn: vi.fn() } }));

describe('safeTeamLogger', () => {
  it('videresender meldinger og formatargumenter uendret', () => {
    const data = { status: 500 };

    safeTeamLogger.info('Hentet %d svar', 2);
    safeTeamLogger.warn(data, 'Feil i %s', 'testen');

    expect(teamLogger.info).toHaveBeenCalledExactlyOnceWith('Hentet %d svar', 2);
    expect(teamLogger.warn).toHaveBeenCalledExactlyOnceWith(data, 'Feil i %s', 'testen');
  });

  it('maskerer identifikatorer i fallbacken uten å ta med formatargumenter', () => {
    vi.mocked(teamLogger.warn).mockImplementationOnce(() => {
      throw new Error('Teamloggen er utilgjengelig');
    });

    safeTeamLogger.warn('Feil for 123456789 i %s', 'Testperson');

    expect(logger.warn).toHaveBeenCalledExactlyOnceWith('Feil for [redacted] i %s');
  });
});
