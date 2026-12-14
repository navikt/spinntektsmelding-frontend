import { z } from 'zod';
import { ApiPeriode, ApiPeriodeSchema } from './ApiPeriodeSchema';

export function beregnTotaltAntallDager(fom: string, tom: string): number {
  return Math.ceil((new Date(tom).getTime() - new Date(fom).getTime()) / (1000 * 60 * 60 * 24)) + 1;
}

function langtGapIPerioder(perioder: ApiPeriode[]): boolean {
  const sorterte = [...perioder].sort((a, b) => new Date(a.fom).getTime() - new Date(b.fom).getTime());
  return sorterte.some(
    (periode, index) =>
      index > 0 && new Date(periode.fom).getTime() - new Date(sorterte[index - 1].tom).getTime() > 16 * 86400000
  );
}

function perioderHarOverlapp(perioder: ApiPeriode[]): boolean {
  return perioder.some((periode, index) =>
    perioder
      .slice(index + 1)
      .some((andre) => new Date(periode.fom) <= new Date(andre.tom) && new Date(periode.tom) >= new Date(andre.fom))
  );
}

export const ArbeidsgiverperioderSchema = z.array(ApiPeriodeSchema).superRefine((perioder, ctx) => {
  if (langtGapIPerioder(perioder)) {
    ctx.addIssue({ code: 'custom', message: 'Det kan ikke være opphold over 16 dager i arbeidsgiverperioden.' });
  }
  if (perioderHarOverlapp(perioder)) {
    ctx.addIssue({ code: 'custom', message: 'Det kan ikke være overlappende perioder i arbeidsgiverperioden.' });
  }
  if (perioder.reduce((sum, periode) => sum + beregnTotaltAntallDager(periode.fom, periode.tom), 0) > 16) {
    ctx.addIssue({ code: 'custom', message: 'Arbeidsgiverperioden kan ikke overstige 16 dager.' });
  }
});
