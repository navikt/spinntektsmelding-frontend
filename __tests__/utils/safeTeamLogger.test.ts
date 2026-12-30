import { logger } from '@navikt/next-logger';
import { teamLogger } from '@navikt/next-logger/team-log';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { safeTeamLogger } from '../../utils/safeTeamLogger';

vi.mock('@navikt/next-logger', () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock('@navikt/next-logger/team-log', () => ({ teamLogger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

describe('safeTeamLogger', () => {
  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllGlobals();
  });

  it('videresender meldinger og formatargumenter uendret', () => {
    const data = { status: 500 };

    safeTeamLogger.info('Hentet %d svar', 2);
    safeTeamLogger.warn(data, 'Feil i %s', 'testen');
    safeTeamLogger.error({ selvbestemtId: 'ugyldig-id' }, 'Kvitteringsfeil');

    expect(teamLogger.info).toHaveBeenCalledExactlyOnceWith('Hentet %d svar', 2);
    expect(teamLogger.warn).toHaveBeenCalledExactlyOnceWith(data, 'Feil i %s', 'testen');
    expect(teamLogger.error).toHaveBeenCalledExactlyOnceWith({ selvbestemtId: 'ugyldig-id' }, 'Kvitteringsfeil');
  });

  it.each(['info', 'warn', 'error'] as const)('utelater alle loggargumenter fra %s-fallbacken', (level) => {
    vi.mocked(teamLogger[level]).mockImplementationOnce(() => {
      throw new Error('Teamloggen er utilgjengelig');
    });

    safeTeamLogger[level]({ feil: 'Råverdi' }, 'Feil for Testperson i %s', 'Testargument');

    expect(logger[level]).toHaveBeenCalledExactlyOnceWith('Kunne ikke skrive til teamloggen');
  });

  it.each(['nettverksfeil', 'HTTP-feil'])('logger ikke råverdien lokalt ved %s', async (utfall) => {
    const fetchMock = vi.fn();
    if (utfall === 'nettverksfeil') fetchMock.mockRejectedValue(new Error('Teamloggen er utilgjengelig'));
    else fetchMock.mockResolvedValue(new Response(null, { status: 500 }));
    vi.stubGlobal('fetch', fetchMock);
    const data = { selvbestemtId: 'ugyldig-råverdi' };

    await safeTeamLogger.errorKunTeamlogg(data, 'Kvitteringsfeil');

    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
      '/im-dialog/api/team-logger',
      expect.objectContaining({ method: 'POST', body: expect.stringContaining(JSON.stringify(data)) })
    );
    expect(teamLogger.error).not.toHaveBeenCalled();
    expect(logger.error).toHaveBeenCalledExactlyOnceWith('Kunne ikke skrive til teamloggen');
  });
});
