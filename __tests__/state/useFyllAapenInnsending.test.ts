import { vi, expect } from 'vitest';
import useBoundStore from '../../state/useBoundStore';
import { act, cleanup, renderHook } from '@testing-library/react';
import useFyllAapenInnsending, { skalSendeArbeidsgiverperiode } from '../../state/useFyllAapenInnsending';
import { nanoid } from 'nanoid';
import mottattKvittering from '../../mockdata/kvittering.json';

import inntektData from '../../mockdata/inntektData.json';
import useKvitteringInit from '../../state/useKvitteringInit';
import parseIsoDate from '../../utils/parseIsoDate';
import { z } from 'zod/v4';
import forespoerselType from '../../config/forespoerselType';
import { HovedskjemaSchema } from '../../schema/HovedskjemaSchema';
import { MottattKvitteringSchema } from '../../schema/MottattKvitteringSchema';
import { Opplysningstype } from '../../schema/ForespurtDataSchema';

type InnsendingSkjema = ReturnType<ReturnType<typeof useFyllAapenInnsending>>;
type KvitteringData = z.infer<typeof MottattKvitteringSchema>;
type SkjemaData = z.infer<typeof HovedskjemaSchema>;

vi.mock('nanoid');

const mockSkjema: SkjemaData = {
  bekreft_opplysninger: true,
  inntekt: {
    beloep: 500000,
    endringAarsaker: [{ aarsak: 'Bonus' }],
    harBortfallAvNaturalytelser: false
  },
  avsenderTlf: '12345678',
  // aarsakInnsending: 'Ny',
  agp: {
    perioder: [{ fom: '2023-02-17', tom: '2023-03-04' }],
    redusertLoennIAgp: {
      beloep: 99999,
      begrunnelse: 'StreikEllerLockout'
    }
  },
  refusjon: {
    beloepPerMaaned: 1234,
    harEndringer: 'Nei',
    endringer: [],
    isEditing: false
  }
};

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

describe('useFyllAapenInnsending', () => {
  it.each(['MedArbeidsforhold', 'Fisker'] as const)('uses RHF periods and preserves the type %s', (type) => {
    useBoundStore.setState({
      sykmeldingsperioder: [{ id: 'syk', fom: parseIsoDate('2026-01-01'), tom: parseIsoDate('2026-02-20') }],
      egenmeldingsperioder: [],
      arbeidsgiverperioder: [{ id: 'bootstrap', fom: parseIsoDate('2026-02-01'), tom: parseIsoDate('2026-02-16') }],
      skjaeringstidspunkt: parseIsoDate('2026-01-01'),
      sykmeldt: { fnr: '25087327879', navn: 'Test' },
      avsender: { orgnr: '911206722', tlf: '12345678' },
      vedtaksperiodeId: '8d50ef20-37b5-4829-ad83-56219e70b375'
    });
    const { result } = renderHook(() => useFyllAapenInnsending());
    const perioder = [{ fom: '2026-01-01', tom: '2026-01-16' }];
    const innsending = result.current({ ...mockSkjema, agp: { perioder } }, type, false);
    expect(innsending.success).toBe(true);
    if (!innsending.success) throw innsending.error;
    expect(innsending.data.arbeidsforholdType.type).toBe(type);
    expect(innsending.data.agp?.perioder).toEqual(perioder);
    expect(innsending.data.inntekt?.inntektsdato).toBe('2026-01-01');
  });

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

  it('leser oppdatert person og perioder uten abonnement pa payload-data', () => {
    const { result: kvitteringInit } = renderHook(() => useKvitteringInit());
    let renderingAntall = 0;
    const { result } = renderHook(() => {
      renderingAntall++;
      return useFyllAapenInnsending();
    });
    const fyllInnsending = result.current;
    const opprinneligAntall = renderingAntall;

    act(() => {
      kvitteringInit.current(mottattKvittering as unknown as KvitteringData);
      useBoundStore.getState().setVedtaksperiodeId('8d50ef20-37b5-4829-ad83-56219e70b375');
    });
    expect(renderingAntall).toBe(opprinneligAntall);

    act(() => {
      const innsending = fyllInnsending(mockSkjema, 'MedArbeidsforhold', false);
      expect(innsending.success).toBe(true);
      if (!innsending.success) throw new Error('Expected valid submission');
      expect(innsending.data.sykmeldtFnr).toBe('25087327879');
      expect(innsending.data.avsender.orgnr).toBe('911206722');
      expect(innsending.data.sykmeldingsperioder.length).toBeGreaterThan(0);
    });
    expect(renderingAntall).toBe(opprinneligAntall);
  });

  it('should fill the state stuff', async () => {
    const { result } = renderHook(() => useBoundStore((state) => state));

    const { result: kvittInit } = renderHook(() => useKvitteringInit());

    const kvitteringInit = kvittInit.current;

    act(() => {
      kvitteringInit(mottattKvittering as unknown as KvitteringData);

      result.current.initBruttoinntekt(
        500000,
        {
          '2025-10': 500000,
          '2025-11': 500000,
          '2025-12': 500000
        },
        new Date()
      );

      result.current.setEndringAarsaker([{ aarsak: 'Bonus' }]);

      result.current.setInnsenderTelefon('12345678');
      result.current.setVedtaksperiodeId('8d50ef20-37b5-4829-ad83-56219e70b375');
      result.current.initRefusjonEndringer([
        { beloep: 1234, dato: parseIsoDate('2023-04-13') },
        { beloep: 12345, dato: parseIsoDate('2023-04-20') }
      ] as unknown as Parameters<typeof result.current.initRefusjonEndringer>[0]);

      result.current.initLonnISykefravaeret({
        beloep: 5000,
        status: 'Nei'
      });

      result.current.setBareNyMaanedsinntekt(500000);
    });

    act(() => {
      result.current.initFravaersperiode([
        {
          fom: '2023-02-20',
          tom: '2023-03-03'
        },
        {
          fom: '2023-03-05',
          tom: '2023-03-06'
        }
      ]);
    });

    const { result: fyller } = renderHook(() => useFyllAapenInnsending());

    const fyllInnsending = fyller.current;

    let innsending!: InnsendingSkjema;

    act(() => {
      innsending = fyllInnsending(mockSkjema, undefined as unknown as Parameters<typeof fyllInnsending>[1], false);
    });

    if (!innsending.success) throw new Error('Expected valid submission');
    if (innsending) {
      expect(innsending.data).toEqual({
        agp: {
          perioder: [{ fom: '2023-02-17', tom: '2023-03-04' }],
          redusertLoennIAgp: { beloep: 99999, begrunnelse: 'StreikEllerLockout' }
        },
        inntekt: {
          beloep: 500000,
          inntektsdato: '2023-02-14',
          endringAarsaker: [{ aarsak: 'Bonus' }]
        },
        refusjon: null,
        sykmeldtFnr: '25087327879',
        avsender: { orgnr: '911206722', tlf: '12345678' },
        sykmeldingsperioder: [
          { fom: '2023-02-20', tom: '2023-03-03' },
          { fom: '2023-03-05', tom: '2023-03-06' }
        ],
        arbeidsforholdType: {
          type: 'MedArbeidsforhold',
          vedtaksperiodeId: '8d50ef20-37b5-4829-ad83-56219e70b375'
        },
        naturalytelser: [],
        flereArbeidsforhold: null
      });
    }
  });

  it('should fill the state stuff with refusjonendringer', async () => {
    const { result } = renderHook(() => useBoundStore((state) => state));

    const { result: kvittInit } = renderHook(() => useKvitteringInit());

    const kvitteringInit = kvittInit.current;

    act(() => {
      kvitteringInit(mottattKvittering as unknown as KvitteringData);

      result.current.initBruttoinntekt(
        500000,
        {
          '2025-10': 500000,
          '2025-11': 500000,
          '2025-12': 500000
        },
        new Date()
      );

      result.current.setEndringAarsaker([{ aarsak: 'Bonus' }]);

      result.current.setInnsenderTelefon('12345678');
      result.current.setVedtaksperiodeId('8d50ef20-37b5-4829-ad83-56219e70b375');
      result.current.initRefusjonEndringer([
        { beloep: 1234, startdato: parseIsoDate('2023-04-13')! },
        { beloep: 12345, startdato: parseIsoDate('2023-04-20')! }
      ] as unknown as Parameters<typeof result.current.initRefusjonEndringer>[0]);

      result.current.initLonnISykefravaeret({
        beloep: 5000,
        status: 'Ja'
      });

      result.current.setBareNyMaanedsinntekt(500000);

      result.current.initRefusjonEndringer([
        { beloep: 1234, startdato: parseIsoDate('2023-04-13')! },
        { beloep: 12345, startdato: parseIsoDate('2023-04-20')! }
      ] as unknown as Parameters<typeof result.current.initRefusjonEndringer>[0]);

      result.current.setPaakrevdeOpplysninger(Object.keys(forespoerselType) as Array<Opplysningstype>);
    });

    const { result: fyller } = renderHook(() => useFyllAapenInnsending());

    const fyllInnsending = fyller.current;

    const mockSkjemaUtenAgp = {
      ...mockSkjema,
      kreverRefusjon: 'Ja',
      refusjon: {
        beloepPerMaaned: 5000,
        harEndringer: 'Ja',
        endringer: [
          {
            beloep: 1234,
            startdato: parseIsoDate('2023-04-13')!
          },
          {
            beloep: 12345,
            startdato: parseIsoDate('2023-04-20')!
          }
        ]
      }
    };

    let innsending!: InnsendingSkjema;

    act(() => {
      innsending = fyllInnsending(mockSkjemaUtenAgp as SkjemaData, 'MedArbeidsforhold', false);
    });

    if (!innsending.success) throw new Error('Expected valid submission');
    if (innsending) {
      expect(innsending.data).toEqual({
        agp: {
          perioder: [{ fom: '2023-02-17', tom: '2023-03-04' }],
          redusertLoennIAgp: { beloep: 99999, begrunnelse: 'StreikEllerLockout' }
        },
        inntekt: {
          beloep: 500000,
          inntektsdato: '2023-02-14',
          endringAarsaker: [{ aarsak: 'Bonus' }]
        },
        refusjon: {
          beloepPerMaaned: 5000,
          endringer: [
            {
              beloep: 1234,
              startdato: '2023-04-13'
            },
            {
              beloep: 12345,
              startdato: '2023-04-20'
            }
          ]
        },
        sykmeldtFnr: '25087327879',
        avsender: { orgnr: '911206722', tlf: '12345678' },
        sykmeldingsperioder: [
          { fom: '2023-02-20', tom: '2023-03-03' },
          { fom: '2023-03-05', tom: '2023-03-06' }
        ],
        arbeidsforholdType: {
          type: 'MedArbeidsforhold',
          vedtaksperiodeId: '8d50ef20-37b5-4829-ad83-56219e70b375'
        },
        naturalytelser: [],
        flereArbeidsforhold: null
      });
    }
  });

  it('should fill the state stuff with refusjonendringer - uten agp', async () => {
    const { result } = renderHook(() => useBoundStore((state) => state));

    const { result: kvittInit } = renderHook(() => useKvitteringInit());

    const kvitteringInit = kvittInit.current;

    const mockSkjemaUtenAgp = {
      ...mockSkjema,
      kreverRefusjon: 'Ja',
      refusjon: {
        beloepPerMaaned: 5000,
        harEndringer: 'Ja',
        endringer: [
          {
            beloep: 1234,
            startdato: parseIsoDate('2023-04-13')
          },
          {
            beloep: 12345,
            startdato: parseIsoDate('2023-04-20')
          }
        ]
      }
    };

    act(() => {
      kvitteringInit(mottattKvittering as unknown as KvitteringData);

      result.current.initBruttoinntekt(
        500000,
        {
          '2025-10': 500000,
          '2025-11': 500000,
          '2025-12': 500000
        },
        new Date()
      );

      result.current.setEndringAarsaker([{ aarsak: 'Bonus' }]);

      result.current.setInnsenderTelefon('12345678');
      result.current.setVedtaksperiodeId('8d50ef20-37b5-4829-ad83-56219e70b375');
      result.current.initRefusjonEndringer([
        { beloep: 1234, startdato: parseIsoDate('2023-04-13') },
        { beloep: 12345, startdato: parseIsoDate('2023-04-20') }
      ] as unknown as Parameters<typeof result.current.initRefusjonEndringer>[0]);

      result.current.initLonnISykefravaeret({
        beloep: 5000,
        status: 'Ja'
      });

      result.current.setBareNyMaanedsinntekt(500000);

      result.current.setPaakrevdeOpplysninger(Object.keys(forespoerselType) as Array<Opplysningstype>);

      result.current.setArbeidsgiverperiodeDisabled(true);
    });

    const { result: fyller } = renderHook(() => useFyllAapenInnsending());

    const fyllInnsending = fyller.current;

    let innsending!: InnsendingSkjema;

    act(() => {
      innsending = fyllInnsending(mockSkjemaUtenAgp as SkjemaData, 'MedArbeidsforhold', false);
    });

    if (!innsending.success) throw new Error('Expected valid submission');
    if (innsending) {
      expect(innsending.data).toEqual({
        agp: {
          perioder: [],
          redusertLoennIAgp: { beloep: 99999, begrunnelse: 'StreikEllerLockout' }
        },
        inntekt: {
          beloep: 500000,
          inntektsdato: '2023-02-14',
          endringAarsaker: [{ aarsak: 'Bonus' }]
        },
        refusjon: {
          beloepPerMaaned: 5000,
          endringer: [
            {
              beloep: 1234,
              startdato: '2023-04-13'
            },
            {
              beloep: 12345,
              startdato: '2023-04-20'
            }
          ]
        },
        sykmeldtFnr: '25087327879',
        avsender: { orgnr: '911206722', tlf: '12345678' },
        sykmeldingsperioder: [
          { fom: '2023-02-20', tom: '2023-03-03' },
          { fom: '2023-03-05', tom: '2023-03-06' }
        ],
        arbeidsforholdType: {
          type: 'MedArbeidsforhold',
          vedtaksperiodeId: '8d50ef20-37b5-4829-ad83-56219e70b375'
        },
        naturalytelser: [],
        flereArbeidsforhold: null
      });
    }
  });
});

describe('skalSendeArbeidsgiverperiode', () => {
  it('should return a formatted data', async () => {
    expect(skalSendeArbeidsgiverperiode(undefined, [{ fom: new Date(), tom: new Date(), id: 'id' }])).toBeTruthy();
  });

  it('should return null when kravetOpphoerer = Nei', async () => {
    expect(skalSendeArbeidsgiverperiode('FiskerMedHyre', [{ fom: undefined, tom: new Date(), id: 'id' }])).toBeFalsy();
  });

  it('should return null when kravetOpphoerer = undefined', async () => {
    expect(skalSendeArbeidsgiverperiode('Permittering', [])).toBeFalsy();
  });
});
