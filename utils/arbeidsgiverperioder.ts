import { isValid } from 'date-fns';
import { ApiPeriode } from '../schema/ApiPeriodeSchema';
import { Periode } from '../state/state';
import formatIsoDate from './formatIsoDate';
import parseIsoDate from './parseIsoDate';

export function tilSkjemaperioder(perioder: Periode[] | undefined): ApiPeriode[] {
  return (perioder ?? []).map((periode) => ({
    fom: formatIsoDate(periode.fom) ?? '',
    tom: formatIsoDate(periode.tom) ?? ''
  }));
}

export function tilDatoperioder(perioder: ApiPeriode[] | undefined): Periode[] {
  return (perioder ?? []).map((periode, index) => {
    const fom = periode.fom ? parseIsoDate(periode.fom) : undefined;
    const tom = periode.tom ? parseIsoDate(periode.tom) : undefined;
    return {
      id: String(index),
      fom: isValid(fom) ? fom : undefined,
      tom: isValid(tom) ? tom : undefined
    };
  });
}
