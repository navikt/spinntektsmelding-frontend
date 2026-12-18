import { StateCreator } from 'zustand';
import { produce } from 'immer';
import { CompleteState } from './useBoundStore';
import { KvitteringNavNoInitSchema } from '../schema/MottattKvitteringSchema';
import z from 'zod';
import FullInnsendingSchema from '../schema/FullInnsendingSchema';
import AapenInnsendingSchema from '../schema/AapenInnsendingSchema';
import { Opplysningstype } from '../schema/ForespurtDataSchema';
import type { SelvbestemtKontrakttype } from '../schema/SelvbestemtKvitteringSchema';

export enum SkjemaStatus {
  FULL = 'FULL',
  SELVBESTEMT = 'SELVBESTEMT'
}

type KvitteringFullInnsending = z.infer<typeof FullInnsendingSchema>;
type KvitteringSelvbestemtInnsending = z.infer<typeof AapenInnsendingSchema>;

type KvitteringNavNoSkjema = z.infer<typeof KvitteringNavNoInitSchema>['skjema'];

type KvitteringData = KvitteringFullInnsending | KvitteringSelvbestemtInnsending | KvitteringNavNoSkjema;

export interface SkjemadataState {
  nyInnsending: boolean;
  setNyInnsending: (endring: boolean) => void;
  setMottatt: (mottatt: string | Date) => void;
  setSkjemaFeilet: () => void;
  setInngangFraKvittering: () => void;
  setSkjemaStatus: (status: SkjemaStatus) => void;
  setSelvbestemtType: (type: SelvbestemtKontrakttype) => void;
  setKvitteringData: (data: KvitteringData) => void;
  setVedtaksperiodeId: (id: string) => void;
  setAarsakSelvbestemtInnsending: (aarsak: string) => void;
  setBrukervalgSelvbestemtInnsending: (aarsak: SelvbestemtKontrakttype) => void;
  setBehandlingsdager: (behandlingsdager: string[]) => void;
  setBegrensetForespoersel: (begrenset: boolean) => void;
  setHarGradertSykmelding: (harGradertSykmelding: boolean) => void;
  setSoeknadIder: (soeknadIder: string[]) => void;
  setVisGeneriskKvittering: (vis: boolean) => void;
  soeknadIder?: string[];
  henterInntektsdata: boolean;
  mottatt?: Date;
  skjemaFeilet: boolean;
  skjemaType?: Array<Opplysningstype>;
  inngangFraKvittering: boolean;
  direkteInngangKvittering: boolean;
  skjemastatus: SkjemaStatus;
  kvitteringData?: KvitteringData;
  vedtaksperiodeId?: string;
  aarsakSelvbestemtInnsending?: string;
  brukervalgSelvbestemtInnsending?: SelvbestemtKontrakttype;
  behandlingsdager?: string[];
  selvbestemtType: SelvbestemtKontrakttype;
  begrensetForespoersel: boolean;
  visGeneriskKvittering: boolean;
  harGradertSykmelding: boolean;
}

const useSkjemadataStore: StateCreator<CompleteState, [], [], SkjemadataState> = (set) => ({
  inngangFraKvittering: false,
  direkteInngangKvittering: false,
  nyInnsending: true,
  henterInntektsdata: false,
  skjemaFeilet: false,
  skjemastatus: SkjemaStatus.FULL,
  kvitteringData: undefined,
  aarsakSelvbestemtInnsending: undefined,
  brukervalgSelvbestemtInnsending: undefined,
  behandlingsdager: undefined,
  selvbestemtType: 'MedArbeidsforhold',
  begrensetForespoersel: false,
  harGradertSykmelding: false,
  visGeneriskKvittering: false,
  setNyInnsending: (endring: boolean) => {
    set(
      produce((state: SkjemadataState) => {
        state.nyInnsending = endring;
      })
    );
  },
  setVisGeneriskKvittering: (vis: boolean) => {
    set(
      produce((state: SkjemadataState) => {
        state.visGeneriskKvittering = vis;
      })
    );
  },
  setMottatt: (mottatt: string | Date) => {
    set(
      produce((state: SkjemadataState) => {
        if (typeof mottatt === 'string') state.mottatt = new Date(mottatt);
        else state.mottatt = mottatt;
      })
    );
  },

  setSkjemaFeilet: () => {
    set(
      produce((state: SkjemadataState) => {
        state.skjemaFeilet = true;
      })
    );
  },
  setInngangFraKvittering: () => {
    set(
      produce((state: SkjemadataState) => {
        state.inngangFraKvittering = true;
      })
    );
  },
  setSkjemaStatus: (status: SkjemaStatus) => {
    set(
      produce((state: SkjemadataState) => {
        state.skjemastatus = status;
      })
    );
  },
  setKvitteringData: (data: KvitteringData) => {
    set(
      produce((state: SkjemadataState) => {
        state.kvitteringData = data;
      })
    );
  },
  setVedtaksperiodeId: (id: string) => {
    set(
      produce((state: SkjemadataState) => {
        state.vedtaksperiodeId = id;
      })
    );
  },
  setAarsakSelvbestemtInnsending: (aarsak: string) => {
    set(
      produce((state: SkjemadataState) => {
        state.aarsakSelvbestemtInnsending = aarsak;
      })
    );
  },
  setBrukervalgSelvbestemtInnsending: (aarsak) => {
    set(
      produce((state: SkjemadataState) => {
        state.brukervalgSelvbestemtInnsending = aarsak;
      })
    );
  },
  setBehandlingsdager: (behandlingsdager: string[]) => {
    set(
      produce((state: SkjemadataState) => {
        state.behandlingsdager = behandlingsdager;
      })
    );
  },
  setSelvbestemtType: (type: SelvbestemtKontrakttype) => {
    set(
      produce((state: SkjemadataState) => {
        state.selvbestemtType = type;
      })
    );
  },
  setBegrensetForespoersel: (begrenset: boolean) => {
    set(
      produce((state: SkjemadataState) => {
        state.begrensetForespoersel = begrenset;
      })
    );
  },
  setHarGradertSykmelding: (harGradertSykmelding: boolean) => {
    set(
      produce((state: SkjemadataState) => {
        state.harGradertSykmelding = harGradertSykmelding;
      })
    );
  },
  setSoeknadIder: (soeknadIder: string[]) => {
    set(
      produce((state: SkjemadataState) => {
        state.soeknadIder = soeknadIder;
      })
    );
  }
});

export default useSkjemadataStore;
