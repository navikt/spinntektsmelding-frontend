import { describe, it, expect, vi, beforeEach } from 'vitest';
import hentForespoerselSSR from '../../utils/hentForespoerselSSR';
import fetchDataSSR from '../../utils/fetchDataSSR';
import forespoersel from '../../mockdata/trenger-originalen-16dager.json';

vi.mock('../../utils/fetchDataSSR');

describe('hentForespoerselSSR', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    process.env.IM_API_URI = 'api-host';
    process.env.PREUTFYLT_INNTEKTSMELDING_API = '/api/inntektsmelding';
  });

  it('should throw an error when pathSlug is an array', async () => {
    await expect(
      hentForespoerselSSR(['52ad58fb-a3cc-4c43-a20d-53fe74db31f9', '52ad58fb-a3cc-4c43-a20d-53fe74db31f9'], 'token')
    ).rejects.toThrow('Ugyldig uuid: må være en streng, ikke en array');
    expect(fetchDataSSR).not.toHaveBeenCalled();
  });

  it('should throw an error when pathSlug is undefined', async () => {
    await expect(hentForespoerselSSR(undefined, 'token')).rejects.toThrow('Ugyldig uuid: må være en gyldig UUID');
    expect(fetchDataSSR).not.toHaveBeenCalled();
  });

  it('should throw an error when pathSlug is empty string', async () => {
    await expect(hentForespoerselSSR('', 'token')).rejects.toThrow('Ugyldig uuid: må være en gyldig UUID');
    expect(fetchDataSSR).not.toHaveBeenCalled();
  });

  it('should call fetchDataSSR with correct parameters when pathSlug is a string', async () => {
    vi.mocked(fetchDataSSR).mockResolvedValue(forespoersel);

    const result = await hentForespoerselSSR('52ad58fb-a3cc-4c43-a20d-53fe74db31f9', 'test-token');

    expect(fetchDataSSR).toHaveBeenCalledWith(
      'http://api-host/api/inntektsmelding',
      '52ad58fb-a3cc-4c43-a20d-53fe74db31f9',
      'test-token'
    );
    expect(result).toMatchObject({ sykmeldt: forespoersel.sykmeldt, erBesvart: false });
    expect(result).not.toHaveProperty('opprettetUpresisIkkeBruk');
  });

  it('should call fetchDataSSR without token when token is undefined', async () => {
    vi.mocked(fetchDataSSR).mockResolvedValue(forespoersel);

    const result = await hentForespoerselSSR('52ad58fb-a3cc-4c43-a20d-53fe74db31f9', undefined);

    expect(fetchDataSSR).toHaveBeenCalledWith(
      'http://api-host/api/inntektsmelding',
      '52ad58fb-a3cc-4c43-a20d-53fe74db31f9',
      undefined
    );
    expect(result.bestemmendeFravaersdag).toBe(forespoersel.bestemmendeFravaersdag);
  });

  it('rejects a response without an erBesvart flag', async () => {
    vi.mocked(fetchDataSSR).mockResolvedValue({ ...forespoersel, erBesvart: undefined });

    await expect(hentForespoerselSSR('52ad58fb-a3cc-4c43-a20d-53fe74db31f9')).rejects.toThrow(
      'Ugyldig respons ved henting av forespørsel'
    );
  });
});
