import { StateCreator } from 'zustand';
import { produce } from 'immer';
import { CompleteState } from './useBoundStore';
import { Periode } from './state';
import { nanoid } from 'nanoid';
import parseIsoDate from '../utils/parseIsoDate';
import finnArbeidsgiverperiode from '../utils/finnArbeidsgiverperiode';
import { slettFeilmeldingFraState } from './useFeilmeldingerStore';
import { TDateISODate } from '../schema/ForespurtDataSchema';
import finnBestemmendeFravaersdag from '../utils/finnBestemmendeFravaersdag';
import { finnAktuelleInntekter } from './useBruttoinntektStore';
import { ApiPeriodeSchema } from '../schema/ApiPeriodeSchema';
import { z } from 'zod';

type ApiPeriodeSchema = z.infer<typeof ApiPeriodeSchema>;

export interface ArbeidsgiverperiodeState {
  bestemmendeFravaersdag?: Date;
  skjaeringstidspunkt?: Date;
  foreslaattBestemmendeFravaersdag?: Date;
  arbeidsgiverperioder?: Array<Periode>;
  endringsbegrunnelse?: string;
  endretArbeidsgiverperiode: boolean;
  opprinneligArbeidsgiverperioder?: Array<Periode>;
  arbeidsgiverperiodeDisabled: boolean;
  arbeidsgiverperiodeKort: boolean;
  mottattBestemmendeFravaersdag?: TDateISODate;
  mottattEksternInntektsdato?: TDateISODate;
  setArbeidsgiverperioder: (arbeidsgiverperioder: Array<Periode> | undefined) => void;
  initArbeidsgiverperioder: (arbeidsgiverperioder: Array<ApiPeriodeSchema> | undefined) => void;
  rekalkulerInntektFraArbeidsgiverperioder: (perioder: Periode[]) => void;
  setEndreArbeidsgiverperiode: (endre: boolean) => void;
  tilbakestillArbeidsgiverperiode: () => void;
  slettAlleArbeidsgiverperioder: () => void;
  setArbeidsgiverperiodeDisabled: (disabled: boolean) => void;
  setArbeidsgiverperiodeKort: (disabled: boolean) => void;
  setForeslaattBestemmendeFravaersdag: (bestemmendeFravaersdag: Date | undefined) => void;
  arbeidsgiverKanFlytteSkjæringstidspunkt: () => boolean;
  setSkjaeringstidspunkt: (skjaeringstidspunkt: TDateISODate | Date | null | undefined) => void;
  setMottattBestemmendeFravaersdag: (bestemmendeFravaersdag: TDateISODate) => void;
  setMottattEksternInntektsdato: (bestemmendeFravaersdag: TDateISODate | null) => void;
  harArbeidsgiverperiodenBlittEndret: () => void;
}

const useArbeidsgiverperioderStore: StateCreator<CompleteState, [], [], ArbeidsgiverperiodeState> = (set, get) => {
  return {
    foreslaattBestemmendeFravaersdag: undefined,
    arbeidsgiverperiodeDisabled: false,
    bestemmendeFravaersdag: undefined,
    arbeidsgiverperioder: undefined,
    endretArbeidsgiverperiode: false,
    arbeidsgiverperiodeKort: false,
    setArbeidsgiverperioder: (arbeidsgiverperioder) => {
      if (get().arbeidsgiverperiodeDisabled) {
        console.warn('Arbeidsgiverperioder er deaktivert.');
        return;
      }
      set(
        produce((state) => {
          state.arbeidsgiverperioder = arbeidsgiverperioder;

          return state;
        })
      );
    },
    initArbeidsgiverperioder: (arbeidsgiverperioder) =>
      set(
        produce((state) => {
          const perioder =
            arbeidsgiverperioder && arbeidsgiverperioder.length > 0
              ? arbeidsgiverperioder.map((periode) => ({
                  fom: parseIsoDate(periode.fom),
                  tom: parseIsoDate(periode.tom),
                  id: nanoid()
                }))
              : [{ id: nanoid() }];

          state.arbeidsgiverperioder = structuredClone(perioder);
          state.opprinneligArbeidsgiverperioder = structuredClone(perioder);
          return state;
        })
      ),
    slettAlleArbeidsgiverperioder: () =>
      set(
        produce((state) => {
          state.arbeidsgiverperioder = [];
          state.endretArbeidsgiverperiode = true;

          return state;
        })
      ),
    rekalkulerInntektFraArbeidsgiverperioder: (arbeidsgiverperioder) => {
      const egenmeldingsperioder = get().egenmeldingsperioder;
      const sykmeldingsperioder = get().sykmeldingsperioder;
      const skjaeringstidspunkt = get().skjaeringstidspunkt;
      const arbeidsgiverKanFlytteSkjæringstidspunkt = get().arbeidsgiverKanFlytteSkjæringstidspunkt;
      set(
        produce((state) => {
          const perioder = sykmeldingsperioder
            ? sykmeldingsperioder.concat(egenmeldingsperioder ?? [])
            : egenmeldingsperioder;

          const bestemmendeFravaersdag = finnBestemmendeFravaersdag(
            perioder,
            arbeidsgiverperioder,
            skjaeringstidspunkt,
            arbeidsgiverKanFlytteSkjæringstidspunkt()
          );

          if (bestemmendeFravaersdag) {
            state.rekalkulerBruttoinntekt(parseIsoDate(bestemmendeFravaersdag));
            state.bestemmendeFravaersdag = parseIsoDate(bestemmendeFravaersdag);
            state.tidligereInntekt = finnAktuelleInntekter(
              state.opprinneligeInntekt,
              parseIsoDate(bestemmendeFravaersdag)!
            );
          }

          return state;
        })
      );
    },
    setEndreArbeidsgiverperiode: (endre: boolean) => {
      set(
        produce((state) => {
          state.endretArbeidsgiverperiode = endre;

          return state;
        })
      );
    },
    tilbakestillArbeidsgiverperiode: () => {
      const opprinnelig = get().opprinneligArbeidsgiverperioder;
      const egenmeldingsperioder = get().egenmeldingsperioder;
      const sykmeldingsperioder = get().sykmeldingsperioder;
      const skjaeringstidspunkt = get().skjaeringstidspunkt;
      const arbeidsgiverKanFlytteSkjæringstidspunkt = get().arbeidsgiverKanFlytteSkjæringstidspunkt;
      set(
        produce((state) => {
          const perioder = sykmeldingsperioder
            ? sykmeldingsperioder.concat(egenmeldingsperioder || [])
            : egenmeldingsperioder;

          const arbeidsgiverperiode = perioder ? finnArbeidsgiverperiode(perioder) : undefined;
          const nyArbeidsgiverperiode = arbeidsgiverperiode || structuredClone(opprinnelig);

          state.arbeidsgiverperioder = nyArbeidsgiverperiode;

          const bestemmendeFravaersdag = finnBestemmendeFravaersdag(
            perioder,
            nyArbeidsgiverperiode,
            skjaeringstidspunkt,
            arbeidsgiverKanFlytteSkjæringstidspunkt()
          );

          if (bestemmendeFravaersdag) {
            state.rekalkulerBruttoinntekt(parseIsoDate(bestemmendeFravaersdag));
            state.bestemmendeFravaersdag = parseIsoDate(bestemmendeFravaersdag);
            state.tidligereInntekt = finnAktuelleInntekter(
              state.opprinneligeInntekt,
              parseIsoDate(bestemmendeFravaersdag)!
            );
          }

          slettFeilmeldingFraState(state, 'arbeidsgiverperioder-feil');

          state.endretArbeidsgiverperiode = false;
          return state;
        })
      );
    },
    setArbeidsgiverperiodeDisabled: (disabled) =>
      set(
        produce((state) => {
          state.arbeidsgiverperiodeDisabled = disabled;

          return state;
        })
      ),
    setForeslaattBestemmendeFravaersdag: (bestemmendeFravaersdag) => {
      set(
        produce((state) => {
          state.foreslaattBestemmendeFravaersdag = bestemmendeFravaersdag;

          return state;
        })
      );
    },
    setArbeidsgiverperiodeKort: (kort) =>
      set(
        produce((state) => {
          state.arbeidsgiverperiodeKort = kort;

          return state;
        })
      ),
    arbeidsgiverKanFlytteSkjæringstidspunkt: () => {
      const skjaeringstidspunkt = get().skjaeringstidspunkt;
      return !skjaeringstidspunkt;
    },
    setSkjaeringstidspunkt: (skjaeringstidspunkt) => {
      set(
        produce((state) => {
          state.skjaeringstidspunkt = skjaeringstidspunkt ? parseIsoDate(skjaeringstidspunkt) : null;
          return state;
        })
      );
    },
    setMottattBestemmendeFravaersdag: (bestemmendeFravaersdag: TDateISODate) => {
      set(
        produce((state) => {
          state.mottattBestemmendeFravaersdag = bestemmendeFravaersdag;
          return state;
        })
      );
    },
    setMottattEksternInntektsdato: (bestemmendeFravaersdag: TDateISODate | null) => {
      set(
        produce((state) => {
          state.mottattEksternInntektsdato = bestemmendeFravaersdag;
          return state;
        })
      );
    },
    harArbeidsgiverperiodenBlittEndret: () => {
      const opprinnelig = get().opprinneligArbeidsgiverperioder;
      const egenmeldingsperioder = get().egenmeldingsperioder;
      const sykmeldingsperioder = get().sykmeldingsperioder;
      set(
        produce((state) => {
          if (!opprinnelig) {
            return state;
          }

          const perioder = sykmeldingsperioder
            ? sykmeldingsperioder.concat(egenmeldingsperioder ?? [])
            : egenmeldingsperioder;

          const agp = perioder ? finnArbeidsgiverperiode(perioder) : [];

          const opprinneligString = JSON.stringify(
            opprinnelig.map((periode) => ({ fom: periode.fom, tom: periode.tom }))
          );
          const agpString = JSON.stringify(agp.map((periode) => ({ fom: periode.fom, tom: periode.tom })));

          if (opprinneligString !== agpString) {
            state.endretArbeidsgiverperiode = true;
          }

          return state;
        })
      );
    }
  };
};

export default useArbeidsgiverperioderStore;
