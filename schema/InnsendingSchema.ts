import { z } from 'zod';

import { ApiEndringAarsakSchema } from './ApiEndringAarsakSchema';
import { ArbeidsgiverperioderSchema, beregnTotaltAntallDager } from './ArbeidsgiverperioderSchema';
import { RefusjonEndringSchema } from './ApiRefusjonEndringSchema';
import { BegrunnelseRedusertLoennIAgp } from './BegrunnelseRedusertLoennIAgpSchema';
import { ApiNaturalytelserSchema } from './ApiNaturalytelserSchema';
import { isBefore } from 'date-fns';
import { SelvbestemtTypeConst } from './konstanter/selvbestemtType';

function perioderErUnder16dagerTotalt(perioder: Array<{ fom: string; tom: string }>): boolean {
  const totaltAntallDager = perioder.reduce((current: number, periode: { fom: string; tom: string }) => {
    return beregnTotaltAntallDager(periode.fom, periode.tom) + current;
  }, 0);

  if (totaltAntallDager < 16) {
    return true;
  }
  return false;
}

function perioderEr12Dager(perioder: Array<{ fom: string; tom: string }>): boolean {
  const totaltAntallDager = perioder.reduce((current: number, periode: { fom: string; tom: string }) => {
    return beregnTotaltAntallDager(periode.fom, periode.tom) + current;
  }, 0);

  if (totaltAntallDager === 12) {
    return true;
  }
  return false;
}

function perioderErSannsynligvisBehandlingsdager(perioder: Array<{ fom: string; tom: string }>): boolean {
  if (!perioderEr12Dager(perioder)) return false;
  const erEnkeltdager = perioder.every((periode) => {
    const totaltAntallDager = beregnTotaltAntallDager(periode.fom, periode.tom);
    return totaltAntallDager === 1;
  });

  return erEnkeltdager;
}

export const InnsendingSchema = z.object({
  agp: z
    .object({
      perioder: ArbeidsgiverperioderSchema,
      redusertLoennIAgp: z
        .nullable(
          z.object({
            beloep: z
              .number({
                error: (issue) =>
                  issue.input === undefined ? 'Beløp utbetalt under arbeidsgiverperioden mangler.' : undefined
              })
              .min(0, 'Beløp utbetalt under arbeidsgiverperioden kan ikke være negativt.'),
            begrunnelse: z.enum(BegrunnelseRedusertLoennIAgp, {
              error: (issue) =>
                issue.input === undefined
                  ? 'Vennligst velg en årsak til redusert lønn i arbeidsgiverperioden.'
                  : undefined
            })
          })
        )
        .optional(),
      erBehandlingsdager: z.boolean().optional()
    })
    .nullable()
    .superRefine((val, ctx) => {
      if (!val) {
        return;
      }

      if (
        perioderErUnder16dagerTotalt(val.perioder) &&
        val.redusertLoennIAgp?.beloep === undefined &&
        val.redusertLoennIAgp?.begrunnelse !== undefined
      ) {
        ctx.issues.push({
          code: 'custom',
          message: 'Beløp utbetalt i arbeidsgiverperioden må fylles ut.',
          path: ['redusertLoennIAgp', 'beloep'],
          input: ''
        });
        return;
      }

      if (
        perioderErUnder16dagerTotalt(val.perioder) &&
        val.redusertLoennIAgp?.beloep !== undefined &&
        val.redusertLoennIAgp?.begrunnelse === undefined
      ) {
        ctx.issues.push({
          code: 'custom',
          message: 'Angi årsak til forkortet arbeidsgiverperiode...',
          path: ['redusertLoennIAgp', 'begrunnelse'],
          input: ''
        });
        return;
      }

      if (perioderErSannsynligvisBehandlingsdager(val.perioder) && val.perioder.length !== 12) {
        ctx.issues.push({
          code: 'custom',
          message: 'Arbeidsgiverperioden må bestå av 12 behandlingsdager.',
          path: ['perioder'],
          input: ''
        });
        return;
      }
      if (
        perioderErUnder16dagerTotalt(val.perioder) &&
        !val.redusertLoennIAgp?.begrunnelse &&
        !perioderErSannsynligvisBehandlingsdager(val.perioder)
      ) {
        if (val.erBehandlingsdager) {
          ctx.issues.push({
            code: 'custom',
            message: 'Du må velge 12 behandlingsdager i arbeidsgiverperioden.',
            path: ['perioder'],
            input: ''
          });
        } else {
          ctx.issues.push({
            code: 'custom',
            message: 'Angi årsak til forkortet arbeidsgiverperiode.',
            path: ['redusertLoennIAgp', 'begrunnelse'],
            input: ''
          });
        }
        return;
      }

      if (
        val.redusertLoennIAgp &&
        perioderErUnder16dagerTotalt(val.perioder) &&
        !(val.redusertLoennIAgp?.beloep !== undefined && val.redusertLoennIAgp?.begrunnelse)
      ) {
        ctx.issues.push({
          code: 'custom',
          message: 'Angi en årsak og beløp for redusert lønn i arbeidsgiverperioden.',
          path: ['redusertLoennIAgp', 'beloep'],
          input: ''
        });
      }
    }),
  inntekt: z.nullable(
    z.object({
      beloep: z
        .number({
          error: (issue) => (issue.input === undefined ? 'Vennligst angi månedsinntekt' : undefined)
        })
        .min(0, 'Månedsinntekt må være større enn eller lik 0'),
      inntektsdato: z.string({
        error: (issue) => (issue.input === undefined ? 'Bestemmende fraværsdag mangler' : undefined)
      }),
      endringAarsaker: z.array(ApiEndringAarsakSchema).nullable()
    })
  ),
  refusjon: z.nullable(
    z.object({
      beloepPerMaaned: z
        .number({ error: 'Vennligst angi hvor mye som refunderes per måned' })
        .min(0, 'Refusjonsbeløpet må være større enn eller lik 0'),
      endringer: z.array(RefusjonEndringSchema).nullable()
    })
  ),
  naturalytelser: ApiNaturalytelserSchema,
  erBehandlingsdager: z.boolean().optional(),
  flereArbeidsforhold: z
    .object({
      harLikLoenn: z.boolean(),
      erSykmeldtFraAlle: z.boolean(),
      arbeidsforhold: z.array(
        z.object({
          inntekt: z
            .number({
              error: (issue) => (issue.input === undefined ? 'Vennligst oppgi spesifisert månedslønn.' : undefined)
            })
            .min(0, 'Månedslønn må være større enn eller lik 0.')
            .optional(),
          stillingsprosent: z
            .number({
              error: (issue) =>
                issue.input === undefined ? 'Vennligst oppgi spesifisert stillingsprosent.' : undefined
            })
            .min(0, 'Stillingsprosent må være større enn eller lik 0.')
            .optional(),
          yrkesbeskrivelse: z.string().optional(),
          inkludertISykefravaer: z.boolean().optional()
        })
      )
    })
    .or(z.null())
    .optional(),
  selvbestemtSituasjon: z.enum(SelvbestemtTypeConst).or(z.null()).optional()
});

type TInnsendingSchema = z.infer<typeof InnsendingSchema>;
type InnsendingTilValidering = Omit<TInnsendingSchema, 'refusjon'> & {
  refusjon: Omit<NonNullable<TInnsendingSchema['refusjon']>, 'sluttdato'> | null;
};

export function superRefineInnsending(val: InnsendingTilValidering, ctx: z.RefinementCtx) {
  if (
    val.inntekt?.beloep &&
    val.refusjon?.beloepPerMaaned &&
    val.inntekt?.beloep < val.refusjon?.beloepPerMaaned &&
    val.inntekt?.beloep !== 0
  ) {
    ctx.issues.push({
      code: 'custom',
      message: 'Refusjonsbeløpet kan ikke være høyere enn inntekten.',
      path: ['refusjon', 'beloepPerMaaned'],
      input: ''
    });
  }

  if ((val.inntekt?.beloep ?? 0) < (val.agp?.redusertLoennIAgp?.beloep ?? 0) && (val.inntekt?.beloep ?? 0) !== 0) {
    ctx.issues.push({
      code: 'custom',
      message: 'Utbetalingen under arbeidsgiverperioden kan ikke være høyere enn beregnet månedslønn.',
      path: ['agp', 'redusertLoennIAgp', 'beloep'],
      input: ''
    });
  }

  if ((val.inntekt?.beloep ?? 0) >= 1000000) {
    ctx.issues.push({
      code: 'custom',
      message: 'Inntekten kan ikke være 1 million eller over.',
      path: ['inntekt', 'beloep'],
      input: ''
    });
  }

  if (val.refusjon) {
    const agpSluttdato = val.agp?.perioder?.[val.agp.perioder.length - 1]?.tom ?? undefined;
    val?.refusjon?.endringer?.forEach((endring, index) => {
      if (endring.beloep > (val.inntekt?.beloep ?? endring.beloep) && (val.inntekt?.beloep ?? 0) !== 0) {
        ctx.issues.push({
          code: 'custom',
          message: 'Refusjon kan ikke være høyere enn beregnet månedslønn.',
          path: ['refusjon', 'endringer', index, 'beloep'],
          input: ''
        });
      }

      if (isBefore(endring.startdato, agpSluttdato ?? '')) {
        ctx.issues.push({
          code: 'custom',
          message: 'Startdato for refusjonsendringer må være etter arbeidsgiverperioden.',
          path: ['refusjon', 'endringer', index, 'startdato'],
          input: ''
        });
      }

      if (isBefore(endring.startdato, val.inntekt?.inntektsdato ?? '')) {
        ctx.issues.push({
          code: 'custom',
          message: 'Startdato for refusjonsendringer må være etter dato for rapportert inntekt.',
          path: ['refusjon', 'endringer', index, 'startdato'],
          input: ''
        });
      }
    });
  }
}
