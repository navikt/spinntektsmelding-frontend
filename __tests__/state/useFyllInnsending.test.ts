import { vi, expect } from 'vitest';
import useBoundStore from '../../state/useBoundStore';
import { act, cleanup, renderHook } from '@testing-library/react';
import useFyllInnsending, {
  mapNaturalytelserToData,
  concatPerioder,
  konverterPerioderFraMottattTilInterntFormat,
  finnInnsendbareArbeidsgiverperioder,
  konverterRefusjonEndringer
} from '../../state/useFyllInnsending';
import { nanoid } from 'nanoid';
import mottattKvittering from '../../mockdata/kvittering.json';

import inntektData from '../../mockdata/inntektData.json';
import delvisRefusjon from '../../mockdata/kvittering-delvis-refusjon.json';
import useKvitteringInit from '../../state/useKvitteringInit';
import FullInnsendingSchema from '../../schema/FullInnsendingSchema';
import { z } from 'zod/v4';

import { MottattKvitteringSchema } from '../../schema/MottattKvitteringSchema';
import { HovedskjemaSchema } from '../../schema/HovedskjemaSchema';
import parseIsoDate from '../../utils/parseIsoDate';

type Hovedskjema = z.infer<typeof HovedskjemaSchema>;
type Skjema = Hovedskjema;
type InnsendingSkjema = z.infer<typeof FullInnsendingSchema>;
type KvitteringData = z.infer<typeof MottattKvitteringSchema>;

vi.mock('nanoid');

const initialState = useBoundStore.getState();

function fetchMock() {
  return new Promise<Response>((resolve) =>
    setTimeout(() => {
      resolve({
        json: () =>
          Promise.resolve({
            data: inntektData
          })
      } as Response);
    }, 20)
  );
}

const skjemaData = {
  bekreft_opplysninger: true,
  kreverRefusjon: 'Ja',
  inntekt: {
    beloep: 12345,
    endringAarsaker: null,

    inntektsdato: '2021-01-01',
    naturalytelser: []
  },
  refusjon: {
    beloepPerMaaned: 80666.66666666667,
    isEditing: false,
    endringer: [
      { beloep: 1234, startdato: parseIsoDate('2023-04-13')! },
      { beloep: 12345, startdato: parseIsoDate('2023-04-20')! },
      {
        beloep: 0,
        startdato: parseIsoDate('2023-04-19')!
      }
    ],
    harEndringer: 'Ja'
  },
  opplysningstyper: ['refusjon', 'inntekt', 'arbeidsgiverperiode']
} as unknown as Skjema;

describe('useFyllInnsending', () => {
  beforeEach(() => {
    useBoundStore.setState(initialState, true);
    vi.spyOn(global, 'fetch').mockImplementation(fetchMock);
    vi.mocked(nanoid).mockReturnValue('uuid');
  });

  afterEach(() => {
    // You can chose to set the store's state to a default value here.
    vi.resetAllMocks();
    cleanup();
  });

  it('uses RHF periods instead of bootstrap periods for the payload and income date', () => {
    useBoundStore.setState({
      sykmeldingsperioder: [{ id: 'syk', fom: parseIsoDate('2026-01-01'), tom: parseIsoDate('2026-02-20') }],
      egenmeldingsperioder: [],
      arbeidsgiverperioder: [{ id: 'bootstrap', fom: parseIsoDate('2026-02-01'), tom: parseIsoDate('2026-02-16') }],
      skjaeringstidspunkt: undefined,
      foreslaattBestemmendeFravaersdag: undefined
    });
    const { result } = renderHook(() => useFyllInnsending());
    const perioder = [{ fom: '2026-01-01', tom: '2026-01-16' }];
    act(() => {
      const innsending = result.current(
        '8d50ef20-37b5-4829-ad83-56219e70b375',
        {
          ...skjemaData,
          fullLonn: 'Ja',
          agp: { perioder }
        },
        false
      );
      expect(innsending.agp?.perioder).toEqual(perioder);
      expect(innsending.inntekt?.inntektsdato).toBe('2026-01-01');
    });
  });

  it('leser siste state ved innsending uten abonnement pa payload-data', () => {
    let renderingAntall = 0;
    const { result } = renderHook(() => {
      renderingAntall++;
      return useFyllInnsending();
    });
    const fyllInnsending = result.current;
    const opprinneligAntall = renderingAntall;

    act(() => {
      useBoundStore.setState({
        foreslaattBestemmendeFravaersdag: parseIsoDate('2026-02-01'),
        skjaeringstidspunkt: parseIsoDate('2026-02-01'),
        sykmeldingsperioder: [],
        egenmeldingsperioder: [],
        arbeidsgiverperioder: []
      });
    });
    expect(renderingAntall).toBe(opprinneligAntall);

    act(() => {
      const innsending = fyllInnsending(
        '8d50ef20-37b5-4829-ad83-56219e70b375',
        { ...skjemaData, opplysningstyper: ['inntekt'] },
        false
      );
      expect(innsending.inntekt?.inntektsdato).toBe('2026-02-01');
      expect(useBoundStore.getState().kvitteringData).toEqual(innsending);
    });
    expect(renderingAntall).toBe(opprinneligAntall);
  });

  it('rejects missing income dates before updating receipt data', () => {
    const setKvitteringData = vi.fn();
    useBoundStore.setState({
      sykmeldingsperioder: [],
      egenmeldingsperioder: [],
      arbeidsgiverperioder: [],
      skjaeringstidspunkt: undefined,
      foreslaattBestemmendeFravaersdag: undefined,
      mottattBestemmendeFravaersdag: undefined,
      setKvitteringData
    });
    const { result } = renderHook(() => useFyllInnsending());

    act(() => {
      expect(() =>
        result.current('8d50ef20-37b5-4829-ad83-56219e70b375', { ...skjemaData, opplysningstyper: ['inntekt'] }, false)
      ).toThrow(z.ZodError);
    });
    expect(setKvitteringData).not.toHaveBeenCalled();
  });

  it('does not require an income date when income was not requested', () => {
    useBoundStore.setState({
      sykmeldingsperioder: [],
      egenmeldingsperioder: [],
      arbeidsgiverperioder: [],
      skjaeringstidspunkt: undefined,
      foreslaattBestemmendeFravaersdag: undefined,
      mottattBestemmendeFravaersdag: undefined
    });
    const { result } = renderHook(() => useFyllInnsending());

    act(() => {
      const innsending = result.current(
        '8d50ef20-37b5-4829-ad83-56219e70b375',
        { ...skjemaData, opplysningstyper: ['refusjon'] },
        false
      );

      expect(innsending.inntekt).toBeNull();
      expect(innsending.flereArbeidsforhold).toBeNull();
    });
  });

  it.each([
    { mottattBestemmendeFravaersdag: '2025-02-01', forventet: '2025-02-01' },
    { mottattBestemmendeFravaersdag: undefined, forventet: '2025-01-01' }
  ])('uses the received date or calculated fallback: $forventet', ({ mottattBestemmendeFravaersdag, forventet }) => {
    useBoundStore.setState({
      arbeidsgiverperiodeDisabled: true,
      mottattBestemmendeFravaersdag,
      skjaeringstidspunkt: parseIsoDate('2025-01-01')
    });
    const { result } = renderHook(() => useFyllInnsending());

    act(() => {
      const innsending = result.current('8d50ef20-37b5-4829-ad83-56219e70b375', skjemaData, false);

      expect(innsending.inntekt?.inntektsdato).toBe(forventet);
    });
  });

  it.each([
    { arbeidsforhold: undefined },
    {
      arbeidsforhold: [
        { inntekt: 25000, stillingsprosent: 50, yrkesbeskrivelse: 'Utvikler', inkludertISykefravaer: true }
      ]
    }
  ])('always provides an arbeidsforhold array: $arbeidsforhold', ({ arbeidsforhold }) => {
    useBoundStore.setState({ foreslaattBestemmendeFravaersdag: parseIsoDate('2025-01-01') });
    const { result } = renderHook(() => useFyllInnsending());

    act(() => {
      const innsending = result.current(
        '8d50ef20-37b5-4829-ad83-56219e70b375',
        {
          ...skjemaData,
          opplysningstyper: ['inntekt'],
          flereArbeidsforhold: { harLikLoenn: 'Nei', erSykmeldtFraAlle: 'Nei', arbeidsforhold }
        },
        false
      );

      expect(innsending.flereArbeidsforhold).toEqual({
        harLikLoenn: false,
        erSykmeldtFraAlle: false,
        arbeidsforhold: arbeidsforhold ?? []
      });
    });
  });

  it('should fill the state stuff', async () => {
    renderHook(() => useBoundStore((state) => state));

    const { result: kvittInit } = renderHook(() => useKvitteringInit());

    const kvitteringInit = kvittInit.current;

    act(() => {
      kvitteringInit(mottattKvittering as unknown as KvitteringData);
    });

    const { result: fyller } = renderHook(() => useFyllInnsending());

    const fyllInnsending = fyller.current;

    let innsending!: InnsendingSkjema;

    act(() => {
      innsending = fyllInnsending('8d50ef20-37b5-4829-ad83-56219e70b375', skjemaData, false);
    });

    if (innsending) {
      expect(innsending.refusjon?.beloepPerMaaned).toBe(80666.66666666667);
      expect(innsending.inntekt?.beloep).toBe(12345);
    }
  });

  it('should fill the state without arbeidsgiverperiode', async () => {
    const skjemaDataUtenArbeidsgiverperiode: Skjema = {
      ...skjemaData,
      opplysningstyper: ['refusjon', 'inntekt']
    };

    const { result: kvittInit } = renderHook(() => useKvitteringInit());

    const kvitteringInit = kvittInit.current;

    act(() => {
      kvitteringInit(mottattKvittering as unknown as KvitteringData);
    });

    const { result: fyller } = renderHook(() => useFyllInnsending());

    const fyllInnsending = fyller.current;

    let innsending!: InnsendingSkjema;

    act(() => {
      innsending = fyllInnsending('8d50ef20-37b5-4829-ad83-56219e70b375', skjemaDataUtenArbeidsgiverperiode, false);
    });

    if (innsending) {
      expect(innsending.agp).toBeNull();
      expect(innsending.inntekt?.beloep).toBe(12345);
      expect(innsending.refusjon?.beloepPerMaaned).toBe(80666.66666666667);
    }
  });

  it('should fill the state stuff - delvis', async () => {
    renderHook(() => useBoundStore((state) => state));

    const { result: kvittInit } = renderHook(() => useKvitteringInit());

    const kvitteringInit = kvittInit.current;

    act(() => {
      kvitteringInit(delvisRefusjon as unknown as KvitteringData);
    });

    const { result: fyller } = renderHook(() => useFyllInnsending());

    const fyllInnsending = fyller.current;

    let innsending: InnsendingSkjema = {} as InnsendingSkjema;

    act(() => {
      innsending = fyllInnsending('8d50ef20-37b5-4829-ad83-56219e70b375', skjemaData, false);
    });

    if (innsending) {
      expect(innsending.refusjon?.beloepPerMaaned).toBe(80666.66666666667);
      expect(innsending.refusjon).toHaveProperty('sluttdato', null);
      expect(innsending.refusjon?.endringer).toEqual([
        { beloep: 1234, startdato: '2023-04-13' },
        { beloep: 12345, startdato: '2023-04-20' },
        {
          beloep: 0,
          startdato: '2023-04-19'
        }
      ]);
      expect(innsending.inntekt?.beloep).toBe(12345);
    } else {
      expect(innsending).toBeTruthy();
    }
  });
});

describe('mapNaturalytelserToData', () => {
  it('should return empty array when naturalytelser is undefined', () => {
    expect(mapNaturalytelserToData(undefined)).toEqual([]);
  });

  it('should map naturalytelser correctly', () => {
    const naturalytelser = [{ naturalytelse: 'AKSJERGRATIS', sluttdato: new Date('2023-06-01'), verdiBeloep: 500 }];
    const result = mapNaturalytelserToData(naturalytelser as any);
    expect(result).toEqual([{ naturalytelse: 'AKSJERGRATIS', sluttdato: '2023-06-01', verdiBeloep: 500 }]);
  });
});

describe('concatPerioder', () => {
  it('should return egenmeldingsperioder when sykmeldingsperioder is undefined', () => {
    const egenmeldinger = [{ fom: new Date('2023-01-01'), tom: new Date('2023-01-05'), id: '1' }];
    expect(concatPerioder(undefined, egenmeldinger)).toEqual(egenmeldinger);
  });

  it('should concatenate both period arrays', () => {
    const sykmelding = [{ fom: new Date('2023-01-01'), tom: new Date('2023-01-05'), id: '1' }];
    const egenmelding = [{ fom: new Date('2023-01-10'), tom: new Date('2023-01-15'), id: '2' }];
    const result = concatPerioder(sykmelding, egenmelding);
    expect(result).toHaveLength(2);
  });

  it('should handle undefined egenmeldingsperioder', () => {
    const sykmelding = [{ fom: new Date('2023-01-01'), tom: new Date('2023-01-05'), id: '1' }];
    const result = concatPerioder(sykmelding, undefined);
    expect(result).toHaveLength(1);
  });
});

describe('konverterPerioderFraMottattTilInterntFormat', () => {
  it('should return undefined when input is undefined', () => {
    expect(konverterPerioderFraMottattTilInterntFormat(undefined)).toBeUndefined();
  });

  it('should convert periods to internal format', () => {
    const perioder = [
      { fom: '2023-01-01', tom: '2023-01-05' },
      { fom: '2023-01-10', tom: '2023-01-15' }
    ];
    const result = konverterPerioderFraMottattTilInterntFormat(perioder);
    expect(result).toHaveLength(2);
    expect(result![0].fom).toBeInstanceOf(Date);
    expect(result![0].tom).toBeInstanceOf(Date);
    expect(result![0].id).toBe('id');
  });
});

describe('finnInnsendbareArbeidsgiverperioder', () => {
  it('should return empty array when harForespurtArbeidsgiverperiode is false', () => {
    const perioder = [{ fom: new Date('2023-01-01'), tom: new Date('2023-01-05'), id: '1' }];
    expect(finnInnsendbareArbeidsgiverperioder(perioder, false)).toEqual([]);
  });

  it('should return empty array when arbeidsgiverperioder is undefined', () => {
    expect(finnInnsendbareArbeidsgiverperioder(undefined, true)).toEqual([]);
  });

  it('should return empty array when arbeidsgiverperioder is empty', () => {
    expect(finnInnsendbareArbeidsgiverperioder([], true)).toEqual([]);
  });

  it('should map and filter valid periods', () => {
    const perioder = [
      { fom: new Date('2023-01-01'), tom: new Date('2023-01-05'), id: '1' },
      { fom: new Date('2023-01-10'), tom: new Date('2023-01-15'), id: '2' }
    ];
    const result = finnInnsendbareArbeidsgiverperioder(perioder, true);
    expect(result).toHaveLength(2);
    expect(result[0]).toEqual({ fom: '2023-01-01', tom: '2023-01-05' });
  });

  it('should filter out periods with invalid dates', () => {
    const perioder = [
      { fom: new Date('2023-01-01'), tom: new Date('2023-01-05'), id: '1' },
      { fom: undefined, tom: undefined, id: '2' }
    ];
    const result = finnInnsendbareArbeidsgiverperioder(perioder, true);
    expect(result).toHaveLength(1);
  });
});

describe('konverterRefusjonEndringer', () => {
  it('should return empty array when harRefusjonEndringer is not Ja', () => {
    const endringer = [{ beloep: 1000, dato: new Date('2023-06-01') }];
    expect(
      konverterRefusjonEndringer('Nei', endringer as unknown as Parameters<typeof konverterRefusjonEndringer>[1])
    ).toEqual([]);
  });

  it('should return empty array when refusjonEndringer is undefined', () => {
    expect(konverterRefusjonEndringer('Ja', undefined)).toEqual([]);
  });

  it('should convert refusjon endringer correctly', () => {
    const endringer = [
      { beloep: 1000, startdato: new Date('2023-06-01') },
      { beloep: 2000, startdato: new Date('2023-07-01') }
    ];
    const result = konverterRefusjonEndringer(
      'Ja',
      endringer as unknown as Parameters<typeof konverterRefusjonEndringer>[1]
    );
    expect(result).toEqual([
      { beloep: 1000, startdato: '2023-06-01' },
      { beloep: 2000, startdato: '2023-07-01' }
    ]);
  });

  it('should return empty array when result array is empty', () => {
    expect(konverterRefusjonEndringer('Ja', [])).toEqual([]);
  });
});
