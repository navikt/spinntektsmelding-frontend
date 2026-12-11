import { describe, it, expect } from 'vitest';
import { HovedskjemaSchema, createHovedskjemaSchema } from '../../schema/HovedskjemaSchema';

describe('HovedskjemaSchema', () => {
  describe('agp', () => {
    it('does not validate hidden period drafts', () => {
      const result = createHovedskjemaSchema(false, false).shape.agp.safeParse({
        perioder: [{ fom: '', tom: '' }]
      });
      expect(result.success).toBe(true);
    });

    it.each([
      [{ fom: '2026-01-01', tom: '2026-01-16' }],
      [
        { fom: '2026-01-01', tom: '2026-01-01' },
        { fom: '2026-01-17', tom: '2026-01-17' }
      ]
    ])('accepts the exact 16-day thresholds', (...perioder) => {
      expect(HovedskjemaSchema.shape.agp.safeParse({ perioder }).success).toBe(true);
    });

    it.each([
      {
        perioder: [{ fom: '2026-01-01', tom: '2026-01-17' }],
        message: 'Arbeidsgiverperioden kan ikke overstige 16 dager.'
      },
      {
        perioder: [
          { fom: '2026-01-01', tom: '2026-01-01' },
          { fom: '2026-01-18', tom: '2026-01-18' }
        ],
        message: 'Det kan ikke være opphold over 16 dager i arbeidsgiverperioden.'
      },
      {
        perioder: [
          { fom: '2026-01-01', tom: '2026-01-03' },
          { fom: '2026-01-03', tom: '2026-01-05' }
        ],
        message: 'Det kan ikke være overlappende perioder i arbeidsgiverperioden.'
      }
    ])('validates period arrays: $message', ({ perioder, message }) => {
      const result = HovedskjemaSchema.shape.agp.safeParse({ perioder });
      expect(result.success).toBe(false);
      expect(result.error?.issues).toContainEqual(expect.objectContaining({ path: ['perioder'], message }));
    });

    it.each([{ value: undefined }, { value: {} }, { value: { perioder: [] } }])(
      'should accept optional or empty periods: $value',
      ({ value }) => {
        expect(HovedskjemaSchema.shape.agp.safeParse(value).success).toBe(true);
      }
    );

    it('should preserve valid ISO periods', () => {
      const agp = { perioder: [{ fom: '2026-11-05', tom: '2026-11-05' }] };

      expect(HovedskjemaSchema.shape.agp.parse(agp)).toEqual(agp);
    });

    it.each([
      { fom: 'invalid', tom: '2026-11-05' },
      { fom: '2026-11-06', tom: '2026-11-05' }
    ])('should reject invalid periods: $fom to $tom', (periode) => {
      const result = HovedskjemaSchema.shape.agp.safeParse({ perioder: [periode] });

      expect(result.success).toBe(false);
      expect(result.error?.issues).toContainEqual(expect.objectContaining({ path: ['perioder', 0, 'fom'] }));
    });

    it('should reject invalid AGP values instead of accepting an empty object fallback', () => {
      const result = HovedskjemaSchema.shape.agp.safeParse({ erBehandlingsdager: 'Ja' });

      expect(result.success).toBe(false);
      expect(result.error?.issues).toContainEqual(expect.objectContaining({ path: ['erBehandlingsdager'] }));
    });
  });

  it('should pass validation when all fields are correct', () => {
    const schemaData = {
      bekreft_opplysninger: true,
      inntekt: {
        beloep: 1234.5,
        endringAarsaker: null,
        harBortfallAvNaturalytelser: false,
        naturalytelser: []
      },
      refusjon: {
        isEditing: false,
        beloepPerMaaned: 1234.5,
        harEndringer: 'Nei'
      },
      kreverRefusjon: 'Ja',
      avsenderTlf: '12345678'
    };
    const result = HovedskjemaSchema.safeParse(schemaData);
    expect(result.success).toBe(true);
    expect(result.error).toBeUndefined();
  });

  it('should fail validation when bekreft_opplysninger is false', () => {
    const schemaData = {
      bekreft_opplysninger: false,
      inntekt: {
        beloep: 1234.5,
        endringAarsaker: null
      },
      refusjon: {
        isEditing: false,
        beloepPerMaaned: 1234.5
      },
      avsenderTlf: '12345678'
    };
    const result = HovedskjemaSchema.safeParse(schemaData);
    expect(result.success).toBe(false);
    expect(result.error?.issues).toEqual([
      {
        code: 'invalid_value',
        values: [true],
        message: 'Du må bekrefte at opplysningene er riktige før du kan sende inn.',
        path: ['bekreft_opplysninger']
      },
      {
        code: 'invalid_type',
        expected: 'boolean',
        message: 'Invalid input: expected boolean, received undefined',
        path: ['inntekt', 'harBortfallAvNaturalytelser']
      }
    ]);
  });

  it('should fail validation when beloep is missing and opplysningstyper includes inntekt', () => {
    const schemaData = {
      bekreft_opplysninger: true,
      inntekt: {
        endringAarsaker: null,
        harBortfallAvNaturalytelser: false
      },
      opplysningstyper: ['inntekt'],
      refusjon: {
        isEditing: false,
        beloepPerMaaned: 1234.5,
        harEndringer: 'Nei'
      },
      kreverRefusjon: 'Ja',
      avsenderTlf: '12345678'
    };
    const result = HovedskjemaSchema.safeParse(schemaData);
    expect(result.success).toBe(false);
    expect(result.error?.issues).toContainEqual(
      expect.objectContaining({
        code: 'custom',
        message: 'Vennligst fyll inn beløpet for inntekt.',
        path: ['inntekt', 'beloep']
      })
    );
  });

  it('should pass validation when beloep is missing and opplysningstyper does not include inntekt', () => {
    const schemaData = {
      bekreft_opplysninger: true,
      refusjon: {
        isEditing: false,
        beloepPerMaaned: 1234.5,
        harEndringer: 'Nei'
      },
      kreverRefusjon: 'Ja',
      opplysningstyper: ['refusjon'],
      avsenderTlf: '12345678'
    };

    const result = HovedskjemaSchema.safeParse(schemaData);
    expect(result.success).toBe(true);
  });

  it('should fail validation when beloep is negative', () => {
    const schemaData = {
      bekreft_opplysninger: true,
      inntekt: {
        beloep: -100,
        endringAarsaker: null
      },
      refusjon: {
        isEditing: false,
        beloepPerMaaned: -100
      },
      avsenderTlf: '12345678'
    };
    const result = HovedskjemaSchema.safeParse(schemaData);
    expect(result.success).toBe(false);
  });

  it('should pass validation when inntekt is optional and not provided', () => {
    const schemaData = {
      bekreft_opplysninger: true,
      refusjon: {
        isEditing: false,
        beloepPerMaaned: 1234.5,
        harEndringer: 'Nei'
      },
      kreverRefusjon: 'Ja',
      avsenderTlf: '12345678'
    };
    const result = HovedskjemaSchema.safeParse(schemaData);
    expect(result.success).toBe(true);
  });

  it('should fail validation when two endringAarsaker are identical', () => {
    const schemaData = {
      bekreft_opplysninger: true,
      inntekt: {
        beloep: 100,
        harBortfallAvNaturalytelser: false,
        endringAarsaker: [{ aarsak: 'Bonus' }, { aarsak: 'Bonus' }]
      },
      refusjon: {
        isEditing: false,
        beloepPerMaaned: 100
      },
      avsenderTlf: '12345678'
    };
    const result = HovedskjemaSchema.safeParse(schemaData);
    expect(result.success).toBe(false);
  });

  it('should not fail validation when endringAarsaker is an empty array', () => {
    const schemaData = {
      bekreft_opplysninger: true,
      inntekt: {
        beloep: 100,
        harBortfallAvNaturalytelser: false,
        endringAarsaker: []
      },
      refusjon: {
        isEditing: false,
        beloepPerMaaned: 100,
        harEndringer: 'Nei'
      },
      kreverRefusjon: 'Ja',
      avsenderTlf: '12345678'
    };
    const status = HovedskjemaSchema.safeParse(schemaData);
    expect(status.error).toBeUndefined();
    expect(status.success).toBe(true);
  });

  it('should not fail validation when two endringAarsaker are not identical', () => {
    const schemaData = {
      bekreft_opplysninger: true,
      inntekt: {
        beloep: 100,
        harBortfallAvNaturalytelser: false,
        endringAarsaker: [{ aarsak: 'Bonus' }, { aarsak: 'Ferietrekk' }]
      },
      refusjon: {
        isEditing: false,
        beloepPerMaaned: 100,
        harEndringer: 'Nei'
      },
      kreverRefusjon: 'Ja',
      avsenderTlf: '12345678'
    };
    const status = HovedskjemaSchema.safeParse(schemaData);
    expect(status.error).toBeUndefined();
    expect(status.success).toBe(true);
  });

  it('should not fail validation when endringAarsaker is null', () => {
    const schemaData = {
      bekreft_opplysninger: true,
      inntekt: {
        beloep: 100,
        harBortfallAvNaturalytelser: false,
        endringAarsaker: null
      },
      refusjon: {
        isEditing: false,
        beloepPerMaaned: 100,
        harEndringer: 'Nei'
      },
      kreverRefusjon: 'Ja',
      avsenderTlf: '12345678'
    };
    const status = HovedskjemaSchema.safeParse(schemaData);
    expect(status.success).toBe(true);
  });

  it('should not fail validation when endringAarsaker is undefined', () => {
    const schemaData = {
      bekreft_opplysninger: true,
      inntekt: {
        beloep: 100,
        harBortfallAvNaturalytelser: false,
        endringAarsaker: undefined
      },
      refusjon: {
        isEditing: false,
        beloepPerMaaned: 100
      },
      avsenderTlf: '12345678'
    };
    const status = HovedskjemaSchema.safeParse(schemaData);
    expect(status.success).toBe(false);
    expect(status.error).toBeTruthy();
    expect(status.error?.issues).toEqual([
      {
        code: 'invalid_union',
        errors: [
          [
            {
              code: 'invalid_type',
              expected: 'array',
              message: 'Invalid input: expected array, received undefined',
              path: []
            }
          ],
          [
            {
              code: 'invalid_type',
              expected: 'null',
              message: 'Vennligst angi årsak til endringen.',
              path: []
            }
          ]
        ],
        message: 'Invalid input',
        path: ['inntekt', 'endringAarsaker']
      }
    ]);
  });

  it('should fail validation when the endringAarsaker object is empty.', () => {
    const schemaData = {
      bekreft_opplysninger: true,
      inntekt: {
        beloep: 100,
        harBortfallAvNaturalytelser: false,
        endringAarsaker: [{}]
      },
      refusjon: {
        isEditing: false,
        beloepPerMaaned: 100
      },
      avsenderTlf: '12345678'
    };
    const result = HovedskjemaSchema.safeParse(schemaData);
    expect(result.success).toBe(false);
    expect(result.error?.issues).toEqual([
      {
        code: 'invalid_union',
        errors: [
          [
            {
              code: 'invalid_union',
              discriminator: 'aarsak',
              errors: [],
              message: 'Vennligst angi årsak til endringen.',
              note: 'No matching discriminator',
              options: [
                'Bonus',
                'Feilregistrert',
                'Ferie',
                'Ferietrekk',
                'Nyansatt',
                'NyStilling',
                'NyStillingsprosent',
                'Permisjon',
                'Permittering',
                'Sykefravaer',
                'Tariffendring',
                'VarigLoennsendring',
                'SammeSomSist'
              ],
              path: [0, 'aarsak']
            }
          ],
          [
            {
              code: 'invalid_type',
              expected: 'null',
              message: 'Vennligst angi årsak til endringen.',
              path: []
            }
          ]
        ],
        message: 'Invalid input',
        path: ['inntekt', 'endringAarsaker']
      }
    ]);
  });

  it('should fail validation when the endringAarsaker aarsak is an empty string.', () => {
    const schemaData = {
      bekreft_opplysninger: true,
      inntekt: {
        beloep: 100,
        harBortfallAvNaturalytelser: false,
        endringAarsaker: [{ aarsak: '' }]
      },
      refusjon: {
        isEditing: false,
        beloepPerMaaned: 100
      },
      avsenderTlf: '12345678'
    };
    const result = HovedskjemaSchema.safeParse(schemaData);
    expect(result.success).toBe(false);
    expect(result.error?.issues).toEqual([
      {
        code: 'invalid_union',
        errors: [
          [
            {
              code: 'invalid_union',
              discriminator: 'aarsak',
              errors: [],
              message: 'Vennligst angi årsak til endringen.',
              note: 'No matching discriminator',
              options: [
                'Bonus',
                'Feilregistrert',
                'Ferie',
                'Ferietrekk',
                'Nyansatt',
                'NyStilling',
                'NyStillingsprosent',
                'Permisjon',
                'Permittering',
                'Sykefravaer',
                'Tariffendring',
                'VarigLoennsendring',
                'SammeSomSist'
              ],
              path: [0, 'aarsak']
            }
          ],
          [
            {
              code: 'invalid_type',
              expected: 'null',
              message: 'Vennligst angi årsak til endringen.',
              path: []
            }
          ]
        ],
        message: 'Invalid input',
        path: ['inntekt', 'endringAarsaker']
      }
    ]);
  });

  it('should fail validation when the endringAarsaker aarsak is undefined.', () => {
    const schemaData = {
      bekreft_opplysninger: true,
      inntekt: {
        beloep: 100,
        harBortfallAvNaturalytelser: false,
        endringAarsaker: [{ aarsak: undefined }]
      },
      refusjon: {
        isEditing: false,
        beloepPerMaaned: 100
      },
      avsenderTlf: '12345678'
    };
    const result = HovedskjemaSchema.safeParse(schemaData);
    expect(result.success).toBe(false);
    expect(result.error?.issues).toEqual([
      {
        code: 'invalid_union',
        errors: [
          [
            {
              code: 'invalid_union',
              discriminator: 'aarsak',
              errors: [],
              message: 'Vennligst angi årsak til endringen.',
              note: 'No matching discriminator',
              options: [
                'Bonus',
                'Feilregistrert',
                'Ferie',
                'Ferietrekk',
                'Nyansatt',
                'NyStilling',
                'NyStillingsprosent',
                'Permisjon',
                'Permittering',
                'Sykefravaer',
                'Tariffendring',
                'VarigLoennsendring',
                'SammeSomSist'
              ],
              path: [0, 'aarsak']
            }
          ],
          [
            {
              code: 'invalid_type',
              expected: 'null',
              message: 'Vennligst angi årsak til endringen.',
              path: []
            }
          ]
        ],
        message: 'Invalid input',
        path: ['inntekt', 'endringAarsaker']
      }
    ]);
  });

  it('should fail validation when refusjonsbeløpet is higher than inntekt', () => {
    const schemaData = {
      bekreft_opplysninger: true,
      inntekt: {
        beloep: 1000,
        harBortfallAvNaturalytelser: false,
        endringAarsaker: null
      },
      refusjon: {
        isEditing: false,
        beloepPerMaaned: 2000,
        harEndringer: 'Nei'
      },
      kreverRefusjon: 'Ja',
      avsenderTlf: '12345678',
      opplysningstyper: ['inntekt', 'refusjon']
    };
    const result = HovedskjemaSchema.safeParse(schemaData);
    expect(result.success).toBe(false);
    expect(result.error?.issues).toContainEqual(
      expect.objectContaining({
        code: 'custom',
        message: 'Refusjonsbeløpet kan ikke være høyere enn inntekten.',
        path: ['refusjon', 'beloepPerMaaned']
      })
    );
  });

  it('should pass validation when refusjonsbeløpet is higher than inntekt but kreverRefusjon is Nei', () => {
    const schemaData = {
      bekreft_opplysninger: true,
      inntekt: {
        beloep: 1000,
        harBortfallAvNaturalytelser: false,
        endringAarsaker: null
      },
      refusjon: {
        isEditing: false,
        beloepPerMaaned: 2000,
        harEndringer: 'Nei'
      },
      kreverRefusjon: 'Nei',
      avsenderTlf: '12345678',
      opplysningstyper: ['inntekt', 'refusjon']
    };
    const result = HovedskjemaSchema.safeParse(schemaData);
    expect(result.error).toBeUndefined();
    expect(result.success).toBe(true);
  });

  it('should pass validation when inntekt is 0 and refusjonsbeløpet is higher', () => {
    const schemaData = {
      bekreft_opplysninger: true,
      inntekt: {
        beloep: 0,
        harBortfallAvNaturalytelser: false,
        endringAarsaker: null
      },
      refusjon: {
        isEditing: false,
        beloepPerMaaned: 2000,
        harEndringer: 'Nei'
      },
      kreverRefusjon: 'Ja',
      avsenderTlf: '12345678'
    };
    const result = HovedskjemaSchema.safeParse(schemaData);
    expect(result.error).toBeUndefined();
    expect(result.success).toBe(true);
  });

  it('should pass validation when inntekt is 0 and refusjonsbeløpet is 0', () => {
    const schemaData = {
      bekreft_opplysninger: true,
      inntekt: {
        beloep: 0,
        harBortfallAvNaturalytelser: false,
        endringAarsaker: null
      },
      refusjon: {
        isEditing: false,
        beloepPerMaaned: 0,
        harEndringer: 'Nei'
      },
      kreverRefusjon: 'Ja',
      avsenderTlf: '12345678'
    };
    const result = HovedskjemaSchema.safeParse(schemaData);
    expect(result.error).toBeUndefined();
    expect(result.success).toBe(true);
  });

  it('should fail validation when harEndringer is Ja but no endringer provided', () => {
    const schemaData = {
      bekreft_opplysninger: true,
      inntekt: {
        beloep: 5000,
        harBortfallAvNaturalytelser: false,
        endringAarsaker: null
      },
      refusjon: {
        isEditing: false,
        beloepPerMaaned: 3000,
        harEndringer: 'Ja',
        endringer: []
      },
      kreverRefusjon: 'Ja',
      avsenderTlf: '12345678'
    };
    const result = HovedskjemaSchema.safeParse(schemaData);
    expect(result.success).toBe(false);
    expect(result.error?.issues).toContainEqual(
      expect.objectContaining({
        code: 'custom',
        message: 'Vennligst legg til minst én endring.',
        path: ['refusjon', 'endringer']
      })
    );
  });

  it('should fail validation when kreverRefusjon is Ja but harEndringer is not set', () => {
    const schemaData = {
      bekreft_opplysninger: true,
      inntekt: {
        beloep: 5000,
        harBortfallAvNaturalytelser: false,
        endringAarsaker: null
      },
      refusjon: {
        isEditing: false,
        beloepPerMaaned: 3000
      },
      kreverRefusjon: 'Ja',
      avsenderTlf: '12345678'
    };
    const result = HovedskjemaSchema.safeParse(schemaData);
    expect(result.success).toBe(false);
    expect(result.error?.issues).toContainEqual(
      expect.objectContaining({
        code: 'custom',
        message: 'Vennligst angi om det er endringer i refusjonsbeløpet i perioden.',
        path: ['refusjon', 'harEndringer']
      })
    );
  });

  it('should fail validation when fullLonn is not set and opplysningstyper includes arbeidsgiverperiode', () => {
    const schemaData = {
      bekreft_opplysninger: true,
      inntekt: {
        beloep: 5000,
        harBortfallAvNaturalytelser: false,
        endringAarsaker: null
      },
      refusjon: {
        isEditing: false,
        beloepPerMaaned: 3000,
        harEndringer: 'Nei'
      },
      kreverRefusjon: 'Ja',
      opplysningstyper: ['arbeidsgiverperiode'],
      avsenderTlf: '12345678'
    };
    const result = HovedskjemaSchema.safeParse(schemaData);
    expect(result.success).toBe(false);
    expect(result.error?.issues).toContainEqual(
      expect.objectContaining({
        code: 'custom',
        message: 'Velg om full lønn betales i arbeidsgiverperioden.',
        path: ['fullLonn']
      })
    );
  });

  it('should fail validation when fullLonn is Nei but beloep is missing', () => {
    const schemaData = {
      bekreft_opplysninger: true,
      inntekt: {
        beloep: 5000,
        harBortfallAvNaturalytelser: false,
        endringAarsaker: null
      },
      refusjon: {
        isEditing: false,
        beloepPerMaaned: 3000,
        harEndringer: 'Nei'
      },
      kreverRefusjon: 'Ja',
      fullLonn: 'Nei',
      agp: {
        redusertLoennIAgp: {
          begrunnelse: 'StreikEllerLockout'
        }
      },
      avsenderTlf: '12345678'
    };
    const result = HovedskjemaSchema.safeParse(schemaData);
    expect(result.success).toBe(false);
    expect(result.error?.issues).toContainEqual(
      expect.objectContaining({
        code: 'custom',
        message: 'Beløp utbetalt i arbeidsgiverperioden må fylles ut.',
        path: ['agp', 'redusertLoennIAgp', 'beloep']
      })
    );
  });

  it('should fail validation when fullLonn is Nei but begrunnelse is missing', () => {
    const schemaData = {
      bekreft_opplysninger: true,
      inntekt: {
        beloep: 5000,
        harBortfallAvNaturalytelser: false,
        endringAarsaker: null
      },
      refusjon: {
        isEditing: false,
        beloepPerMaaned: 3000,
        harEndringer: 'Nei'
      },
      kreverRefusjon: 'Ja',
      fullLonn: 'Nei',
      agp: {
        redusertLoennIAgp: {
          beloep: 1000
        }
      },
      avsenderTlf: '12345678'
    };
    const result = HovedskjemaSchema.safeParse(schemaData);
    expect(result.success).toBe(false);
    expect(result.error?.issues).toContainEqual(
      expect.objectContaining({
        code: 'custom',
        message: 'Begrunnelse for redusert utbetaling i arbeidsgiverperioden må fylles ut',
        path: ['agp', 'redusertLoennIAgp', 'begrunnelse']
      })
    );
  });

  it('should fail validation when fullLonn is Nei and beloep is higher than inntekt', () => {
    const schemaData = {
      bekreft_opplysninger: true,
      inntekt: {
        beloep: 1000,
        harBortfallAvNaturalytelser: false,
        endringAarsaker: null
      },
      refusjon: {
        isEditing: false,
        beloepPerMaaned: 500,
        harEndringer: 'Nei'
      },
      kreverRefusjon: 'Ja',
      fullLonn: 'Nei',
      agp: {
        redusertLoennIAgp: {
          beloep: 5000,
          begrunnelse: 'StreikEllerLockout'
        }
      },
      avsenderTlf: '12345678'
    };
    const result = HovedskjemaSchema.safeParse(schemaData);
    expect(result.success).toBe(false);
    expect(result.error?.issues).toContainEqual(
      expect.objectContaining({
        code: 'custom',
        message: 'Utbetalingen under arbeidsgiverperioden kan ikke være høyere enn beregnet månedslønn.',
        path: ['agp', 'redusertLoennIAgp', 'beloep']
      })
    );
  });

  it('should pass validation when fullLonn is Nei and all agp fields are correct', () => {
    const schemaData = {
      bekreft_opplysninger: true,
      inntekt: {
        beloep: 5000,
        harBortfallAvNaturalytelser: false,
        endringAarsaker: null
      },
      refusjon: {
        isEditing: false,
        beloepPerMaaned: 3000,
        harEndringer: 'Nei'
      },
      kreverRefusjon: 'Ja',
      fullLonn: 'Nei',
      agp: {
        redusertLoennIAgp: {
          beloep: 2000,
          begrunnelse: 'StreikEllerLockout'
        }
      },
      avsenderTlf: '12345678'
    };
    const result = HovedskjemaSchema.safeParse(schemaData);
    expect(result.success).toBe(true);
  });

  it('should pass validation when harEndringer is Ja and endringer are provided', () => {
    const schemaData = {
      bekreft_opplysninger: true,
      inntekt: {
        beloep: 5000,
        harBortfallAvNaturalytelser: false,
        endringAarsaker: null
      },
      refusjon: {
        isEditing: false,
        beloepPerMaaned: 3000,
        harEndringer: 'Ja',
        endringer: [{ beloep: 2000, startdato: new Date('2024-01-15') }]
      },
      kreverRefusjon: 'Ja',
      avsenderTlf: '12345678'
    };
    const result = HovedskjemaSchema.safeParse(schemaData);
    expect(result.error).toBeUndefined();
    expect(result.success).toBe(true);
  });

  it('should pass validation when fullLonn is Ja and opplysningstyper includes arbeidsgiverperiode', () => {
    const schemaData = {
      bekreft_opplysninger: true,
      inntekt: {
        beloep: 5000,
        harBortfallAvNaturalytelser: false,
        endringAarsaker: null
      },
      refusjon: {
        isEditing: false,
        beloepPerMaaned: 3000,
        harEndringer: 'Nei'
      },
      kreverRefusjon: 'Ja',
      fullLonn: 'Ja',
      opplysningstyper: ['arbeidsgiverperiode'],
      avsenderTlf: '12345678'
    };
    const result = HovedskjemaSchema.safeParse(schemaData);
    expect(result.success).toBe(true);
  });

  it('should fail validation when refusjon endringer has invalid beloep', () => {
    const schemaData = {
      bekreft_opplysninger: true,
      inntekt: {
        beloep: 5000,
        harBortfallAvNaturalytelser: false,
        endringAarsaker: null
      },
      refusjon: {
        isEditing: false,
        beloepPerMaaned: 3000,
        harEndringer: 'Ja',
        endringer: [{ beloep: -100, dato: new Date('2024-01-15') }]
      },
      kreverRefusjon: 'Ja',
      avsenderTlf: '12345678'
    };
    const result = HovedskjemaSchema.safeParse(schemaData);
    expect(result.success).toBe(false);
  });

  it('should fail validation when refusjon endringer has invalid dato', () => {
    const schemaData = {
      bekreft_opplysninger: true,
      inntekt: {
        beloep: 5000,
        harBortfallAvNaturalytelser: false,
        endringAarsaker: null
      },
      refusjon: {
        isEditing: false,
        beloepPerMaaned: 3000,
        harEndringer: 'Ja',
        endringer: [{ beloep: 2000, startdato: 'invalid-date' }]
      },
      kreverRefusjon: 'Ja',
      avsenderTlf: '12345678'
    };
    const result = HovedskjemaSchema.safeParse(schemaData);
    expect(result.success).toBe(false);
  });

  it('should fail validation when telefonnummer is invalid', () => {
    const schemaData = {
      bekreft_opplysninger: true,
      inntekt: {
        beloep: 5000,
        harBortfallAvNaturalytelser: false,
        endringAarsaker: null
      },
      refusjon: {
        isEditing: false,
        beloepPerMaaned: 3000,
        harEndringer: 'Nei'
      },
      kreverRefusjon: 'Ja',
      avsenderTlf: '123'
    };
    const result = HovedskjemaSchema.safeParse(schemaData);
    expect(result.success).toBe(false);
  });

  it('should pass validation with naturalytelser', () => {
    const schemaData = {
      bekreft_opplysninger: true,
      inntekt: {
        beloep: 5000,
        harBortfallAvNaturalytelser: true,
        endringAarsaker: null,
        naturalytelser: [
          {
            naturalytelse: 'BIL',
            verdiBeloep: 500,
            sluttdato: new Date('2024-01-15')
          }
        ]
      },
      refusjon: {
        isEditing: false,
        beloepPerMaaned: 3000,
        harEndringer: 'Nei'
      },
      kreverRefusjon: 'Ja',
      avsenderTlf: '12345678'
    };
    const result = HovedskjemaSchema.safeParse(schemaData);
    expect(result.success).toBe(true);
  });

  it('should pass validation with kreverRefusjon Nei', () => {
    const schemaData = {
      bekreft_opplysninger: true,
      inntekt: {
        beloep: 5000,
        harBortfallAvNaturalytelser: false,
        endringAarsaker: null
      },
      refusjon: {
        isEditing: false,
        beloepPerMaaned: 0
      },
      kreverRefusjon: 'Nei',
      avsenderTlf: '12345678'
    };
    const result = HovedskjemaSchema.safeParse(schemaData);
    expect(result.success).toBe(true);
  });

  it('should fail validation when harLikLoenn is missing and Faisu validation is enabled', () => {
    const schemaData = {
      bekreft_opplysninger: true,
      inntekt: {
        beloep: 5000,
        harBortfallAvNaturalytelser: false,
        endringAarsaker: null
      },
      refusjon: {
        isEditing: false,
        beloepPerMaaned: 3000,
        harEndringer: 'Nei'
      },
      kreverRefusjon: 'Ja',
      fullLonn: 'Ja',
      avsenderTlf: '12345678',
      flereArbeidsforhold: {}
    };

    const result = HovedskjemaSchema.safeParse(schemaData);
    expect(result.success).toBe(false);
    expect(result.error?.issues).toContainEqual(
      expect.objectContaining({
        code: 'custom',
        message: 'Vennligst svar på om den ansatte har lik eller tilnærmet lik lønn i arbeidsforholdene.',
        path: ['flereArbeidsforhold', 'harLikLoenn']
      })
    );
  });

  it('should fail validation when no arbeidsforhold is selected in Faisu', () => {
    const schemaData = {
      bekreft_opplysninger: true,
      inntekt: {
        beloep: 5000,
        harBortfallAvNaturalytelser: false,
        endringAarsaker: null
      },
      refusjon: {
        isEditing: false,
        beloepPerMaaned: 3000,
        harEndringer: 'Nei'
      },
      kreverRefusjon: 'Ja',
      fullLonn: 'Ja',
      avsenderTlf: '12345678',
      flereArbeidsforhold: {
        harLikLoenn: 'Nei',
        erSykmeldtFraAlle: 'Nei',
        arbeidsforhold: [
          {
            inntekt: 2500,
            stillingsprosent: 100,
            inkludertISykefravaer: false,
            yrkesbeskrivelse: 'Utvikler'
          },
          {
            inntekt: 2500,
            stillingsprosent: 100,
            inkludertISykefravaer: false,
            yrkesbeskrivelse: 'Designer'
          }
        ]
      }
    };

    const result = HovedskjemaSchema.safeParse(schemaData);
    expect(result.success).toBe(false);
    expect(result.error?.issues).toContainEqual(
      expect.objectContaining({
        code: 'custom',
        message: 'Vennligst velg minst ett arbeidsforhold.',
        path: ['flereArbeidsforhold', 'arbeidsforhold']
      })
    );
  });

  it('should fail validation when sum of arbeidsforhold inntekt differs from beregnet inntekt in Faisu', () => {
    const schemaData = {
      bekreft_opplysninger: true,
      inntekt: {
        beloep: 5000,
        harBortfallAvNaturalytelser: false,
        endringAarsaker: null
      },
      refusjon: {
        isEditing: false,
        beloepPerMaaned: 3000,
        harEndringer: 'Nei'
      },
      kreverRefusjon: 'Ja',
      fullLonn: 'Ja',
      avsenderTlf: '12345678',
      flereArbeidsforhold: {
        harLikLoenn: 'Nei',
        erSykmeldtFraAlle: 'Nei',
        arbeidsforhold: [
          {
            inntekt: 2000,
            stillingsprosent: 100,
            inkludertISykefravaer: true,
            yrkesbeskrivelse: 'Utvikler'
          },
          {
            inntekt: 500,
            stillingsprosent: 100,
            inkludertISykefravaer: false,
            yrkesbeskrivelse: 'Designer'
          }
        ]
      }
    };

    const result = HovedskjemaSchema.safeParse(schemaData);
    expect(result.success).toBe(false);
    expect(result.error?.issues).toContainEqual(
      expect.objectContaining({
        code: 'custom',
        message: 'Summen av månedslønn i arbeidsforholdene må være lik beregnet månedslønn.',
        path: ['flereArbeidsforhold', 'arbeidsforhold']
      })
    );
  });

  it('should skip Faisu validation when createHovedskjemaSchema is used with false', () => {
    const schemaWithoutFaisuValidation = createHovedskjemaSchema(false);

    const schemaData = {
      bekreft_opplysninger: true,
      inntekt: {
        beloep: 5000,
        harBortfallAvNaturalytelser: false,
        endringAarsaker: null
      },
      refusjon: {
        isEditing: false,
        beloepPerMaaned: 3000,
        harEndringer: 'Nei'
      },
      kreverRefusjon: 'Ja',
      fullLonn: 'Ja',
      avsenderTlf: '12345678',
      flereArbeidsforhold: {
        arbeidsforhold: []
      }
    };

    const result = schemaWithoutFaisuValidation.safeParse(schemaData);
    expect(result.success).toBe(true);
  });
});
