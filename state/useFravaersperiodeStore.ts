import { nanoid } from 'nanoid';
import { StateCreator } from 'zustand';
import { Periode } from './state';
import { produce } from 'immer';
import { CompleteState } from './useBoundStore';
import { PeriodeParam } from '../components/Bruttoinntekt/Periodevelger';
import parseIsoDate from '../utils/parseIsoDate';
import { ApiPeriodeSchema } from '../schema/ApiPeriodeSchema';
import { z } from 'zod';
import { logger } from '@navikt/next-logger';

type ApiPeriode = z.infer<typeof ApiPeriodeSchema>;

export interface FravaersperiodeState {
  sykmeldingsperioder?: Array<Periode>;
  opprinneligFravaersperiode?: Array<Periode>;
  leggTilFravaersperiode: () => void;
  slettFravaersperiode: (periodeId: string) => void;
  setFravaersperiodeDato: (periodeId: string, oppdatertPeriode: PeriodeParam | undefined) => void;
  tilbakestillFravaersperiode: () => void;
  initFravaersperiode: (mottatFravaersperiode: Array<ApiPeriode>) => void;
}

const useFravaersperiodeStore: StateCreator<CompleteState, [], [], FravaersperiodeState> = (set, get) => ({
  sykmeldingsperioder: undefined,
  opprinneligFravaersperiode: undefined,

  leggTilFravaersperiode: () => {
    let kopiPeriode = structuredClone(get().sykmeldingsperioder);
    set(
      produce((state) => {
        const nyFravaersperiode: Periode = { id: nanoid() };
        kopiPeriode ??= [];

        kopiPeriode.push(nyFravaersperiode);
        state.sykmeldingsperioder = kopiPeriode;

        return state;
      })
    );
  },

  slettFravaersperiode: (periodeId: string) =>
    set(
      produce((state) => {
        const utenValgt = state.sykmeldingsperioder?.filter((periode: Periode) => periode.id !== periodeId) ?? [];
        state.sykmeldingsperioder = utenValgt;
        state.sammeFravaersperiode = false;
        return state;
      })
    ),

  setFravaersperiodeDato: (periodeId: string, oppdatertPeriode: PeriodeParam | undefined) => {
    set(
      produce((state) => {
        if (state.sykmeldingsperioder) {
          state.sykmeldingsperioder = state.sykmeldingsperioder.map((periode: Periode) => {
            if (periode.id === periodeId) {
              if (periode.tom !== oppdatertPeriode?.tom || periode.fom !== oppdatertPeriode?.fom) {
                state.sammeFravaersperiode = false;
              }
              periode.tom = oppdatertPeriode?.tom;
              periode.fom = oppdatertPeriode?.fom;
            }
            return periode;
          });
        }

        return state;
      })
    );
  },

  tilbakestillFravaersperiode: () => {
    const originale = get().opprinneligFravaersperiode;
    return set(
      produce((state) => {
        state.sykmeldingsperioder = structuredClone(originale);
        state.sammeFravaersperiode = false;
        return state;
      })
    );
  },

  initFravaersperiode: (mottatt) => {
    const validerte = ApiPeriodeSchema.array().safeParse(mottatt);
    if (!validerte.success) {
      logger.error({ err: validerte.error }, 'Feil i initFravaersperiode');
    }

    const sorterte = mottatt.toSorted((a, b) => new Date(a.fom).getTime() - new Date(b.fom).getTime());

    const konverterte = sorterte.map(({ fom, tom }) => ({
      id: nanoid(),
      fom: parseIsoDate(fom),
      tom: parseIsoDate(tom)
    }));
    return set(
      produce((state) => {
        state.sykmeldingsperioder = structuredClone(konverterte);
        state.opprinneligFravaersperiode = structuredClone(konverterte);
        return state;
      })
    );
  }
});

export default useFravaersperiodeStore;
