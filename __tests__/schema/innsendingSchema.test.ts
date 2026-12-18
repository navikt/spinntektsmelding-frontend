import { InnsendingSchema, superRefineInnsending } from '../../schema/InnsendingSchema';

import { z } from 'zod/v4';

// Helper function to check if error issues contain a specific message
function hasErrorMessage(issues: z.ZodError['issues'][number][] | undefined, message: string): boolean {
  if (!issues) return false;
  return issues.some((issue) => {
    if (issue.message === message) return true;
    if ('errors' in issue && Array.isArray(issue.errors)) {
      return issue.errors.some((errorGroup: z.ZodError['issues'][number][]) =>
        errorGroup.some((err: z.ZodError['issues'][number]) => err.message === message)
      );
    }
    return false;
  });
}

describe('InnsendingSchema', () => {
  const gyldigInnsending = {
    agp: {
      perioder: [{ fom: '2023-02-17', tom: '2023-03-04' }],
      egenmeldinger: [{ fom: '2023-02-17', tom: '2023-02-19' }],
      redusertLoennIAgp: { beloep: 99999, begrunnelse: 'StreikEllerLockout' }
    },
    inntekt: {
      beloep: 500000,
      inntektsdato: '2023-02-14',
      endringAarsak: { aarsak: 'Bonus' },
      endringAarsaker: [{ aarsak: 'Bonus' }]
    },
    refusjon: null,
    vedtaksperiodeId: '8d50ef20-37b5-4829-ad83-56219e70b375',
    sykmeldtFnr: '25087327879',
    avsender: { orgnr: '911206722', tlf: '12345678' },
    sykmeldingsperioder: [
      { fom: '2023-02-20', tom: '2023-03-03' },
      { fom: '2023-03-05', tom: '2023-03-06' }
    ],
    naturalytelser: [],
    flereArbeidsforhold: null
  };

  it('should validate InnsendingSchema', () => {
    expect(InnsendingSchema.safeParse(gyldigInnsending).success).toBe(true);
  });

  it.each(['RapporteresIkkeIAaRegisteret', null])('beholder selvbestemtSituasjon %s', (selvbestemtSituasjon) => {
    expect(InnsendingSchema.parse({ ...gyldigInnsending, selvbestemtSituasjon })).toMatchObject({
      selvbestemtSituasjon
    });
  });

  it('avviser en ukjent selvbestemt situasjon', () => {
    const result = InnsendingSchema.safeParse({ ...gyldigInnsending, selvbestemtSituasjon: 'UkjentSituasjon' });

    expect(result.error?.issues).toContainEqual(expect.objectContaining({ path: ['selvbestemtSituasjon'] }));
  });

  it('should validate InnsendingSchema with error on refusjon > inntekt', () => {
    const data = {
      agp: {
        perioder: [{ fom: '2023-02-17', tom: '2023-03-04' }],
        egenmeldinger: [{ fom: '2023-02-17', tom: '2023-02-19' }],
        redusertLoennIAgp: { beloep: 50001, begrunnelse: 'StreikEllerLockout' }
      },
      inntekt: {
        beloep: 50000,
        inntektsdato: '2023-02-14',
        endringAarsak: { aarsak: 'Bonus' },
        endringAarsaker: [{ aarsak: 'Bonus' }]
      },
      refusjon: { beloepPerMaaned: 999999, endringer: [] },
      vedtaksperiodeId: '8d50ef20-37b5-4829-ad83-56219e70b375',
      sykmeldtFnr: '25087327879',
      avsender: { orgnr: '911206722', tlf: '12345678' },
      sykmeldingsperioder: [
        { fom: '2023-02-20', tom: '2023-03-03' },
        { fom: '2023-03-05', tom: '2023-03-06' }
      ],
      naturalytelser: [],
      flereArbeidsforhold: null
    };

    const result = InnsendingSchema.safeParse(data);

    expect(result.success).toBe(true);
    // expect(result.error?.issues).toEqual([
    //   {
    //     code: 'invalid_type',
    //     expected: 'string',
    //     message: 'Vennligst fyll inn til dato',
    //     path: ['refusjon', 'sluttdato']
    //   }
    // ]);
  });

  it('should validate InnsendingSchema and fail with gap in agp', () => {
    const data = {
      agp: {
        perioder: [
          { fom: '2023-01-10', tom: '2023-01-11' },
          { fom: '2023-02-17', tom: '2023-03-02' }
        ],
        egenmeldinger: [{ fom: '2023-02-17', tom: '2023-02-19' }],
        redusertLoennIAgp: { beloep: 99999, begrunnelse: 'StreikEllerLockout' }
      },
      inntekt: {
        beloep: 500000,
        inntektsdato: '2023-02-14',
        endringAarsak: { aarsak: 'Bonus' },
        endringAarsaker: [{ aarsak: 'Bonus' }]
      },
      refusjon: null,
      vedtaksperiodeId: '8d50ef20-37b5-4829-ad83-56219e70b375',
      sykmeldtFnr: '25087327879',
      avsender: { orgnr: '911206722', tlf: '12345678' },
      sykmeldingsperioder: [
        { fom: '2023-02-20', tom: '2023-03-03' },
        { fom: '2023-03-05', tom: '2023-03-06' }
      ],
      naturalytelser: [],
      flereArbeidsforhold: null
    };

    expect(InnsendingSchema.safeParse(data).success).toBe(false);
    expect(InnsendingSchema.safeParse(data).error?.issues).toEqual([
      {
        code: 'custom',
        message: 'Det kan ikke være opphold over 16 dager i arbeidsgiverperioden.',
        path: ['agp', 'perioder']
      }
    ]);
  });

  it('should validate InnsendingSchema and fail with overlapp in agp', () => {
    const data = {
      agp: {
        perioder: [
          { fom: '2023-02-16', tom: '2023-02-19' },
          { fom: '2023-02-17', tom: '2023-03-03' }
        ],
        egenmeldinger: [{ fom: '2023-02-17', tom: '2023-02-19' }],
        redusertLoennIAgp: { beloep: 99999, begrunnelse: 'StreikEllerLockout' }
      },
      inntekt: {
        beloep: 500000,
        inntektsdato: '2023-02-14',
        endringAarsak: { aarsak: 'Bonus' },
        endringAarsaker: [{ aarsak: 'Bonus' }]
      },
      refusjon: null,
      vedtaksperiodeId: '8d50ef20-37b5-4829-ad83-56219e70b375',
      sykmeldtFnr: '25087327879',
      avsender: { orgnr: '911206722', tlf: '12345678' },
      sykmeldingsperioder: [
        { fom: '2023-02-20', tom: '2023-03-03' },
        { fom: '2023-03-05', tom: '2023-03-06' }
      ],
      naturalytelser: [],
      flereArbeidsforhold: null
    };

    expect(InnsendingSchema.safeParse(data).success).toBe(false);
    expect(InnsendingSchema.safeParse(data).error?.issues).toEqual([
      {
        code: 'custom',
        message: 'Det kan ikke være overlappende perioder i arbeidsgiverperioden.',
        path: ['agp', 'perioder']
      },
      {
        code: 'custom',
        message: 'Arbeidsgiverperioden kan ikke overstige 16 dager.',
        path: ['agp', 'perioder']
      }
    ]);
  });

  it('should validate InnsendingSchema and fail when tom date is missing in agp', () => {
    const data = {
      agp: {
        perioder: [
          { fom: '2023-02-16', tom: '2023-02-17' },
          { fom: '2023-02-18', tom: undefined }
        ],
        egenmeldinger: [{ fom: '2023-02-17', tom: '2023-02-19' }],
        redusertLoennIAgp: { beloep: 99999, begrunnelse: 'StreikEllerLockout' }
      },
      inntekt: {
        beloep: 500000,
        inntektsdato: '2023-02-14',
        endringAarsak: { aarsak: 'Bonus' },
        endringAarsaker: [{ aarsak: 'Bonus' }]
      },
      refusjon: null,
      vedtaksperiodeId: '8d50ef20-37b5-4829-ad83-56219e70b375',
      sykmeldtFnr: '25087327879',
      avsender: { orgnr: '911206722', tlf: '12345678' },
      sykmeldingsperioder: [
        { fom: '2023-02-20', tom: '2023-03-03' },
        { fom: '2023-03-05', tom: '2023-03-06' }
      ],
      naturalytelser: [],
      flereArbeidsforhold: null
    };

    expect(InnsendingSchema.safeParse(data).success).toBe(false);
    expect(InnsendingSchema.safeParse(data).error?.issues).toEqual([
      {
        code: 'invalid_type',
        expected: 'string',
        message: 'Ugyldig til dato',
        path: ['agp', 'perioder', 1, 'tom']
      }
    ]);
  });

  it('should validate InnsendingSchema and fail when tom date is empty in agp', () => {
    const data = {
      agp: {
        perioder: [
          { fom: '2023-02-16', tom: '2023-02-17' },
          { fom: '2023-02-18', tom: '' }
        ],
        egenmeldinger: [{ fom: '2023-02-17', tom: '2023-02-19' }],
        redusertLoennIAgp: { beloep: 99999, begrunnelse: 'StreikEllerLockout' }
      },
      inntekt: {
        beloep: 500000,
        inntektsdato: '2023-02-14',
        endringAarsak: { aarsak: 'Bonus' },
        endringAarsaker: [{ aarsak: 'Bonus' }]
      },
      refusjon: null,
      vedtaksperiodeId: '8d50ef20-37b5-4829-ad83-56219e70b375',
      sykmeldtFnr: '25087327879',
      avsender: { orgnr: '911206722', tlf: '12345678' },
      sykmeldingsperioder: [
        { fom: '2023-02-20', tom: '2023-03-03' },
        { fom: '2023-03-05', tom: '2023-03-06' }
      ],
      naturalytelser: [],
      flereArbeidsforhold: null
    };

    expect(InnsendingSchema.safeParse(data).success).toBe(false);
    expect(InnsendingSchema.safeParse(data).error?.issues).toEqual([
      expect.objectContaining({
        code: 'invalid_format',
        message: 'Ugyldig til dato',
        path: ['agp', 'perioder', 1, 'tom']
      })
    ]);
  });

  it('should validate InnsendingSchema and fail when fom date is missing in agp', () => {
    const data = {
      agp: {
        perioder: [
          { fom: '2023-02-16', tom: '2023-02-17' },
          { fom: undefined, tom: '2023-02-19' }
        ],
        egenmeldinger: [{ fom: '2023-02-17', tom: '2023-02-19' }],
        redusertLoennIAgp: { beloep: 99999, begrunnelse: 'StreikEllerLockout' }
      },
      inntekt: {
        beloep: 500000,
        inntektsdato: '2023-02-14',
        endringAarsak: { aarsak: 'Bonus' },
        endringAarsaker: [{ aarsak: 'Bonus' }]
      },
      refusjon: null,
      vedtaksperiodeId: '8d50ef20-37b5-4829-ad83-56219e70b375',
      sykmeldtFnr: '25087327879',
      avsender: { orgnr: '911206722', tlf: '12345678' },
      sykmeldingsperioder: [
        { fom: '2023-02-20', tom: '2023-03-03' },
        { fom: '2023-03-05', tom: '2023-03-06' }
      ],
      naturalytelser: [],
      flereArbeidsforhold: null
    };

    expect(InnsendingSchema.safeParse(data).success).toBe(false);
    expect(InnsendingSchema.safeParse(data).error?.issues).toEqual([
      {
        code: 'invalid_type',
        expected: 'string',
        message: 'Ugyldig fra dato',
        path: ['agp', 'perioder', 1, 'fom']
      }
    ]);
  });

  it('should validate InnsendingSchema and fail when fom date is empty in agp', () => {
    const data = {
      agp: {
        perioder: [
          { fom: '2023-02-16', tom: '2023-02-17' },
          { fom: '', tom: '2023-02-19' }
        ],
        egenmeldinger: [{ fom: '2023-02-17', tom: '2023-02-19' }],
        redusertLoennIAgp: { beloep: 99999, begrunnelse: 'StreikEllerLockout' }
      },
      inntekt: {
        beloep: 500000,
        inntektsdato: '2023-02-14',
        endringAarsak: { aarsak: 'Bonus' },
        endringAarsaker: [{ aarsak: 'Bonus' }]
      },
      refusjon: null,
      vedtaksperiodeId: '8d50ef20-37b5-4829-ad83-56219e70b375',
      sykmeldtFnr: '25087327879',
      avsender: { orgnr: '911206722', tlf: '12345678' },
      sykmeldingsperioder: [
        { fom: '2023-02-20', tom: '2023-03-03' },
        { fom: '2023-03-05', tom: '2023-03-06' }
      ],
      naturalytelser: [],
      flereArbeidsforhold: null
    };

    expect(InnsendingSchema.safeParse(data).success).toBe(false);
    expect(InnsendingSchema.safeParse(data).error?.issues).toEqual([
      expect.objectContaining({
        code: 'invalid_format',
        message: 'Ugyldig fra dato',
        path: ['agp', 'perioder', 1, 'fom']
      })
    ]);
  });

  it('should validate InnsendingSchema and fail when agp is longer than 16 days', () => {
    const data = {
      agp: {
        perioder: [
          { fom: '2023-02-17', tom: '2023-03-01' },
          { fom: '2023-03-06', tom: '2023-03-09' }
        ],
        egenmeldinger: [{ fom: '2023-02-17', tom: '2023-02-19' }],
        redusertLoennIAgp: { beloep: 99999, begrunnelse: 'StreikEllerLockout' }
      },
      inntekt: {
        beloep: 500000,
        inntektsdato: '2023-02-14',
        endringAarsak: { aarsak: 'Bonus' },
        endringAarsaker: [{ aarsak: 'Bonus' }]
      },
      refusjon: null,
      vedtaksperiodeId: '8d50ef20-37b5-4829-ad83-56219e70b375',
      sykmeldtFnr: '25087327879',
      avsender: { orgnr: '911206722', tlf: '12345678' },
      sykmeldingsperioder: [
        { fom: '2023-02-20', tom: '2023-03-03' },
        { fom: '2023-03-05', tom: '2023-03-06' }
      ],
      naturalytelser: [],
      flereArbeidsforhold: null
    };

    expect(InnsendingSchema.safeParse(data).success).toBe(false);
    expect(InnsendingSchema.safeParse(data).error?.issues).toEqual([
      {
        code: 'custom',
        message: 'Arbeidsgiverperioden kan ikke overstige 16 dager.',
        path: ['agp', 'perioder']
      }
    ]);
  });

  it('should validate InnsendingSchema and fail when agp is shorter than 16 days and redusertLoennIAgp has missing beloep', () => {
    const data = {
      agp: {
        perioder: [{ fom: '2023-02-17', tom: '2023-03-01' }],
        egenmeldinger: [{ fom: '2023-02-17', tom: '2023-02-19' }],
        redusertLoennIAgp: { beloep: undefined, begrunnelse: 'StreikEllerLockout' }
      },
      inntekt: {
        beloep: 500000,
        inntektsdato: '2023-02-14',
        endringAarsak: { aarsak: 'Bonus' },
        endringAarsaker: [{ aarsak: 'Bonus' }]
      },
      refusjon: null,
      vedtaksperiodeId: '8d50ef20-37b5-4829-ad83-56219e70b375',
      sykmeldtFnr: '25087327879',
      avsender: { orgnr: '911206722', tlf: '12345678' },
      sykmeldingsperioder: [
        { fom: '2023-02-20', tom: '2023-03-03' },
        { fom: '2023-03-05', tom: '2023-03-06' }
      ],
      naturalytelser: [],
      flereArbeidsforhold: null
    };

    expect(InnsendingSchema.safeParse(data).success).toBe(false);
    const result = InnsendingSchema.safeParse(data);
    expect(hasErrorMessage(result.error?.issues, 'Beløp utbetalt under arbeidsgiverperioden mangler.')).toBe(true);
  });

  it('should validate InnsendingSchema and fail when agp is shorter than 16 days and redusertLoennIAgp has missing begrunnelse', () => {
    const data = {
      agp: {
        perioder: [
          { fom: '2023-02-17', tom: '2023-03-01' },
          { fom: '2023-03-06', tom: '2023-03-09' }
        ],
        egenmeldinger: [{ fom: '2023-02-17', tom: '2023-02-19' }],
        redusertLoennIAgp: { beloep: 1234, begrunnelse: undefined }
      },
      inntekt: {
        beloep: 500000,
        inntektsdato: '2023-02-14',
        endringAarsak: { aarsak: 'Bonus' },
        endringAarsaker: [{ aarsak: 'Bonus' }]
      },
      refusjon: null,
      vedtaksperiodeId: '8d50ef20-37b5-4829-ad83-56219e70b375',
      sykmeldtFnr: '25087327879',
      avsender: { orgnr: '911206722', tlf: '12345678' },
      sykmeldingsperioder: [
        { fom: '2023-02-20', tom: '2023-03-03' },
        { fom: '2023-03-05', tom: '2023-03-06' }
      ],
      naturalytelser: [],
      flereArbeidsforhold: null
    };

    expect(InnsendingSchema.safeParse(data).success).toBe(false);
    const result = InnsendingSchema.safeParse(data);
    expect(
      hasErrorMessage(result.error?.issues, 'Vennligst velg en årsak til redusert lønn i arbeidsgiverperioden.')
    ).toBe(true);
  });

  it('should validate InnsendingSchema and not fail when agp is shorter than 16 days and redusertLoennIAgp has beloep=0', () => {
    const data = {
      agp: {
        perioder: [{ fom: '2023-02-17', tom: '2023-03-01' }],
        egenmeldinger: [{ fom: '2023-02-17', tom: '2023-02-19' }],
        redusertLoennIAgp: { beloep: 0, begrunnelse: 'StreikEllerLockout' }
      },
      inntekt: {
        beloep: 500000,
        inntektsdato: '2023-02-14',
        endringAarsak: { aarsak: 'Bonus' },
        endringAarsaker: [{ aarsak: 'Bonus' }]
      },
      refusjon: null,
      vedtaksperiodeId: '8d50ef20-37b5-4829-ad83-56219e70b375',
      sykmeldtFnr: '25087327879',
      avsender: { orgnr: '911206722', tlf: '12345678' },
      sykmeldingsperioder: [
        { fom: '2023-02-20', tom: '2023-03-03' },
        { fom: '2023-03-05', tom: '2023-03-06' }
      ],
      naturalytelser: [],
      flereArbeidsforhold: null
    };

    expect(InnsendingSchema.safeParse(data).success).toBe(true);
    expect(InnsendingSchema.safeParse(data).error).toBeUndefined();
  });

  it('should validate InnsendingSchema and refusjon endringer startdato is before inntektsdato', () => {
    const data = {
      agp: {
        perioder: [{ fom: '2023-02-17', tom: '2023-03-01' }],
        egenmeldinger: [{ fom: '2023-02-17', tom: '2023-02-19' }],
        redusertLoennIAgp: { beloep: 0, begrunnelse: 'StreikEllerLockout' }
      },
      inntekt: {
        beloep: 500000,
        inntektsdato: '2023-02-14',
        endringAarsak: { aarsak: 'Bonus' },
        endringAarsaker: [{ aarsak: 'Bonus' }]
      },
      refusjon: {
        beloepPerMaaned: 50000,
        endringer: [
          { startdato: '2023-02-01', beloep: 50000 },
          { startdato: '2023-02-15', beloep: 60000 }
        ],
        sluttdato: null
      },
      vedtaksperiodeId: '8d50ef20-37b5-4829-ad83-56219e70b375',
      sykmeldtFnr: '25087327879',
      avsender: { orgnr: '911206722', tlf: '12345678' },
      sykmeldingsperioder: [
        { fom: '2023-02-20', tom: '2023-03-03' },
        { fom: '2023-03-05', tom: '2023-03-06' }
      ],
      naturalytelser: [],
      flereArbeidsforhold: null
    };

    const mockAddIssue = vi.fn();
    const mockCtx = { addIssue: mockAddIssue, issues: [] };

    superRefineInnsending(data as any, mockCtx as any);

    expect(mockCtx.issues).toHaveLength(3);
    expect(mockCtx.issues).toEqual([
      {
        code: 'custom',
        message: 'Startdato for refusjonsendringer må være etter arbeidsgiverperioden.',
        input: '',
        path: ['refusjon', 'endringer', 0, 'startdato']
      },
      {
        code: 'custom',
        message: 'Startdato for refusjonsendringer må være etter dato for rapportert inntekt.',
        input: '',
        path: ['refusjon', 'endringer', 0, 'startdato']
      },
      {
        code: 'custom',
        message: 'Startdato for refusjonsendringer må være etter arbeidsgiverperioden.',
        input: '',
        path: ['refusjon', 'endringer', 1, 'startdato']
      }
    ]);
  });

  it('should validate InnsendingSchema and fail if refusjon beloep < 0', () => {
    const data = {
      agp: {
        perioder: [{ fom: '2023-02-17', tom: '2023-03-01' }],
        egenmeldinger: [{ fom: '2023-02-17', tom: '2023-02-19' }],
        redusertLoennIAgp: { beloep: 0, begrunnelse: 'StreikEllerLockout' }
      },
      inntekt: {
        beloep: 500000,
        inntektsdato: '2023-02-14',
        endringAarsak: { aarsak: 'Bonus' },
        endringAarsaker: [{ aarsak: 'Bonus' }]
      },
      refusjon: {
        beloepPerMaaned: 50000,
        endringer: [
          { startdato: '2023-03-25', beloep: 50000 },
          { startdato: '2023-03-26', beloep: -60000 } // Negative amount
        ],
        sluttdato: null
      },
      vedtaksperiodeId: '8d50ef20-37b5-4829-ad83-56219e70b375',
      sykmeldtFnr: '25087327879',
      avsender: { orgnr: '911206722', tlf: '12345678' },
      sykmeldingsperioder: [
        { fom: '2023-02-20', tom: '2023-03-03' },
        { fom: '2023-03-05', tom: '2023-03-06' }
      ],
      naturalytelser: [],
      flereArbeidsforhold: null
    };

    expect(InnsendingSchema.safeParse(data).success).toBe(false);
    expect(InnsendingSchema.safeParse(data).error?.issues).toEqual([
      {
        code: 'too_small',
        inclusive: true,
        message: 'Beløpet må være større enn eller lik 0',
        minimum: 0,
        origin: 'number',
        path: ['refusjon', 'endringer', 1, 'beloep']
      }
    ]);
  });

  it('should validate InnsendingSchema and fail if refusjon beloep > inntekt', () => {
    const data = {
      agp: {
        perioder: [{ fom: '2023-02-17', tom: '2023-03-01' }],
        egenmeldinger: [{ fom: '2023-02-17', tom: '2023-02-19' }],
        redusertLoennIAgp: { beloep: 0, begrunnelse: 'StreikEllerLockout' }
      },
      inntekt: {
        beloep: 500000,
        inntektsdato: '2023-02-14',
        endringAarsak: { aarsak: 'Bonus' },
        endringAarsaker: [{ aarsak: 'Bonus' }]
      },
      refusjon: {
        beloepPerMaaned: 50000,
        endringer: [
          { startdato: '2023-03-25', beloep: 50000 },
          { startdato: '2023-03-26', beloep: 6000000 }
        ],
        sluttdato: null
      },
      vedtaksperiodeId: '8d50ef20-37b5-4829-ad83-56219e70b375',
      sykmeldtFnr: '25087327879',
      avsender: { orgnr: '911206722', tlf: '12345678' },
      sykmeldingsperioder: [
        { fom: '2023-02-20', tom: '2023-03-03' },
        { fom: '2023-03-05', tom: '2023-03-06' }
      ],
      naturalytelser: []
    };

    const mockAddIssue = vi.fn();
    const mockCtx = { addIssue: mockAddIssue, issues: [] };

    superRefineInnsending(data as any, mockCtx as any);

    expect(mockCtx.issues).toHaveLength(1);
    expect(mockCtx.issues[0]).toEqual({
      code: 'custom',
      message: 'Refusjon kan ikke være høyere enn beregnet månedslønn.',
      input: '',
      path: ['refusjon', 'endringer', 1, 'beloep']
    });
  });

  it('should validate InnsendingSchema and fail if inntekt > 1000000', () => {
    const data = {
      agp: {
        perioder: [{ fom: '2023-02-17', tom: '2023-03-01' }],
        egenmeldinger: [{ fom: '2023-02-17', tom: '2023-02-19' }],
        redusertLoennIAgp: { beloep: 0, begrunnelse: 'StreikEllerLockout' }
      },
      inntekt: {
        beloep: 1500000,
        inntektsdato: '2023-02-14',
        endringAarsak: { aarsak: 'Bonus' },
        endringAarsaker: [{ aarsak: 'Bonus' }]
      },
      refusjon: {
        beloepPerMaaned: 50000,
        endringer: [
          { startdato: '2023-03-25', beloep: 50000 },
          { startdato: '2023-03-26', beloep: 600000 }
        ],
        sluttdato: null
      },
      vedtaksperiodeId: '8d50ef20-37b5-4829-ad83-56219e70b375',
      sykmeldtFnr: '25087327879',
      avsender: { orgnr: '911206722', tlf: '12345678' },
      sykmeldingsperioder: [
        { fom: '2023-02-20', tom: '2023-03-03' },
        { fom: '2023-03-05', tom: '2023-03-06' }
      ],
      naturalytelser: []
    };

    const mockAddIssue = vi.fn();
    const mockCtx = { addIssue: mockAddIssue, issues: [] };

    superRefineInnsending(data as any, mockCtx as any);

    expect(mockCtx.issues).toHaveLength(1);
    expect(mockCtx.issues[0]).toEqual({
      code: 'custom',
      message: 'Inntekten kan ikke være 1 million eller over.',
      input: '',
      path: ['inntekt', 'beloep']
    });
  });

  it('should validate InnsendingSchema and fail if inntekt < refusjon', () => {
    const data = {
      agp: {
        perioder: [{ fom: '2023-02-17', tom: '2023-03-01' }],
        egenmeldinger: [{ fom: '2023-02-17', tom: '2023-02-19' }],
        redusertLoennIAgp: { beloep: 0, begrunnelse: 'StreikEllerLockout' }
      },
      inntekt: {
        beloep: 750000,
        inntektsdato: '2023-02-14',
        endringAarsak: { aarsak: 'Bonus' },
        endringAarsaker: [{ aarsak: 'Bonus' }]
      },
      refusjon: {
        beloepPerMaaned: 850000,
        endringer: [
          { startdato: '2023-03-25', beloep: 50000 },
          { startdato: '2023-03-26', beloep: 600000 }
        ],
        sluttdato: null
      },
      vedtaksperiodeId: '8d50ef20-37b5-4829-ad83-56219e70b375',
      sykmeldtFnr: '25087327879',
      avsender: { orgnr: '911206722', tlf: '12345678' },
      sykmeldingsperioder: [
        { fom: '2023-02-20', tom: '2023-03-03' },
        { fom: '2023-03-05', tom: '2023-03-06' }
      ],
      naturalytelser: []
    };

    const mockAddIssue = vi.fn();
    const mockCtx = { addIssue: mockAddIssue, issues: [] };

    superRefineInnsending(data as any, mockCtx as any);

    expect(mockCtx.issues).toHaveLength(1);
    expect(mockCtx.issues[0]).toEqual({
      code: 'custom',
      message: 'Refusjonsbeløpet kan ikke være høyere enn inntekten.',
      input: '',
      path: ['refusjon', 'beloepPerMaaned']
    });
  });

  it('should validate InnsendingSchema and fail if redusertLoennIAgp beloep is set, but not begrunnelse', () => {
    const data = {
      agp: {
        perioder: [{ fom: '2023-02-17', tom: '2023-03-01' }],
        egenmeldinger: [{ fom: '2023-02-17', tom: '2023-02-19' }],
        redusertLoennIAgp: { beloep: 750000, begrunnelse: undefined }
      },
      inntekt: {
        beloep: 750000,
        inntektsdato: '2023-02-14',
        endringAarsak: { aarsak: 'Bonus' },
        endringAarsaker: [{ aarsak: 'Bonus' }]
      },
      refusjon: {
        beloepPerMaaned: 750000,
        endringer: [
          { startdato: '2023-03-25', beloep: 50000 },
          { startdato: '2023-03-26', beloep: 600000 }
        ],
        sluttdato: null
      },
      vedtaksperiodeId: '8d50ef20-37b5-4829-ad83-56219e70b375',
      sykmeldtFnr: '25087327879',
      avsender: { orgnr: '911206722', tlf: '12345678' },
      sykmeldingsperioder: [
        { fom: '2023-02-20', tom: '2023-03-03' },
        { fom: '2023-03-05', tom: '2023-03-06' }
      ],
      naturalytelser: []
    };

    expect(InnsendingSchema.safeParse(data).success).toBe(false);
    const result = InnsendingSchema.safeParse(data);
    expect(
      hasErrorMessage(result.error?.issues, 'Vennligst velg en årsak til redusert lønn i arbeidsgiverperioden.')
    ).toBe(true);
  });

  it('should validate InnsendingSchema and fail if redusertLoennIAgp is missing with short agp', () => {
    const data = {
      agp: {
        perioder: [{ fom: '2023-02-17', tom: '2023-02-27' }],
        egenmeldinger: [{ fom: '2023-02-17', tom: '2023-02-19' }],
        redusertLoennIAgp: { beloep: undefined, begrunnelse: undefined }
      },
      inntekt: {
        beloep: 750000,
        inntektsdato: '2023-02-14',
        endringAarsak: { aarsak: 'Bonus' },
        endringAarsaker: [{ aarsak: 'Bonus' }]
      },
      refusjon: {
        beloepPerMaaned: 750000,
        endringer: [
          { startdato: '2023-03-25', beloep: 50000 },
          { startdato: '2023-03-26', beloep: 600000 }
        ],
        sluttdato: null
      },
      vedtaksperiodeId: '8d50ef20-37b5-4829-ad83-56219e70b375',
      sykmeldtFnr: '25087327879',
      avsender: { orgnr: '911206722', tlf: '12345678' },
      sykmeldingsperioder: [
        { fom: '2023-02-20', tom: '2023-03-03' },
        { fom: '2023-03-05', tom: '2023-03-06' }
      ],
      naturalytelser: []
    };

    expect(InnsendingSchema.safeParse(data).success).toBe(false);
    const result = InnsendingSchema.safeParse(data);
    expect(hasErrorMessage(result.error?.issues, 'Beløp utbetalt under arbeidsgiverperioden mangler.')).toBe(true);
    expect(
      hasErrorMessage(result.error?.issues, 'Vennligst velg en årsak til redusert lønn i arbeidsgiverperioden.')
    ).toBe(true);
  });

  it('should validate InnsendingSchema and fail if redusertLoennIAgp begrunnelse is missing with short agp', () => {
    const data = {
      agp: {
        perioder: [{ fom: '2023-02-17', tom: '2023-02-27' }],
        egenmeldinger: [{ fom: '2023-02-17', tom: '2023-02-19' }],
        redusertLoennIAgp: { beloep: undefined, begrunnelse: undefined }
      },
      inntekt: {
        beloep: 750000,
        inntektsdato: '2023-02-14',
        endringAarsak: { aarsak: 'Bonus' },
        endringAarsaker: [{ aarsak: 'Bonus' }]
      },
      refusjon: {
        beloepPerMaaned: 750000,
        endringer: [
          { startdato: '2023-03-25', beloep: 50000 },
          { startdato: '2023-03-26', beloep: 600000 }
        ],
        sluttdato: null
      },
      vedtaksperiodeId: '8d50ef20-37b5-4829-ad83-56219e70b375',
      sykmeldtFnr: '25087327879',
      avsender: { orgnr: '911206722', tlf: '12345678' },
      sykmeldingsperioder: [
        { fom: '2023-02-20', tom: '2023-03-03' },
        { fom: '2023-03-05', tom: '2023-03-06' }
      ],
      naturalytelser: [],
      flereArbeidsforhold: null
    };

    expect(InnsendingSchema.safeParse(data).success).toBe(false);
    const result = InnsendingSchema.safeParse(data);
    expect(hasErrorMessage(result.error?.issues, 'Beløp utbetalt under arbeidsgiverperioden mangler.')).toBe(true);
    expect(
      hasErrorMessage(result.error?.issues, 'Vennligst velg en årsak til redusert lønn i arbeidsgiverperioden.')
    ).toBe(true);
  });

  it('should validate InnsendingSchema and fail if 12 dager agp, begrunnelse is missing and not single day agps', () => {
    const data = {
      agp: {
        perioder: [{ fom: '2023-02-17', tom: '2023-02-29' }],
        egenmeldinger: [],
        redusertLoennIAgp: { beloep: undefined, begrunnelse: undefined }
      },
      inntekt: {
        beloep: 750000,
        inntektsdato: '2023-02-17',
        endringAarsak: { aarsak: 'Bonus' },
        endringAarsaker: [{ aarsak: 'Bonus' }]
      },
      refusjon: {
        beloepPerMaaned: 750000,
        endringer: [
          { startdato: '2023-03-25', beloep: 50000 },
          { startdato: '2023-03-26', beloep: 600000 }
        ],
        sluttdato: null
      },
      vedtaksperiodeId: '8d50ef20-37b5-4829-ad83-56219e70b375',
      sykmeldtFnr: '25087327879',
      avsender: { orgnr: '911206722', tlf: '12345678' },
      sykmeldingsperioder: [
        { fom: '2023-02-20', tom: '2023-03-03' },
        { fom: '2023-03-05', tom: '2023-03-06' }
      ],
      naturalytelser: [],
      flereArbeidsforhold: null
    };

    expect(InnsendingSchema.safeParse(data).success).toBe(false);
    const result = InnsendingSchema.safeParse(data);
    expect(hasErrorMessage(result.error?.issues, 'Beløp utbetalt under arbeidsgiverperioden mangler.')).toBe(true);
    expect(
      hasErrorMessage(result.error?.issues, 'Vennligst velg en årsak til redusert lønn i arbeidsgiverperioden.')
    ).toBe(true);
  });

  it('should validate InnsendingSchema and not fail if 12 dager agp, begrunnelse is missing and single day agps', () => {
    const data = {
      agp: {
        perioder: [
          { fom: '2023-02-17', tom: '2023-02-17' },
          { fom: '2023-02-24', tom: '2023-02-24' },
          { fom: '2023-03-03', tom: '2023-03-03' },
          { fom: '2023-03-10', tom: '2023-03-10' },
          { fom: '2023-03-17', tom: '2023-03-17' },
          { fom: '2023-03-24', tom: '2023-03-24' },
          { fom: '2023-03-31', tom: '2023-03-31' },
          { fom: '2023-04-07', tom: '2023-04-07' },
          { fom: '2023-04-14', tom: '2023-04-14' },
          { fom: '2023-04-21', tom: '2023-04-21' },
          { fom: '2023-04-28', tom: '2023-04-28' },
          { fom: '2023-05-05', tom: '2023-05-05' }
        ],
        egenmeldinger: [],
        redusertLoennIAgp: null
      },
      inntekt: {
        beloep: 750000,
        inntektsdato: '2023-02-17',
        endringAarsak: { aarsak: 'Bonus' },
        endringAarsaker: [{ aarsak: 'Bonus' }]
      },
      refusjon: {
        beloepPerMaaned: 750000,
        endringer: [
          { startdato: '2023-03-25', beloep: 50000 },
          { startdato: '2023-03-26', beloep: 600000 }
        ],
        sluttdato: null
      },
      vedtaksperiodeId: '8d50ef20-37b5-4829-ad83-56219e70b375',
      sykmeldtFnr: '25087327879',
      avsender: { orgnr: '911206722', tlf: '12345678' },
      sykmeldingsperioder: [
        { fom: '2023-02-20', tom: '2023-03-03' },
        { fom: '2023-03-05', tom: '2023-03-06' }
      ],
      naturalytelser: [],
      flereArbeidsforhold: null
    };

    expect(InnsendingSchema.safeParse(data).success).toBe(true);
  });

  it('should validate InnsendingSchema and fail if 12 dager agp, begrunnelse is missing and not single day agps, given beloep', () => {
    const data = {
      agp: {
        perioder: [{ fom: '2023-02-17', tom: '2023-02-29' }],
        egenmeldinger: [],
        redusertLoennIAgp: { beloep: 123, begrunnelse: undefined }
      },
      inntekt: {
        beloep: 750000,
        inntektsdato: '2023-02-17',
        endringAarsak: { aarsak: 'Bonus' },
        endringAarsaker: [{ aarsak: 'Bonus' }]
      },
      refusjon: {
        beloepPerMaaned: 750000,
        endringer: [
          { startdato: '2023-03-25', beloep: 50000 },
          { startdato: '2023-03-26', beloep: 600000 }
        ],
        sluttdato: null
      },
      vedtaksperiodeId: '8d50ef20-37b5-4829-ad83-56219e70b375',
      sykmeldtFnr: '25087327879',
      avsender: { orgnr: '911206722', tlf: '12345678' },
      sykmeldingsperioder: [
        { fom: '2023-02-20', tom: '2023-03-03' },
        { fom: '2023-03-05', tom: '2023-03-06' }
      ],
      naturalytelser: [],
      flereArbeidsforhold: null
    };
    expect(InnsendingSchema.safeParse(data).success).toBe(false);
    const result = InnsendingSchema.safeParse(data);
    expect(
      hasErrorMessage(result.error?.issues, 'Vennligst velg en årsak til redusert lønn i arbeidsgiverperioden.')
    ).toBe(true);
  });

  it('should validate InnsendingSchema and fail if < 16 dager agp, begrunnelse is missing and not single day agps, given beloep', () => {
    const data = {
      agp: {
        perioder: [{ fom: '2023-02-17', tom: '2023-02-30' }],
        egenmeldinger: [],
        redusertLoennIAgp: { beloep: undefined, begrunnelse: 'ArbeidOpphoert' }
      },
      inntekt: {
        beloep: 750000,
        inntektsdato: '2023-02-17',
        endringAarsak: { aarsak: 'Bonus' },
        endringAarsaker: [{ aarsak: 'Bonus' }]
      },
      refusjon: {
        beloepPerMaaned: 750000,
        endringer: [
          { startdato: '2023-03-25', beloep: 50000 },
          { startdato: '2023-03-26', beloep: 600000 }
        ],
        sluttdato: null
      },
      vedtaksperiodeId: '8d50ef20-37b5-4829-ad83-56219e70b375',
      sykmeldtFnr: '25087327879',
      avsender: { orgnr: '911206722', tlf: '12345678' },
      sykmeldingsperioder: [
        { fom: '2023-02-20', tom: '2023-03-03' },
        { fom: '2023-03-05', tom: '2023-03-06' }
      ],
      naturalytelser: [],
      flereArbeidsforhold: null
    };

    expect(InnsendingSchema.safeParse(data).success).toBe(false);
    const result = InnsendingSchema.safeParse(data);
    expect(hasErrorMessage(result.error?.issues, 'Beløp utbetalt under arbeidsgiverperioden mangler.')).toBe(true);
  });

  it('should validate InnsendingSchema when agp is null', () => {
    const data = {
      agp: null,
      inntekt: {
        beloep: 500000,
        inntektsdato: '2023-02-14',
        endringAarsaker: null
      },
      refusjon: null,
      vedtaksperiodeId: '8d50ef20-37b5-4829-ad83-56219e70b375',
      sykmeldtFnr: '25087327879',
      avsender: { orgnr: '911206722', tlf: '12345678' },
      sykmeldingsperioder: [
        { fom: '2023-02-20', tom: '2023-03-03' },
        { fom: '2023-03-05', tom: '2023-03-06' }
      ],
      naturalytelser: [],
      flereArbeidsforhold: null
    };

    const result = InnsendingSchema.safeParse(data);
    expect(result.success).toBe(true);
  });

  it('superRefineInnsending handles agp=null without AGP-related issues', () => {
    const data = {
      agp: null,
      inntekt: {
        beloep: 500000,
        inntektsdato: '2023-02-14',
        endringAarsaker: null
      },
      refusjon: {
        beloepPerMaaned: 50000,
        endringer: [
          { startdato: '2023-03-01', beloep: 50000 } // after inntektsdato, should not trigger issues
        ],
        sluttdato: null
      },
      vedtaksperiodeId: '8d50ef20-37b5-4829-ad83-56219e70b375',
      sykmeldtFnr: '25087327879',
      avsender: { orgnr: '911206722', tlf: '12345678' },
      sykmeldingsperioder: [
        { fom: '2023-02-20', tom: '2023-03-03' },
        { fom: '2023-03-05', tom: '2023-03-06' }
      ],
      naturalytelser: [],
      flereArbeidsforhold: null
    };

    const mockAddIssue = vi.fn();
    const mockCtx = { addIssue: mockAddIssue, issues: [] };

    // Should not throw and should not add issues when AGP is null and other constraints are respected
    superRefineInnsending(data as any, mockCtx as any);
    expect(mockCtx.issues).toHaveLength(0);
  });

  it('should validate InnsendingSchema and give an error if inntekt.beloep is < 0', () => {
    const data = {
      agp: {
        perioder: [{ fom: '2023-02-17', tom: '2023-03-04' }],
        egenmeldinger: [{ fom: '2023-02-17', tom: '2023-02-19' }],
        redusertLoennIAgp: { beloep: 99999, begrunnelse: 'StreikEllerLockout' }
      },
      inntekt: {
        beloep: -500000,
        inntektsdato: '2023-02-14',
        endringAarsak: { aarsak: 'Bonus' },
        endringAarsaker: [{ aarsak: 'Bonus' }]
      },
      refusjon: null,
      vedtaksperiodeId: '8d50ef20-37b5-4829-ad83-56219e70b375',
      sykmeldtFnr: '25087327879',
      avsender: { orgnr: '911206722', tlf: '12345678' },
      sykmeldingsperioder: [
        { fom: '2023-02-20', tom: '2023-03-03' },
        { fom: '2023-03-05', tom: '2023-03-06' }
      ],
      naturalytelser: [],
      flereArbeidsforhold: null
    };

    expect(InnsendingSchema.safeParse(data).success).toBe(false);

    expect(InnsendingSchema.safeParse(data).error?.issues).toEqual([
      {
        code: 'too_small',
        inclusive: true,
        message: 'Månedsinntekt må være større enn eller lik 0',
        minimum: 0,
        origin: 'number',
        path: ['inntekt', 'beloep']
      }
    ]);
  });

  it('should validate InnsendingSchema with error on refusjon < 0', () => {
    const data = {
      agp: {
        perioder: [{ fom: '2023-02-17', tom: '2023-03-04' }],
        egenmeldinger: [{ fom: '2023-02-17', tom: '2023-02-19' }],
        redusertLoennIAgp: { beloep: 50001, begrunnelse: 'StreikEllerLockout' }
      },
      inntekt: {
        beloep: 50000,
        inntektsdato: '2023-02-14',
        endringAarsak: { aarsak: 'Bonus' },
        endringAarsaker: [{ aarsak: 'Bonus' }]
      },
      refusjon: { beloepPerMaaned: -1000, endringer: [] },
      vedtaksperiodeId: '8d50ef20-37b5-4829-ad83-56219e70b375',
      sykmeldtFnr: '25087327879',
      avsender: { orgnr: '911206722', tlf: '12345678' },
      sykmeldingsperioder: [
        { fom: '2023-02-20', tom: '2023-03-03' },
        { fom: '2023-03-05', tom: '2023-03-06' }
      ],
      naturalytelser: [],
      flereArbeidsforhold: null
    };

    const result = InnsendingSchema.safeParse(data);

    expect(result.success).toBe(false);
    expect(result.error?.issues).toEqual([
      {
        code: 'too_small',
        inclusive: true,
        message: 'Refusjonsbeløpet må være større enn eller lik 0',
        minimum: 0,
        origin: 'number',
        path: ['refusjon', 'beloepPerMaaned']
      }
      // {
      //   code: 'invalid_type',
      //   expected: 'string',
      //   message: 'Vennligst fyll inn til dato',
      //   path: ['refusjon', 'sluttdato']
      // }
    ]);
  });

  it('should validate InnsendingSchema with error when agp is short n redusertloennIAGP is missing', () => {
    const data = {
      agp: {
        perioder: [{ fom: '2023-02-17', tom: '2023-03-04' }],
        egenmeldinger: [],
        redusertLoennIAgp: {}
      },
      inntekt: {
        beloep: 50000,
        inntektsdato: '2023-02-14',
        endringAarsak: { aarsak: 'Bonus' },
        endringAarsaker: [{ aarsak: 'Bonus' }]
      },
      refusjon: { beloepPerMaaned: 50000, endringer: [], sluttdato: '2023-03-31' },
      vedtaksperiodeId: '8d50ef20-37b5-4829-ad83-56219e70b375',
      sykmeldtFnr: '25087327879',
      avsender: { orgnr: '911206722', tlf: '12345678' },
      sykmeldingsperioder: [
        { fom: '2023-02-20', tom: '2023-03-03' },
        { fom: '2023-03-05', tom: '2023-03-06' }
      ],
      naturalytelser: [],
      flereArbeidsforhold: null
    };

    const result = InnsendingSchema.safeParse(data);

    expect(result.success).toBe(false);
    expect(hasErrorMessage(result.error?.issues, 'Beløp utbetalt under arbeidsgiverperioden mangler.')).toBe(true);
    expect(
      hasErrorMessage(result.error?.issues, 'Vennligst velg en årsak til redusert lønn i arbeidsgiverperioden.')
    ).toBe(true);
  });

  it('should validate InnsendingSchema with error when agp is short and redusertloennIAGP is missing', () => {
    const data = {
      agp: {
        perioder: [{ fom: '2023-02-17', tom: '2023-02-24' }],
        egenmeldinger: [],
        redusertLoennIAgp: {}
      },
      inntekt: {
        beloep: 50000,
        inntektsdato: '2023-02-14',
        endringAarsak: { aarsak: 'Bonus' },
        endringAarsaker: [{ aarsak: 'Bonus' }]
      },
      refusjon: { beloepPerMaaned: 50000, endringer: [], sluttdato: '2023-03-31' },
      vedtaksperiodeId: '8d50ef20-37b5-4829-ad83-56219e70b375',
      sykmeldtFnr: '25087327879',
      avsender: { orgnr: '911206722', tlf: '12345678' },
      sykmeldingsperioder: [
        { fom: '2023-02-20', tom: '2023-03-03' },
        { fom: '2023-03-05', tom: '2023-03-06' }
      ],
      naturalytelser: [],
      flereArbeidsforhold: null
    };

    const result = InnsendingSchema.safeParse(data);

    expect(result.success).toBe(false);
    expect(hasErrorMessage(result.error?.issues, 'Beløp utbetalt under arbeidsgiverperioden mangler.')).toBe(true);
    expect(
      hasErrorMessage(result.error?.issues, 'Vennligst velg en årsak til redusert lønn i arbeidsgiverperioden.')
    ).toBe(true);
  });

  it('should pass validation when inntekt is 0 and refusjon beloepPerMaaned is higher', () => {
    const data = {
      agp: {
        perioder: [{ fom: '2023-02-17', tom: '2023-03-01' }],
        egenmeldinger: [{ fom: '2023-02-17', tom: '2023-02-19' }],
        redusertLoennIAgp: { beloep: 0, begrunnelse: 'StreikEllerLockout' }
      },
      inntekt: {
        beloep: 0,
        inntektsdato: '2023-02-14',
        endringAarsaker: null
      },
      refusjon: {
        beloepPerMaaned: 50000,
        endringer: [],
        sluttdato: '2023-03-31'
      },
      vedtaksperiodeId: '8d50ef20-37b5-4829-ad83-56219e70b375',
      sykmeldtFnr: '25087327879',
      avsender: { orgnr: '911206722', tlf: '12345678' },
      sykmeldingsperioder: [
        { fom: '2023-02-20', tom: '2023-03-03' },
        { fom: '2023-03-05', tom: '2023-03-06' }
      ],
      naturalytelser: [],
      flereArbeidsforhold: null
    };

    const mockAddIssue = vi.fn();
    const mockCtx = { addIssue: mockAddIssue, issues: [] };

    superRefineInnsending(data as any, mockCtx as any);

    // Should not have issues related to refusjon > inntekt when inntekt is 0
    expect(mockCtx.issues.filter((issue: any) => issue.path[0] === 'refusjon')).toHaveLength(0);
  });

  it('should pass validation when inntekt is 0 and refusjon endringer beloep is higher', () => {
    const data = {
      agp: {
        perioder: [{ fom: '2023-02-17', tom: '2023-03-01' }],
        egenmeldinger: [{ fom: '2023-02-17', tom: '2023-02-19' }],
        redusertLoennIAgp: { beloep: 0, begrunnelse: 'StreikEllerLockout' }
      },
      inntekt: {
        beloep: 0,
        inntektsdato: '2023-02-14',
        endringAarsaker: null
      },
      refusjon: {
        beloepPerMaaned: 10000,
        endringer: [{ startdato: '2023-03-25', beloep: 50000 }],
        sluttdato: null
      },
      vedtaksperiodeId: '8d50ef20-37b5-4829-ad83-56219e70b375',
      sykmeldtFnr: '25087327879',
      avsender: { orgnr: '911206722', tlf: '12345678' },
      sykmeldingsperioder: [
        { fom: '2023-02-20', tom: '2023-03-03' },
        { fom: '2023-03-05', tom: '2023-03-06' }
      ],
      naturalytelser: [],
      flereArbeidsforhold: null
    };

    const mockAddIssue = vi.fn();
    const mockCtx = { addIssue: mockAddIssue, issues: [] };

    superRefineInnsending(data as any, mockCtx as any);

    // Should not have issues related to refusjon endringer > inntekt when inntekt is 0
    expect(
      mockCtx.issues.filter((issue: any) => issue.path[0] === 'refusjon' && issue.path[1] === 'endringer')
    ).toHaveLength(0);
  });

  it('should validate InnsendingSchema with valid flereArbeidsforhold', () => {
    const data = {
      agp: null,
      inntekt: { beloep: 500000, inntektsdato: '2023-02-14', endringAarsaker: null },
      refusjon: null,
      vedtaksperiodeId: '8d50ef20-37b5-4829-ad83-56219e70b375',
      sykmeldtFnr: '25087327879',
      avsender: { orgnr: '911206722', tlf: '12345678' },
      sykmeldingsperioder: [{ fom: '2023-02-20', tom: '2023-03-03' }],
      naturalytelser: [],
      flereArbeidsforhold: {
        harLikLoenn: false,
        erSykmeldtFraAlle: true,
        arbeidsforhold: [
          { inntekt: 50000, stillingsprosent: 100, yrkesbeskrivelse: 'Sykepleier', inkludertISykefravaer: true }
        ]
      }
    };

    expect(InnsendingSchema.safeParse(data).success).toBe(true);
  });

  it('should validate InnsendingSchema with flereArbeidsforhold null', () => {
    const data = {
      agp: null,
      inntekt: { beloep: 500000, inntektsdato: '2023-02-14', endringAarsaker: null },
      refusjon: null,
      vedtaksperiodeId: '8d50ef20-37b5-4829-ad83-56219e70b375',
      sykmeldtFnr: '25087327879',
      avsender: { orgnr: '911206722', tlf: '12345678' },
      sykmeldingsperioder: [{ fom: '2023-02-20', tom: '2023-03-03' }],
      naturalytelser: [],
      flereArbeidsforhold: null
    };

    expect(InnsendingSchema.safeParse(data).success).toBe(true);
  });

  it('should fail validation when flereArbeidsforhold arbeidsforhold inntekt is negative', () => {
    const data = {
      agp: null,
      inntekt: { beloep: 500000, inntektsdato: '2023-02-14', endringAarsaker: null },
      refusjon: null,
      vedtaksperiodeId: '8d50ef20-37b5-4829-ad83-56219e70b375',
      sykmeldtFnr: '25087327879',
      avsender: { orgnr: '911206722', tlf: '12345678' },
      sykmeldingsperioder: [{ fom: '2023-02-20', tom: '2023-03-03' }],
      naturalytelser: [],
      flereArbeidsforhold: {
        harLikLoenn: false,
        erSykmeldtFraAlle: true,
        arbeidsforhold: [{ inntekt: -1000, stillingsprosent: 100, yrkesbeskrivelse: 'Sykepleier' }]
      }
    };

    const result = InnsendingSchema.safeParse(data);
    expect(result.success).toBe(false);
    expect(hasErrorMessage(result.error?.issues, 'Månedslønn må være større enn eller lik 0.')).toBe(true);
  });

  it('should fail validation when flereArbeidsforhold arbeidsforhold stillingsprosent is negative', () => {
    const data = {
      agp: null,
      inntekt: { beloep: 500000, inntektsdato: '2023-02-14', endringAarsaker: null },
      refusjon: null,
      vedtaksperiodeId: '8d50ef20-37b5-4829-ad83-56219e70b375',
      sykmeldtFnr: '25087327879',
      avsender: { orgnr: '911206722', tlf: '12345678' },
      sykmeldingsperioder: [{ fom: '2023-02-20', tom: '2023-03-03' }],
      naturalytelser: [],
      flereArbeidsforhold: {
        harLikLoenn: false,
        erSykmeldtFraAlle: true,
        arbeidsforhold: [{ inntekt: 50000, stillingsprosent: -10, yrkesbeskrivelse: 'Sykepleier' }]
      }
    };

    const result = InnsendingSchema.safeParse(data);
    expect(result.success).toBe(false);
    expect(hasErrorMessage(result.error?.issues, 'Stillingsprosent må være større enn eller lik 0.')).toBe(true);
  });

  it('should pass validation when flereArbeidsforhold arbeidsforhold inntekt and stillingsprosent are undefined', () => {
    const data = {
      agp: null,
      inntekt: { beloep: 500000, inntektsdato: '2023-02-14', endringAarsaker: null },
      refusjon: null,
      vedtaksperiodeId: '8d50ef20-37b5-4829-ad83-56219e70b375',
      sykmeldtFnr: '25087327879',
      avsender: { orgnr: '911206722', tlf: '12345678' },
      sykmeldingsperioder: [{ fom: '2023-02-20', tom: '2023-03-03' }],
      naturalytelser: [],
      flereArbeidsforhold: {
        harLikLoenn: true,
        erSykmeldtFraAlle: false,
        arbeidsforhold: [{ inntekt: undefined, stillingsprosent: undefined, yrkesbeskrivelse: undefined }]
      }
    };

    expect(InnsendingSchema.safeParse(data).success).toBe(true);
  });

  it('should pass validation when flereArbeidsforhold has multiple arbeidsforhold with zero values', () => {
    const data = {
      agp: null,
      inntekt: { beloep: 500000, inntektsdato: '2023-02-14', endringAarsaker: null },
      refusjon: null,
      vedtaksperiodeId: '8d50ef20-37b5-4829-ad83-56219e70b375',
      sykmeldtFnr: '25087327879',
      avsender: { orgnr: '911206722', tlf: '12345678' },
      sykmeldingsperioder: [{ fom: '2023-02-20', tom: '2023-03-03' }],
      naturalytelser: [],
      flereArbeidsforhold: {
        harLikLoenn: false,
        erSykmeldtFraAlle: false,
        arbeidsforhold: [
          { inntekt: 0, stillingsprosent: 0, yrkesbeskrivelse: 'Lege', inkludertISykefravaer: false },
          { inntekt: 50000, stillingsprosent: 50, yrkesbeskrivelse: 'Konsulent', inkludertISykefravaer: true }
        ]
      }
    };

    expect(InnsendingSchema.safeParse(data).success).toBe(true);
  });

  it('should validate InnsendingSchema with error when agp is behandlingsdager and too short', () => {
    const data = {
      agp: {
        perioder: [
          { fom: '2026-01-01', tom: '2026-01-01' },
          { fom: '2026-01-08', tom: '2026-01-08' },
          { fom: '2026-01-15', tom: '2026-01-15' },
          { fom: '2026-01-22', tom: '2026-01-22' },
          { fom: '2026-01-29', tom: '2026-01-29' },
          { fom: '2026-02-05', tom: '2026-02-05' },
          { fom: '2026-02-12', tom: '2026-02-12' }
        ],
        egenmeldinger: [],
        erBehandlingsdager: true
      },
      inntekt: {
        beloep: 50000,
        inntektsdato: '2023-02-14',
        endringAarsak: { aarsak: 'Bonus' },
        endringAarsaker: [{ aarsak: 'Bonus' }]
      },
      refusjon: { beloepPerMaaned: 50000, endringer: [], sluttdato: '2023-03-31' },
      vedtaksperiodeId: '8d50ef20-37b5-4829-ad83-56219e70b375',
      sykmeldtFnr: '25087327879',
      avsender: { orgnr: '911206722', tlf: '12345678' },
      sykmeldingsperioder: [
        { fom: '2023-02-20', tom: '2023-03-03' },
        { fom: '2023-03-05', tom: '2023-03-06' }
      ],
      naturalytelser: [],
      flereArbeidsforhold: null
    };

    const result = InnsendingSchema.safeParse(data);

    expect(result.success).toBe(false);
    expect(result.error?.issues).toEqual([
      {
        code: 'custom',
        message: 'Du må velge 12 behandlingsdager i arbeidsgiverperioden.',
        path: ['agp', 'perioder']
      }
    ]);
  });

  it('should validate InnsendingSchema without error when agp is behandlingsdager and 12 elements', () => {
    const data = {
      agp: {
        perioder: [
          { fom: '2026-01-01', tom: '2026-01-01' },
          { fom: '2026-01-08', tom: '2026-01-08' },
          { fom: '2026-01-15', tom: '2026-01-15' },
          { fom: '2026-01-22', tom: '2026-01-22' },
          { fom: '2026-01-29', tom: '2026-01-29' },
          { fom: '2026-02-05', tom: '2026-02-05' },
          { fom: '2026-02-12', tom: '2026-02-12' },
          { fom: '2026-02-19', tom: '2026-02-19' },
          { fom: '2026-02-26', tom: '2026-02-26' },
          { fom: '2026-03-04', tom: '2026-03-04' },
          { fom: '2026-03-11', tom: '2026-03-11' },
          { fom: '2026-03-18', tom: '2026-03-18' }
          // { fom: '2026-03-25', tom: '2026-03-25' },
          // { fom: '2026-04-01', tom: '2026-04-01' },
          // { fom: '2026-04-08', tom: '2026-04-08' },
          // { fom: '2026-04-15', tom: '2026-04-15' },
          // { fom: '2026-04-22', tom: '2026-04-22' }
        ],
        egenmeldinger: [],
        erBehandlingsdager: true
      },
      inntekt: {
        beloep: 50000,
        inntektsdato: '2023-02-14',
        endringAarsak: { aarsak: 'Bonus' },
        endringAarsaker: [{ aarsak: 'Bonus' }]
      },
      refusjon: { beloepPerMaaned: 50000, endringer: [], sluttdato: '2023-03-31' },
      vedtaksperiodeId: '8d50ef20-37b5-4829-ad83-56219e70b375',
      sykmeldtFnr: '25087327879',
      avsender: { orgnr: '911206722', tlf: '12345678' },
      sykmeldingsperioder: [
        { fom: '2023-02-20', tom: '2023-03-03' },
        { fom: '2023-03-05', tom: '2023-03-06' }
      ],
      naturalytelser: [],
      flereArbeidsforhold: null
    };

    const result = InnsendingSchema.safeParse(data);

    expect(result.success).toBe(true);
    // expect(result.error?.issues).toEqual([
    //   {
    //     code: 'custom',
    //     error: 'Du må velge 12 behandlingsdager i arbeidsgiverperioden.',
    //     message: 'Invalid input',
    //     path: ['agp', 'perioder']
    //   }
    // ]);
  });

  it('should validate InnsendingSchema without error when agp is behandlingsdager and too long', () => {
    const data = {
      agp: {
        perioder: [
          { fom: '2026-01-01', tom: '2026-01-01' },
          { fom: '2026-01-08', tom: '2026-01-08' },
          { fom: '2026-01-15', tom: '2026-01-15' },
          { fom: '2026-01-22', tom: '2026-01-22' },
          { fom: '2026-01-29', tom: '2026-01-29' },
          { fom: '2026-02-05', tom: '2026-02-05' },
          { fom: '2026-02-12', tom: '2026-02-12' },
          { fom: '2026-02-19', tom: '2026-02-19' },
          { fom: '2026-02-26', tom: '2026-02-26' },
          { fom: '2026-03-04', tom: '2026-03-04' },
          { fom: '2026-03-11', tom: '2026-03-11' },
          { fom: '2026-03-18', tom: '2026-03-18' },
          { fom: '2026-03-25', tom: '2026-03-25' },
          { fom: '2026-04-01', tom: '2026-04-01' }
          // { fom: '2026-04-08', tom: '2026-04-08' },
          // { fom: '2026-04-15', tom: '2026-04-15' },
          // { fom: '2026-04-22', tom: '2026-04-22' }
        ],
        egenmeldinger: [],
        erBehandlingsdager: true
      },
      inntekt: {
        beloep: 50000,
        inntektsdato: '2023-02-14',
        endringAarsak: { aarsak: 'Bonus' },
        endringAarsaker: [{ aarsak: 'Bonus' }]
      },
      refusjon: { beloepPerMaaned: 50000, endringer: [], sluttdato: '2023-03-31' },
      vedtaksperiodeId: '8d50ef20-37b5-4829-ad83-56219e70b375',
      sykmeldtFnr: '25087327879',
      avsender: { orgnr: '911206722', tlf: '12345678' },
      sykmeldingsperioder: [
        { fom: '2023-02-20', tom: '2023-03-03' },
        { fom: '2023-03-05', tom: '2023-03-06' }
      ],
      naturalytelser: [],
      flereArbeidsforhold: null
    };

    const result = InnsendingSchema.safeParse(data);

    expect(result.success).toBe(false);
    expect(result.error?.issues).toEqual([
      {
        code: 'custom',
        message: 'Du må velge 12 behandlingsdager i arbeidsgiverperioden.',
        path: ['agp', 'perioder']
      }
    ]);
  });
});
