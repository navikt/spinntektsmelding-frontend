import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useKvitteringData } from '../../utils/useKvitteringData';
import formatDate from '../../utils/formatDate';
import formatTime from '../../utils/formatTime';
import parseIsoDate from '../../utils/parseIsoDate';
import { MottattKvittering } from '../../state/useKvitteringInit';

const storeData = {
  bruttoinntekt: { manueltKorrigert: false },
  sykmeldingsperioder: [],
  arbeidsgiverperioder: [],
  mottatt: undefined,
  gammeltSkjaeringstidspunkt: undefined,
  kvitteringData: undefined,
  visGeneriskKvittering: false
};

describe('useKvitteringData arbeidsgiverperioder', () => {
  const opprinneligePerioder = [{ fom: '2024-06-01', tom: '2024-06-16' }];

  it.each([
    { navn: 'submitted periods', perioder: [{ fom: '2024-06-03', tom: '2024-06-18' }] },
    { navn: 'explicitly empty periods', perioder: [] },
    { navn: 'original periods when no receipt is stored', perioder: undefined }
  ])('uses $navn', ({ perioder }) => {
    const { result } = renderHook(() =>
      useKvitteringData({
        dataFraBackend: false,
        kvittering: null,
        storeData: {
          ...storeData,
          arbeidsgiverperioder: opprinneligePerioder.map((periode, index) => ({
            id: `periode-${index}`,
            fom: parseIsoDate(periode.fom),
            tom: parseIsoDate(periode.tom)
          })),
          kvitteringData:
            perioder === undefined
              ? undefined
              : {
                  forespoerselId: '550e8400-e29b-41d4-a716-446655440000',
                  avsenderTlf: '12345678',
                  agp: { perioder, redusertLoennIAgp: null },
                  inntekt: null,
                  refusjon: null,
                  naturalytelser: [],
                  flereArbeidsforhold: null
                }
        }
      })
    );

    expect(result.current.arbeidsgiverperioder).toEqual(
      (perioder ?? opprinneligePerioder).map((periode, index) => ({
        id: `periode-${index}`,
        fom: parseIsoDate(periode.fom),
        tom: parseIsoDate(periode.tom)
      }))
    );
  });
});

describe('useKvitteringData refusjon', () => {
  const skjema = {
    forespoerselId: '550e8400-e29b-41d4-a716-446655440000',
    avsenderTlf: '12345678',
    flereArbeidsforhold: null,
    agp: null,
    refusjon: {
      beloepPerMaaned: 0,
      endringer: [
        { startdato: '2024-05-31', beloep: 100 },
        { startdato: '2024-06-01', beloep: 200 },
        { startdato: '2024-06-02', beloep: 0 }
      ]
    },
    naturalytelser: [],
    inntekt: {
      beloep: 50000,
      inntektsdato: '2024-06-01',
      naturalytelser: [],
      endringAarsak: { aarsak: 'Bonus' },
      endringAarsaker: []
    }
  } satisfies NonNullable<MottattKvittering['kvitteringNavNo']>['skjema'];
  const kvittering: MottattKvittering = {
    kvitteringNavNo: {
      mottatt: '2024-06-03T10:00:00+02:00',
      sykmeldt: { navn: 'Test', fnr: '12345678901' },
      avsender: { navn: 'Test', orgnr: '123456789', orgNavn: 'Test', tlf: '12345678' },
      sykmeldingsperioder: [],
      skjema
    }
  };

  it.each([true, false])(
    'preserves zero refund and filters by the determining absence day with dataFraBackend=%s',
    (dataFraBackend) => {
      const { result } = renderHook(() =>
        useKvitteringData({
          dataFraBackend,
          kvittering: dataFraBackend ? kvittering : null,
          storeData: {
            ...storeData,
            kvitteringData: {
              ...skjema,
              forespoerselId: '550e8400-e29b-41d4-a716-446655440000',
              avsenderTlf: '12345678'
            },
            gammeltSkjaeringstidspunkt: new Date(2030, 0, 1)
          }
        })
      );

      expect(result.current.refusjon.loenn).toEqual({ status: 'Ja', beloep: 0 });
      expect(result.current.refusjon.endringer).toEqual([
        { startdato: parseIsoDate('2024-06-01'), beloep: 200 },
        { startdato: parseIsoDate('2024-06-02'), beloep: 0 }
      ]);
    }
  );
});

describe('useKvitteringData mottatt', () => {
  const mottatt = '2026-10-23T13:30:00+02:00';
  const dato = new Date(mottatt);
  const forventet = ` - ${formatDate(dato)} kl. ${formatTime(dato)}`;

  it('reads mottatt from the receipt root rather than skjema', () => {
    const { result } = renderHook(() =>
      useKvitteringData({
        dataFraBackend: true,
        storeData,
        kvittering: {
          kvitteringNavNo: {
            mottatt,
            sykmeldt: { navn: 'Test', fnr: '12345678901' },
            avsender: { navn: 'Test', orgnr: '123456789', orgNavn: 'Test', tlf: '12345678' },
            sykmeldingsperioder: [],
            skjema: {
              forespoerselId: '550e8400-e29b-41d4-a716-446655440000',
              avsenderTlf: '12345678',
              flereArbeidsforhold: null,
              agp: null,
              refusjon: null,
              naturalytelser: [],
              inntekt: {
                beloep: 50000,
                inntektsdato: '2026-10-01',
                naturalytelser: [],
                endringAarsak: { aarsak: 'Bonus' },
                endringAarsaker: []
              }
            }
          }
        }
      })
    );

    expect(result.current.innsendingTidspunkt).toBe(forventet);
  });

  it('leaves the received date empty for a generic backend receipt', () => {
    const { result } = renderHook(() =>
      useKvitteringData({
        dataFraBackend: true,
        storeData,
        kvittering: { visGeneriskKvittering: true, kvitteringNavNo: null }
      })
    );

    expect(result.current.innsendingTidspunkt).toBe('');
  });

  it('leaves the received date empty when it is missing', () => {
    const { result } = renderHook(() => useKvitteringData({ dataFraBackend: true, storeData, kvittering: null }));

    expect(result.current.innsendingTidspunkt).toBe('');
  });
});
