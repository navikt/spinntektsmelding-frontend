import { describe, it, expect } from 'vitest';
import {
  SelvbestemtInntektsmeldingSchema,
  SelvbestemtKvitteringSchema
} from '../../schema/SelvbestemtKvitteringSchema';
import testFnr from '../../mockdata/testFnr';
import testOrganisasjoner from '../../mockdata/testOrganisasjoner';
import { SelvbestemtTypeConst } from '../../schema/konstanter/selvbestemtType';

// import { SelvbestemtKvitteringSchema, SelvbestemtInntektsmeldingSchema } from './SelvbestemtKvitteringSchema';

describe('SelvbestemtKvitteringSchema', () => {
  const validSelvbestemtInntektsmelding = {
    id: '123e4567-e89b-12d3-a456-426614174000',
    type: {
      type: SelvbestemtTypeConst.MedArbeidsforhold,
      id: '123e4567-e89b-12d3-a456-426614174001'
    },
    sykmeldt: {
      fnr: testFnr.GyldigeFraDolly.TestPerson1,
      navn: 'Test Person'
    },
    avsender: {
      orgnr: testOrganisasjoner[0].organizationNumber,
      orgNavn: 'Test Org',
      navn: 'Test Avsender',
      tlf: '12345678'
    },
    sykmeldingsperioder: [
      {
        fom: '2024-01-01',
        tom: '2024-01-15'
      }
    ],
    agp: {
      perioder: [{ fom: '2024-01-01', tom: '2024-01-16' }],
      redusertLoennIAgp: null
    },
    inntekt: {
      beloep: 50000,
      inntektsdato: '2024-01-01',
      endringAarsaker: []
    },
    refusjon: {
      beloepPerMaaned: 50000,
      endringer: []
    },
    naturalytelser: [],
    aarsakInnsending: 'Ny',
    mottatt: '2024-01-15T10:00:00+01:00'
  };

  describe('SelvbestemtInntektsmeldingSchema', () => {
    it.each(Object.values(SelvbestemtTypeConst))('should accept selvbestemt type %s', (type) => {
      const valid = {
        ...validSelvbestemtInntektsmelding,
        type: { ...validSelvbestemtInntektsmelding.type, type }
      };

      expect(SelvbestemtInntektsmeldingSchema.safeParse(valid).success).toBe(true);
    });

    it('should reject an unknown selvbestemt type', () => {
      const invalid = {
        ...validSelvbestemtInntektsmelding,
        type: { ...validSelvbestemtInntektsmelding.type, type: 'UkjentType' }
      };

      const result = SelvbestemtInntektsmeldingSchema.safeParse(invalid);

      expect(result.success).toBe(false);
      expect(result.error?.issues[0].path).toEqual(['type', 'type']);
    });

    it('should validate a valid inntektsmelding', () => {
      const result = SelvbestemtInntektsmeldingSchema.safeParse(validSelvbestemtInntektsmelding);
      expect(result.error).toBeUndefined();
      expect(result.success).toBe(true);
    });

    it('accepts a legacy Selvbestemt receipt and preserves the vedtaksperiodeId', () => {
      const vedtaksperiodeId = '123e4567-e89b-12d3-a456-426614174002';
      const result = SelvbestemtInntektsmeldingSchema.parse({
        ...validSelvbestemtInntektsmelding,
        type: { ...validSelvbestemtInntektsmelding.type, type: 'Selvbestemt' },
        vedtaksperiodeId
      });

      expect(result.type.type).toBe('Selvbestemt');
      expect(result.vedtaksperiodeId).toBe(vedtaksperiodeId);
    });

    it('rejects an invalid vedtaksperiodeId when present', () => {
      const result = SelvbestemtInntektsmeldingSchema.safeParse({
        ...validSelvbestemtInntektsmelding,
        vedtaksperiodeId: 'invalid-uuid'
      });

      expect(result.error?.issues[0]?.path).toEqual(['vedtaksperiodeId']);
    });

    it('ignores legacy naturalytelser nested under inntekt', () => {
      const result = SelvbestemtInntektsmeldingSchema.parse({
        ...validSelvbestemtInntektsmelding,
        inntekt: { ...validSelvbestemtInntektsmelding.inntekt, naturalytelser: [] }
      });

      expect(result.inntekt).not.toHaveProperty('naturalytelser');
    });

    it('should ignore legacy refusjon sluttdato and preserve explicit zero-amount changes', () => {
      const endringer = [{ startdato: '2024-02-01', beloep: 0 }];
      const result = SelvbestemtInntektsmeldingSchema.parse({
        ...validSelvbestemtInntektsmelding,
        refusjon: {
          beloepPerMaaned: 50000,
          endringer,
          sluttdato: '2024-01-31'
        }
      });

      expect(result.refusjon).toEqual({ beloepPerMaaned: 50000, endringer });
    });

    it('should reject invalid uuid for id', () => {
      const invalid = { ...validSelvbestemtInntektsmelding, id: 'invalid-uuid' };
      const result = SelvbestemtInntektsmeldingSchema.safeParse(invalid);
      expect(result.success).toBe(false);
    });

    it('should reject invalid aarsakInnsending', () => {
      const invalid = { ...validSelvbestemtInntektsmelding, aarsakInnsending: 'Invalid' };
      const result = SelvbestemtInntektsmeldingSchema.safeParse(invalid);
      expect(result.success).toBe(false);
    });

    it('should accept Endring as aarsakInnsending', () => {
      const valid = { ...validSelvbestemtInntektsmelding, aarsakInnsending: 'Endring' };
      const result = SelvbestemtInntektsmeldingSchema.safeParse(valid);
      expect(result.success).toBe(true);
    });

    it('should accept null for agp', () => {
      const valid = { ...validSelvbestemtInntektsmelding, agp: null };
      const result = SelvbestemtInntektsmeldingSchema.safeParse(valid);
      expect(result.success).toBe(true);
    });

    it('ignores legacy egenmeldinger nested under agp', () => {
      const { agp } = validSelvbestemtInntektsmelding;
      const result = SelvbestemtInntektsmeldingSchema.parse({
        ...validSelvbestemtInntektsmelding,
        agp: { ...agp, egenmeldinger: [{ fom: '2023-12-30', tom: '2023-12-31' }] }
      });

      expect(result.agp).toEqual(agp);
    });

    it('should accept null for refusjon', () => {
      const valid = { ...validSelvbestemtInntektsmelding, refusjon: null };
      const result = SelvbestemtInntektsmeldingSchema.safeParse(valid);
      expect(result.success).toBe(true);
    });

    it('should reject invalid datetime format for mottatt', () => {
      const invalid = { ...validSelvbestemtInntektsmelding, mottatt: '2024-01-15' };
      const result = SelvbestemtInntektsmeldingSchema.safeParse(invalid);
      expect(result.success).toBe(false);
    });

    it('should validate inntekt with required fields', () => {
      const invalidInntekt = {
        ...validSelvbestemtInntektsmelding,
        inntekt: {
          beloep: 50000
          // missing inntektsdato, endringAarsaker
        }
      };
      const result = SelvbestemtInntektsmeldingSchema.safeParse(invalidInntekt);
      expect(result.success).toBe(false);
    });

    it('should validate agp with redusertLoennIAgp', () => {
      const withRedusertLoenn = {
        ...validSelvbestemtInntektsmelding,
        agp: {
          perioder: [{ fom: '2024-01-01', tom: '2024-01-16' }],
          redusertLoennIAgp: {
            beloep: 10000,
            begrunnelse: 'ArbeidOpphoert'
          }
        }
      };
      const result = SelvbestemtInntektsmeldingSchema.safeParse(withRedusertLoenn);
      expect(result.success).toBe(true);
    });

    it('should reject an unknown redusertLoennIAgp begrunnelse', () => {
      const invalid = {
        ...validSelvbestemtInntektsmelding,
        agp: {
          perioder: [{ fom: '2024-01-01', tom: '2024-01-16' }],
          redusertLoennIAgp: {
            beloep: 10000,
            begrunnelse: 'UkjentBegrunnelse'
          }
        }
      };
      const result = SelvbestemtInntektsmeldingSchema.safeParse(invalid);
      expect(result.success).toBe(false);
    });

    it('should reject redusertLoennIAgp with negative beloep', () => {
      const invalid = {
        ...validSelvbestemtInntektsmelding,
        agp: {
          perioder: [{ fom: '2024-01-01', tom: '2024-01-16' }],
          redusertLoennIAgp: {
            beloep: -100,
            begrunnelse: 'ArbeidOpphoert'
          }
        }
      };
      const result = SelvbestemtInntektsmeldingSchema.safeParse(invalid);
      expect(result.success).toBe(false);
    });

    it('should reject redusertLoennIAgp with empty begrunnelse', () => {
      const invalid = {
        ...validSelvbestemtInntektsmelding,
        agp: {
          perioder: [{ fom: '2024-01-01', tom: '2024-01-16' }],
          redusertLoennIAgp: {
            beloep: 10000,
            begrunnelse: ''
          }
        }
      };
      const result = SelvbestemtInntektsmeldingSchema.safeParse(invalid);
      expect(result.success).toBe(false);
    });
  });

  describe('SelvbestemtKvitteringSchema', () => {
    it('should validate a valid kvittering', () => {
      const validKvittering = {
        selvbestemtInntektsmelding: validSelvbestemtInntektsmelding
      };
      const result = SelvbestemtKvitteringSchema.safeParse(validKvittering);
      expect(result.success).toBe(true);
    });

    it('accepts a receipt without nested naturalytelser and egenmeldinger and preserves selvbestemtSituasjon', () => {
      const { agp, inntekt, type } = validSelvbestemtInntektsmelding;
      const kvittering = {
        ...validSelvbestemtInntektsmelding,
        type: {
          ...type,
          type: SelvbestemtTypeConst.UtenArbeidsforhold,
          selvbestemtSituasjon: SelvbestemtTypeConst.UtmeldtAaRegisteret
        },
        agp: { perioder: agp.perioder, redusertLoennIAgp: null },
        inntekt: {
          beloep: inntekt.beloep,
          inntektsdato: inntekt.inntektsdato,
          endringAarsaker: [{ aarsak: 'Feilregistrert' }]
        }
      };

      expect(SelvbestemtKvitteringSchema.parse({ selvbestemtInntektsmelding: kvittering })).toEqual({
        selvbestemtInntektsmelding: kvittering
      });
    });

    it('should reject kvittering without selvbestemtInntektsmelding', () => {
      const invalid = {};
      const result = SelvbestemtKvitteringSchema.safeParse(invalid);
      expect(result.success).toBe(false);
    });

    it('should reject kvittering with invalid selvbestemtInntektsmelding', () => {
      const invalid = {
        selvbestemtInntektsmelding: { id: 'invalid' }
      };
      const result = SelvbestemtKvitteringSchema.safeParse(invalid);
      expect(result.success).toBe(false);
    });
  });
});
