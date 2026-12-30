import React, { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import type { InferGetServerSidePropsType, NextPage, GetServerSidePropsContext } from 'next';
import Head from 'next/head';

import { z } from 'zod';
import { useForm, SubmitHandler, FormProvider, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

import { BodyLong, Button, Checkbox, Link, LocalAlert } from '@navikt/ds-react';

import PageContent from '../components/PageContent/PageContent';
import Skillelinje from '../components/Skillelinje/Skillelinje';
import styles from '../styles/Home.module.css';

import Fravaersperiode from '../components/Fravaersperiode/Fravaersperiode';
import Egenmelding from '../components/Egenmelding';
import Bruttoinntekt from '../components/Bruttoinntekt/Bruttoinntekt';
import RefusjonArbeidsgiver from '../components/RefusjonArbeidsgiver';
import useBoundStore from '../state/useBoundStore';
import Naturalytelser from '../components/Naturalytelser';
import Person from '../components/Person/Person';
import Feilsammendrag from '../components/Feilsammendrag';

import BannerUtenVelger from '../components/BannerUtenVelger/BannerUtenVelger';
import environment from '../config/environment';

import Arbeidsgiverperiode from '../components/Arbeidsgiverperiode/Arbeidsgiverperiode';
import IngenTilgang from '../components/IngenTilgang/IngenTilgang';
import HentingAvDataFeilet from '../components/HentingAvDataFeilet';
import { logger } from '@navikt/next-logger';
import useSendInnSkjema from '../utils/useSendInnSkjema';

import { SkjemaStatus } from '../state/useSkjemadataStore';
import useSendInnArbeidsgiverInitiertSkjema from '../utils/useSendInnArbeidsgiverInitiertSkjema';
import finnBestemmendeFravaersdag from '../utils/finnBestemmendeFravaersdag';
import parseIsoDate from '../utils/parseIsoDate';
import { startOfMonth } from 'date-fns';
import { finnFravaersperioder } from '../state/useEgenmeldingStore';
import useTidligereInntektsdata from '../utils/useTidligereInntektsdata';
import isValidUUID from '../utils/isValidUUID';
import Heading3 from '../components/Heading3';
import forespoerselType from '../config/forespoerselType';
import { HovedskjemaSchema, createHovedskjemaSchema } from '../schema/HovedskjemaSchema';
import { countTrue } from '../utils/countTrue';
import { harEndringAarsak } from '../utils/harEndringAarsak';
import { Behandlingsdager } from '../components/Behandlingsdager/Behandlingsdager';
import Feilmelding from '../components/Feilmelding';
import { SelvbestemtTypeConst } from '../schema/konstanter/selvbestemtType';
import transformErrors from '../utils/transformErrors';
import hentForespoerselSSR from '../utils/hentForespoerselSSR';
import useStateInit from '../state/useStateInit';
import { getToken, validateToken } from '@navikt/oasis';
import { useRemoveQueryParam } from '../utils/useRemoveQueryParam';
import { redirectTilLogin } from '../utils/redirectTilLogin';
import { useRouter } from 'next/router';
import useBehandlingsdager from '../utils/useBehandlingsdager';
import { toLocalIso } from '../utils/toLocalIso';
import hentArbeidsforholdSSR from '../utils/hentArbeidsforholdSSR';
import Faisu from '../components/Faisu/Faisu';
import { Ansettelsesforhold } from '../schema/AnsettelsesforholdSchema';
import fetchArbeidsforhold from '../utils/fetchArbeidsforhold';
import { safeTeamLogger } from '../utils/safeTeamLogger';
import { useShallow } from 'zustand/react/shallow';
import { tilDatoperioder, tilSkjemaperioder } from '../utils/arbeidsgiverperioder';
import finnArbeidsgiverperiode from '../utils/finnArbeidsgiverperiode';

const RequestStatus = {
  fulfilled: 'fulfilled',
  rejected: 'rejected',
  pending: 'pending'
} as const;

function createInvalidUuidProps(uuid: string, erEndringFraKvittering: boolean) {
  return {
    props: {
      slug: uuid,
      erEndringFraKvittering,
      forespurt: null,
      forespurtStatus: 404,
      dataFraBackend: false,
      harGradertSykmelding: false,
      harFlereArbeidsforhold: false,
      ansettelsesforhold: null
    }
  };
}

function resolveForespurtStatus(
  forespurtResult: PromiseSettledResult<Awaited<ReturnType<typeof hentForespoerselSSR>>>,
  erEndringFraKvittering: boolean
) {
  if (forespurtResult.status === RequestStatus.fulfilled) {
    return 200;
  }

  if (forespurtResult.status === RequestStatus.rejected) {
    logger.warn('Feil ved innhenting av forespurt data: %s', forespurtResult.reason?.status);
    return forespurtResult.reason?.status || (erEndringFraKvittering ? 200 : 500);
  }

  return undefined;
}

function handleRejectedForespurtResult(
  forespurtResult: PromiseSettledResult<Awaited<ReturnType<typeof hentForespoerselSSR>>>,
  context: GetServerSidePropsContext<{ slug: string[] }>
) {
  if (forespurtResult.status !== RequestStatus.rejected) {
    return null;
  }

  logger.warn('Feil ved innhenting av forespurt data: %j', forespurtResult.reason);

  if (forespurtResult.reason?.status === 401) {
    return redirectTilLogin(context);
  }

  if (forespurtResult.reason?.status === 404) {
    return {
      notFound: true
    };
  }

  return null;
}

function createKvitteringRedirect(context: GetServerSidePropsContext<{ slug: string[] }>, uuid: string) {
  const ingress = context.req.headers.host + environment.baseUrl;
  const isLocalhost =
    context.req.headers.host?.startsWith('localhost') || context.req.headers.host?.startsWith('127.0.0.1');
  const protocol = isLocalhost ? 'http' : 'https';
  const destination = `${protocol}://${ingress}/kvittering/${uuid}`;

  return {
    redirect: {
      destination,
      permanent: false
    }
  };
}

async function getValidatedTokenOrRedirect(
  context: GetServerSidePropsContext<{ slug: string[] }>,
  isDevelopment: boolean
) {
  const token = getToken(context.req);

  if (!token && !isDevelopment) {
    logger.warn('Mangler token i header ved innhenting av forespurt data');
    return {
      token: null,
      redirect: redirectTilLogin(context)
    };
  }

  const validation = await validateToken(token ?? '');
  if (!validation.ok && !isDevelopment) {
    logger.warn('Validering av token feilet ved innhenting av forespurt data');
    return {
      token: null,
      redirect: redirectTilLogin(context)
    };
  }

  return {
    token: token ?? '',
    redirect: null
  };
}

function hasMultipleArbeidsforhold(arbeidsforhold: Ansettelsesforhold | null) {
  return Boolean(arbeidsforhold?.ansettelsesforhold && arbeidsforhold.ansettelsesforhold.length > 1);
}

function shouldRedirectToKvittering(
  forespurt: { erBesvart?: boolean } | null,
  erOverskriving: boolean,
  erEndringFraKvittering: boolean
) {
  return Boolean(forespurt?.erBesvart && !erOverskriving && !erEndringFraKvittering);
}

function logFetchResults(
  uuid: string,
  forespurtResult: PromiseSettledResult<Awaited<ReturnType<typeof hentForespoerselSSR>>>,
  arbeidsforholdResult: PromiseSettledResult<Awaited<ReturnType<typeof hentArbeidsforholdSSR>>>
) {
  logger.info(
    'Innhenting av data for uuid %s fullført. Forespurt status: %s, Arbeidsforhold status: %s',
    uuid,
    forespurtResult.status,
    arbeidsforholdResult.status
  );

  if (arbeidsforholdResult.status === RequestStatus.rejected) {
    logger.warn('Feil ved innhenting av arbeidsforhold: %j', arbeidsforholdResult.reason);
  }
}

async function fetchBackendData(uuid: string, token: string, erEndringFraKvittering: boolean) {
  const [forespurtResult, arbeidsforholdResult] = await Promise.allSettled([
    hentForespoerselSSR(uuid, token),
    hentArbeidsforholdSSR(uuid, token)
  ]);
  if (forespurtResult.status === RequestStatus.rejected) {
    logger.warn('Henting av forespurt data feilet: %j', forespurtResult.reason);
  }
  if (arbeidsforholdResult.status === RequestStatus.rejected) {
    logger.warn('Henting av arbeidsforhold feilet: %j', arbeidsforholdResult.reason);
  }

  const forespurtStatus = resolveForespurtStatus(forespurtResult, erEndringFraKvittering);
  logFetchResults(uuid, forespurtResult, arbeidsforholdResult);

  return {
    forespurt: forespurtResult.status === RequestStatus.fulfilled ? forespurtResult.value : null,
    ansettelsesforhold: arbeidsforholdResult.status === RequestStatus.fulfilled ? arbeidsforholdResult.value : null,
    forespurtStatus,
    forespurtResult
  };
}

type Skjema = z.infer<typeof HovedskjemaSchema>;

const Home: NextPage<InferGetServerSidePropsType<typeof getServerSideProps>> = ({
  slug,
  erEndringFraKvittering,
  forespurt,
  forespurtStatus,
  dataFraBackend,
  harFlereArbeidsforhold: harFlereArbeidsforholdInitial,
  ansettelsesforhold
}: InferGetServerSidePropsType<typeof getServerSideProps>) => {
  const [senderInn, setSenderInn] = useState<boolean>(false);
  const [innsendingUtenKvittering, setInnsendingUtenKvittering] = useState(false);
  const innsendingPaagaar = useRef(false);
  const lasterData = false;
  const [ingenTilgangOpen, setIngenTilgangOpen] = useState<boolean>(false);

  const [isDirtyForm, setIsDirtyForm] = useState<boolean>(false);
  const [harFlereArbeidsforhold, setHarFlereArbeidsforhold] = useState<boolean>(harFlereArbeidsforholdInitial);

  const foreslaattBestemmendeFravaersdag = useBoundStore((state) => state.foreslaattBestemmendeFravaersdag);
  const sykmeldingsperioder = useBoundStore((state) => state.sykmeldingsperioder);
  const egenmeldingsperioder = useBoundStore((state) => state.egenmeldingsperioder);
  const [skjemastatus, inngangFraKvittering] = useBoundStore(
    useShallow((state) => [state.skjemastatus, state.inngangFraKvittering])
  );
  const opprinneligeArbeidsgiverperioder = useBoundStore((state) => state.arbeidsgiverperioder);
  const arbeidsgiverperiodeKort = useBoundStore((state) => state.arbeidsgiverperiodeKort);
  const setPaakrevdeOpplysninger = useBoundStore((state) => state.setPaakrevdeOpplysninger);
  const begrensetForespoersel = useBoundStore((state) => state.begrensetForespoersel);
  const refusjonEndringer = useBoundStore((state) => state.refusjonEndringer);
  const mottattBestemmendeFravaersdag = useBoundStore((state) => state.mottattBestemmendeFravaersdag);
  const arbeidsgiverKanFlytteSkjaeringstidspunkt = useBoundStore((state) => !state.skjaeringstidspunkt);

  const [
    hentPaakrevdOpplysningstyper,
    bruttoinntekt,
    beloepArbeidsgiverBetalerISykefravaeret,
    avsender,
    sykmeldt,
    naturalytelser,
    behandlingsdager,
    selvbestemtType,
    kvitteringData,
    setBehandlingsdager,
    setArbeidsgiverperiodeDisabled,
    arbeidsgiverperiodeDisabled
  ] = useBoundStore(
    useShallow((state) => [
      state.hentPaakrevdOpplysningstyper,
      state.bruttoinntekt,
      state.beloepArbeidsgiverBetalerISykefravaeret,
      state.avsender,
      state.sykmeldt,
      state.naturalytelser,
      state.behandlingsdager,
      state.selvbestemtType,
      state.kvitteringData,
      state.setBehandlingsdager,
      state.setArbeidsgiverperiodeDisabled,
      state.arbeidsgiverperiodeDisabled
    ])
  );

  const storeInitialized = useRef<string | undefined>(undefined);
  const behandlingsperioderInitialized = useRef<string | undefined>(undefined);
  const agpValuesInitialized = useRef(false);

  const initState = useStateInit();

  const sendInnSkjema = useSendInnSkjema(setIngenTilgangOpen, 'Hovedskjema');
  const sendInnArbeidsgiverInitiertSkjema = useSendInnArbeidsgiverInitiertSkjema(
    setIngenTilgangOpen,
    'HovedskjemaArbeidsgiverInitiert',
    skjemastatus,
    () => setInnsendingUtenKvittering(true)
  );

  const opplysningstyper = useBoundStore(useShallow((state) => state.hentPaakrevdOpplysningstyper()));
  const skalViseEgenmelding =
    (opplysningstyper.includes(forespoerselType.arbeidsgiverperiode) && !!dataFraBackend) ||
    skjemastatus === SkjemaStatus.SELVBESTEMT;

  const harForespurtArbeidsgiverperiode = opplysningstyper.includes(forespoerselType.arbeidsgiverperiode);
  const harForespurtInntekt = opplysningstyper.includes(forespoerselType.inntekt);

  const lukkHentingFeiletModal = () => {
    if (environment.saksoversiktUrl !== undefined && globalThis.window?.location !== undefined) {
      globalThis.window.location.href = environment.saksoversiktUrl;
    }
  };

  const selvbestemtInnsending = slug === 'arbeidsgiverInitiertInnsending' || skjemastatus === SkjemaStatus.SELVBESTEMT;

  const behandlingsdagerInnsending =
    slug === 'behandlingsdager' || selvbestemtType === SelvbestemtTypeConst.Behandlingsdager;

  const unntattAaRegisteret =
    slug === 'unntattAaRegisteret' || selvbestemtType === SelvbestemtTypeConst.UtenArbeidsforhold;

  const [overstyrSkalViseAgp, setOverstyrSkalViseAgp] = useState<boolean>(false);
  const skalViseArbeidsgiverperiode = harForespurtArbeidsgiverperiode || overstyrSkalViseAgp;

  const skalValidereFaisu = harFlereArbeidsforhold;
  const kvitteringsperioder = erEndringFraKvittering ? kvitteringData?.agp?.perioder : undefined;

  const methods = useForm<z.input<typeof HovedskjemaSchema>, unknown, Skjema>({
    resolver: zodResolver(
      createHovedskjemaSchema(
        skalValidereFaisu,
        (skalViseArbeidsgiverperiode || behandlingsdagerInnsending) && !arbeidsgiverperiodeDisabled
      )
    ),
    defaultValues: {
      bekreft_opplysninger: false,
      inntekt: {
        beloep: bruttoinntekt.bruttoInntekt,
        endringAarsaker: [],
        naturalytelser: naturalytelser ?? [],
        harBortfallAvNaturalytelser: false
      },
      avsenderTlf: avsender.tlf,
      refusjon: {
        beloepPerMaaned: bruttoinntekt.bruttoInntekt,
        isEditing: false,
        harEndringer: undefined,
        endringer: refusjonEndringer ?? []
      },
      kreverRefusjon: undefined,
      fullLonn: undefined,
      opplysningstyper: Array.from(new Set(opplysningstyper)),
      agp: {
        perioder: behandlingsdagerInnsending
          ? []
          : (kvitteringsperioder ?? tilSkjemaperioder(opprinneligeArbeidsgiverperioder)),
        redusertLoennIAgp: null,
        erBehandlingsdager: behandlingsdagerInnsending
      }
    }
  });

  const {
    register,
    setValue,
    getValues,
    clearErrors,
    resetField,
    getFieldState,
    control,
    handleSubmit,
    formState: { errors, isDirty, dirtyFields }
  } = methods;
  const skjemaperioder = useWatch({ control, name: 'agp.perioder' });
  const arbeidsgiverperioder = useMemo(() => tilDatoperioder(skjemaperioder), [skjemaperioder]);

  const memoErrors = useMemo(() => transformErrors(errors), [errors]);

  const router = useRouter();
  const removeQueryParam = useRemoveQueryParam();

  useEffect(() => {
    if (router.query.endre != null || router.query.agi != null) {
      removeQueryParam('endre', 'agi');
    }
  }, [removeQueryParam, router.query.endre, router.query.agi]);

  const onForespurtInit = useEffectEvent(() => {
    if (storeInitialized.current === slug) return;
    register('agp.perioder');
    if (dataFraBackend && !forespurt) return;
    agpValuesInitialized.current = false;
    if (dataFraBackend && forespurt) {
      initState(forespurt);
      resetField('agp.perioder', {
        defaultValue: tilSkjemaperioder(useBoundStore.getState().arbeidsgiverperioder)
      });
      removeQueryParam('fromSubmit');
    } else if (!behandlingsdagerInnsending) {
      resetField('agp.perioder', {
        defaultValue: kvitteringsperioder ?? tilSkjemaperioder(opprinneligeArbeidsgiverperioder)
      });
    }
    storeInitialized.current = slug;
  });

  const {
    data: spData,
    error: spError,
    isLoading: spIsLoading
  } = useBehandlingsdager(
    behandlingsdagerInnsending && slug !== 'behandlingsdager' ? sykmeldt.fnr : undefined,
    avsender.orgnr || '',
    sykmeldingsperioder?.[0]?.fom ? toLocalIso(sykmeldingsperioder[0].fom) : undefined
  );

  const effectSetBehandlingsdager = useEffectEvent((behandlingsdager: string[]) => {
    setBehandlingsdager(behandlingsdager);
  });

  useEffect(() => {
    if (spData && !spError && !spIsLoading) {
      const fomDate = sykmeldingsperioder?.[0]?.fom;
      const dager = spData.soeknaderBehandlingsdager.flatMap((periode) => {
        if (fomDate && periode.sykmeldingsperiode.fom === toLocalIso(fomDate)) {
          return periode.behandlingsdager;
        }
        return [];
      });
      effectSetBehandlingsdager(dager.filter((dag) => dag !== undefined));
    }
  }, [spData, spError, spIsLoading, sykmeldingsperioder]);

  useEffect(() => {
    onForespurtInit();
  }, [slug, forespurt, dataFraBackend]);

  const initialiserBehandlingsperioder = useEffectEvent(() => {
    if (!behandlingsdagerInnsending || behandlingsperioderInitialized.current === slug || !behandlingsdager?.length)
      return;
    behandlingsperioderInitialized.current = slug;
    if (getFieldState('agp.perioder').isDirty) return;
    const fraDatoer = new Set(tilSkjemaperioder(opprinneligeArbeidsgiverperioder).map((periode) => periode.fom));
    resetField('agp.perioder', {
      defaultValue: behandlingsdager
        .filter((dag) => fraDatoer.has(dag))
        .toSorted((a, b) => a.localeCompare(b))
        .map((dag) => ({ fom: dag, tom: dag }))
    });
  });
  useEffect(() => {
    initialiserBehandlingsperioder();
  }, [behandlingsdager, behandlingsdagerInnsending, slug]);

  const onFravaersperiodeEndret = () => {
    const state = useBoundStore.getState();
    const fravaer = finnFravaersperioder(state.sykmeldingsperioder, state.egenmeldingsperioder).filter(
      (periode) => periode.fom && periode.tom
    );
    if (fravaer.length === 0) return;
    const perioder = arbeidsgiverperiodeDisabled ? [] : finnArbeidsgiverperiode(fravaer);
    setValue('agp.perioder', tilSkjemaperioder(perioder), {
      shouldDirty: true,
      shouldValidate: methods.formState.isSubmitted
    });
    state.rekalkulerInntektFraArbeidsgiverperioder(perioder);
  };

  const onSetValue = useEffectEvent((...args: Parameters<typeof setValue>) => {
    setValue(...args);
  });

  useEffect(() => {
    if (naturalytelser !== undefined) {
      onSetValue('inntekt.harBortfallAvNaturalytelser', naturalytelser.length !== 0);
      onSetValue('inntekt.naturalytelser', naturalytelser);
    }
  }, [naturalytelser]);

  const isEditingRefusjonBeloep = useWatch({
    control,
    name: 'refusjon.isEditing'
  });

  const harRefusjonEndringer = useWatch({
    control,
    name: 'refusjon.harEndringer'
  });

  const onIsEditingRefusjonBeloep = useEffectEvent(() => {
    return isEditingRefusjonBeloep;
  });

  const avsenderOrgnummer = useEffectEvent(() => {
    return avsender.orgnr;
  });

  const sykmeldtFnr = useEffectEvent(() => {
    return sykmeldt.fnr;
  });

  const onUnntattAaRegisteret = useEffectEvent(() => {
    return unntattAaRegisteret;
  });
  useEffect(() => {
    if (!dataFraBackend && !onUnntattAaRegisteret()) {
      const orgnr = avsenderOrgnummer();
      const fnr = sykmeldtFnr();
      const gyldigePerioder = sykmeldingsperioder?.filter((p) => p.fom && p.tom) ?? [];
      const fom = gyldigePerioder.reduce<Date | undefined>(
        (min, p) => (!min || p.fom! < min ? p.fom! : min),
        undefined
      );
      const tom = gyldigePerioder.reduce<Date | undefined>(
        (max, p) => (!max || p.tom! > max ? p.tom! : max),
        undefined
      );

      if (!orgnr || !fnr || !fom || !tom) {
        return;
      }

      if (fom.getTime() >= tom.getTime()) {
        safeTeamLogger.warn(
          `Feil ved innhenting av arbeidsforhold for ${fnr} i ${orgnr}, fom ${fom.toISOString()} er etter tom ${tom.toISOString()}`
        );
      }

      let erAktiv = true;

      fetchArbeidsforhold(orgnr, fnr, fom, tom)
        .then((response) => {
          if (!erAktiv) {
            return;
          }

          setHarFlereArbeidsforhold(response.ansettelsesforhold != null && response.ansettelsesforhold.length > 1);

          const arbeidsforhold = mapArbeidsforhold(response);

          onSetValue('flereArbeidsforhold.arbeidsforhold', arbeidsforhold, {
            shouldDirty: true,
            shouldValidate: true
          });
        })
        .catch((error) => {
          logger.warn({ err: error }, 'Feil ved henting av arbeidsforhold i hovedskjema');
        });

      return () => {
        erAktiv = false;
      };
    }
  }, [dataFraBackend, sykmeldingsperioder]);

  useEffect(() => {
    if (ansettelsesforhold) {
      const arbeidsforhold = mapArbeidsforhold(ansettelsesforhold);
      onSetValue('flereArbeidsforhold.arbeidsforhold', arbeidsforhold, {
        shouldDirty: true,
        shouldValidate: true
      });
    }
  }, [ansettelsesforhold]);

  useEffect(() => {
    if (bruttoinntekt.bruttoInntekt !== undefined) {
      onSetValue('inntekt.beloep', bruttoinntekt.bruttoInntekt);
      if (!onIsEditingRefusjonBeloep()) {
        onSetValue('refusjon.beloepPerMaaned', bruttoinntekt.bruttoInntekt);
      }
    }
  }, [bruttoinntekt.bruttoInntekt]);

  useEffect(() => {
    if (agpValuesInitialized.current) {
      return;
    }

    agpValuesInitialized.current = true;

    if (
      !dataFraBackend &&
      !kvitteringData?.agp?.redusertLoennIAgp &&
      (!selvbestemtInnsending || erEndringFraKvittering)
    ) {
      onSetValue('fullLonn', 'Ja');
    } else if (kvitteringData?.agp?.redusertLoennIAgp) {
      onSetValue('fullLonn', 'Nei');
      onSetValue('agp.redusertLoennIAgp.beloep', kvitteringData.agp.redusertLoennIAgp.beloep);
      onSetValue('agp.redusertLoennIAgp.begrunnelse', kvitteringData.agp.redusertLoennIAgp.begrunnelse);
    }
  }, [kvitteringData?.agp?.redusertLoennIAgp, dataFraBackend, selvbestemtInnsending, erEndringFraKvittering]);

  const fullLonn = useWatch({ control, name: 'fullLonn' });
  const redusertLoennIAgp = useWatch({ control, name: 'agp.redusertLoennIAgp' });

  const nullstillInaktiveAgpOpplysninger = useEffectEvent(() => {
    if (!agpValuesInitialized.current) return;

    const brukerRedusertLoennIAgp =
      skalViseArbeidsgiverperiode &&
      (arbeidsgiverperiodeDisabled ||
        (arbeidsgiverperiodeKort && !behandlingsdagerInnsending) ||
        getValues('fullLonn') === 'Nei');

    if (!brukerRedusertLoennIAgp) {
      if (!skalViseArbeidsgiverperiode && getValues('fullLonn') !== undefined) {
        setValue('fullLonn', undefined);
        clearErrors('fullLonn');
      }
      if (getValues('agp.redusertLoennIAgp') !== null) {
        setValue('agp.redusertLoennIAgp', null);
      }
      clearErrors('agp.redusertLoennIAgp');
    }
  });

  useEffect(() => {
    nullstillInaktiveAgpOpplysninger();
  }, [
    skalViseArbeidsgiverperiode,
    arbeidsgiverperiodeDisabled,
    arbeidsgiverperiodeKort,
    behandlingsdagerInnsending,
    fullLonn,
    redusertLoennIAgp
  ]);

  useEffect(() => {
    if (
      !dataFraBackend &&
      kvitteringData?.refusjon?.beloepPerMaaned !== undefined &&
      kvitteringData?.refusjon?.beloepPerMaaned !== null
    ) {
      onSetValue('refusjon.beloepPerMaaned', kvitteringData?.refusjon?.beloepPerMaaned ?? 0);
      onSetValue('kreverRefusjon', 'Ja');
      if (kvitteringData?.refusjon?.endringer && kvitteringData.refusjon.endringer.length > 0) {
        const endringer = kvitteringData.refusjon.endringer
          .map((endring) => {
            const startdato = parseIsoDate(endring.startdato);
            if (!startdato) {
              return null;
            }

            return {
              beloep: endring.beloep,
              startdato
            };
          })
          .filter((endring): endring is { beloep: number; startdato: Date } => endring !== null);
        onSetValue('refusjon.endringer', endringer);
        onSetValue('refusjon.harEndringer', 'Ja');
      } else {
        onSetValue('refusjon.harEndringer', 'Nei');
        onSetValue('refusjon.endringer', []);
      }
    } else if (!dataFraBackend && kvitteringData && !kvitteringData.refusjon?.endringer) {
      onSetValue('refusjon.beloepPerMaaned', 0);
      onSetValue('kreverRefusjon', 'Nei');
    }
    if (
      !dataFraBackend &&
      kvitteringData &&
      'flereArbeidsforhold' in kvitteringData &&
      kvitteringData.flereArbeidsforhold
    ) {
      onSetValue('flereArbeidsforhold', {
        ...kvitteringData.flereArbeidsforhold,
        harLikLoenn: kvitteringData.flereArbeidsforhold.harLikLoenn ? 'Ja' : 'Nei',
        erSykmeldtFraAlle: kvitteringData.flereArbeidsforhold.erSykmeldtFraAlle ? 'Ja' : 'Nei'
      });
    }
  }, [kvitteringData, dataFraBackend]);

  useEffect(() => {
    if (harEndringAarsak(bruttoinntekt.endringAarsaker)) {
      onSetValue('inntekt.endringAarsaker', bruttoinntekt.endringAarsaker ?? null);
    }
  }, [bruttoinntekt.endringAarsaker]);

  useEffect(() => {
    if (avsender.tlf !== undefined) {
      onSetValue('avsenderTlf', avsender.tlf);
    }
  }, [avsender.tlf]);

  const inntektBeloep = useWatch({
    control,
    name: 'inntekt.beloep'
  });

  const onInntektChange = useEffectEvent(() => {
    if (inntektBeloep !== undefined && harRefusjonEndringer !== 'Ja' && !isEditingRefusjonBeloep) {
      beloepArbeidsgiverBetalerISykefravaeret(inntektBeloep);
    }
    if (!isEditingRefusjonBeloep && (dataFraBackend || selvbestemtInnsending)) {
      setValue('refusjon.beloepPerMaaned', inntektBeloep || 0);
    }
  });

  useEffect(() => {
    onInntektChange();
  }, [inntektBeloep]);

  useEffect(() => {
    onSetValue('opplysningstyper', Array.from(new Set(opplysningstyper)));
  }, [opplysningstyper]);

  const submitForm: SubmitHandler<Skjema> = async (formData: Skjema) => {
    if (innsendingPaagaar.current || innsendingUtenKvittering) return;
    innsendingPaagaar.current = true;
    setSenderInn(true);
    if (selvbestemtInnsending) {
      formData.agp = {
        ...formData.agp,
        redusertLoennIAgp: formData.agp?.redusertLoennIAgp,
        erBehandlingsdager: Boolean(behandlingsdagerInnsending)
      };

      try {
        await sendInnArbeidsgiverInitiertSkjema({
          pathSlug: slug,
          isDirtyForm: isDirtyForm || isDirty,
          formData,
          erBegrensetForespoersel: begrensetForespoersel
        });
      } catch (error) {
        logger.warn({ err: error }, 'Uventet feil ved innsending av arbeidsgiverinitiert skjema');
      } finally {
        innsendingPaagaar.current = false;
        setSenderInn(false);
      }

      return;
    }

    let nesteOpplysningstyper = opplysningstyper;

    if (skalViseArbeidsgiverperiode) {
      nesteOpplysningstyper = Array.from(new Set([...opplysningstyper, forespoerselType.arbeidsgiverperiode]));
    } else if (opplysningstyper.includes(forespoerselType.arbeidsgiverperiode)) {
      nesteOpplysningstyper = opplysningstyper.filter((type) => type !== forespoerselType.arbeidsgiverperiode);
    }

    formData.opplysningstyper = nesteOpplysningstyper;
    setPaakrevdeOpplysninger(nesteOpplysningstyper);
    setValue('opplysningstyper', Array.from(new Set(nesteOpplysningstyper)));

    try {
      await sendInnSkjema({
        pathSlug: slug,
        isDirtyForm: isDirtyForm || (isDirty && countTrue(dirtyFields) > 1),
        formData,
        erBegrensetForespoersel: begrensetForespoersel
      });
    } catch (error) {
      logger.warn({ err: error }, 'Uventet feil ved innsending av skjema');
    } finally {
      innsendingPaagaar.current = false;
      setSenderInn(false);
    }
  };

  const mellomregningBeregnetBestemmendeFraværsdag = useMemo(() => {
    if (arbeidsgiverperiodeDisabled && mottattBestemmendeFravaersdag) {
      return parseIsoDate(mottattBestemmendeFravaersdag);
    }
    if (!harForespurtArbeidsgiverperiode && !overstyrSkalViseAgp) {
      return parseIsoDate(foreslaattBestemmendeFravaersdag);
    }
    const altFravaer = finnFravaersperioder(sykmeldingsperioder, egenmeldingsperioder);
    const beregnetBestemmendeFraværsdagISO = finnBestemmendeFravaersdag(
      altFravaer,
      arbeidsgiverperioder,
      foreslaattBestemmendeFravaersdag,
      arbeidsgiverKanFlytteSkjaeringstidspunkt,
      begrensetForespoersel
    );
    return parseIsoDate(beregnetBestemmendeFraværsdagISO);
  }, [
    arbeidsgiverperiodeDisabled,
    harForespurtArbeidsgiverperiode,
    overstyrSkalViseAgp,
    sykmeldingsperioder,
    egenmeldingsperioder,
    arbeidsgiverperioder,
    foreslaattBestemmendeFravaersdag,
    arbeidsgiverKanFlytteSkjaeringstidspunkt,
    begrensetForespoersel,
    mottattBestemmendeFravaersdag
  ]);

  const beregnetBestemmendeFraværsdag = behandlingsdagerInnsending
    ? foreslaattBestemmendeFravaersdag
    : mellomregningBeregnetBestemmendeFraværsdag;

  const inntektsdato = useMemo(() => {
    return beregnetBestemmendeFraværsdag ? startOfMonth(beregnetBestemmendeFraværsdag) : undefined;
  }, [beregnetBestemmendeFraværsdag]);

  const onSetPaakrevdeOpplysninger = useEffectEvent(() => {
    setPaakrevdeOpplysninger(hentPaakrevdOpplysningstyper());
  });

  useEffect(() => {
    if (!isValidUUID(slug) && !selvbestemtInnsending) {
      return;
    }

    onSetPaakrevdeOpplysninger();
  }, [slug, selvbestemtInnsending]);

  const { data, error } = useTidligereInntektsdata(
    sykmeldt.fnr ?? '',
    avsender.orgnr ?? '',
    inntektsdato,
    skjemastatus === SkjemaStatus.SELVBESTEMT && Boolean(inntektsdato)
  );

  const sbBruttoinntekt = !error && !inngangFraKvittering ? data?.gjennomsnitt : undefined;
  const sbTidligereInntekt = !error && data?.historikk ? data?.historikk : undefined;

  return (
    <div className={styles.container}>
      <Head>
        <title>Innsending av inntektsmelding - nav.no</title>
        <meta name='description' content='Innsending av inntektsmelding' />
        <link rel='icon' href='/favicon.ico' />
      </Head>

      <BannerUtenVelger tittelMedUnderTittel={'Inntektsmelding sykepenger'} />
      <PageContent title='Inntektsmelding'>
        <FormProvider {...methods}>
          <form
            className={styles.padded}
            onSubmit={(event) =>
              handleSubmit(submitForm, (errors) => logger.info('Submit feil i felter: %j', Object.keys(errors)))(event)
            }
          >
            <Person />
            <Skillelinje />
            <Fravaersperiode
              lasterData={lasterData}
              setIsDirtyForm={setIsDirtyForm}
              skjemastatus={skjemastatus}
              onFravaersperiodeEndret={onFravaersperiodeEndret}
            />
            <Skillelinje />
            {(skalViseArbeidsgiverperiode || skalViseEgenmelding) && !behandlingsdagerInnsending && (
              <>
                <Egenmelding
                  lasterData={lasterData}
                  egenmeldingsperioder={egenmeldingsperioder}
                  unntattAaRegisteret={unntattAaRegisteret}
                />
                <Skillelinje />
              </>
            )}
            {behandlingsdagerInnsending && <Behandlingsdager behandlingsdager={behandlingsdager} />}
            {skalViseArbeidsgiverperiode && !behandlingsdagerInnsending && (
              <Arbeidsgiverperiode
                arbeidsgiverperioder={opprinneligeArbeidsgiverperioder}
                setIsDirtyForm={setIsDirtyForm}
                skjemastatus={skjemastatus}
                skalViseArbeidsgiverperiode={overstyrSkalViseAgp}
                onTilbakestillArbeidsgiverperiode={() => {
                  setOverstyrSkalViseAgp(false);
                  setValue('opplysningstyper', opplysningstyper);
                  clearErrors('agp.perioder');
                }}
                skalViseEgenmelding={skalViseEgenmelding}
              />
            )}
            {!skalViseArbeidsgiverperiode && (
              <>
                <Heading3 unPadded>Arbeidsgiverperiode</Heading3>
                <BodyLong>
                  Vi trenger ikke informasjon om arbeidsgiverperioden for denne sykmeldingen. Sykmeldingen er en
                  forlengelse av en tidligere sykefraværsperiode. Hvis du mener at det skal være arbeidsgiverperiode kan
                  du endre dette.
                </BodyLong>
                <Button
                  type='button'
                  variant='tertiary'
                  onClick={() => {
                    setArbeidsgiverperiodeDisabled(false);
                    setOverstyrSkalViseAgp(true);
                    setValue(
                      'opplysningstyper',
                      Array.from(new Set([...opplysningstyper, forespoerselType.arbeidsgiverperiode]))
                    );
                  }}
                >
                  Endre
                </Button>
              </>
            )}
            <Skillelinje />
            {harForespurtInntekt && (
              <Bruttoinntekt
                bestemmendeFravaersdag={beregnetBestemmendeFraværsdag}
                erSelvbestemt={skjemastatus === SkjemaStatus.SELVBESTEMT}
                sbBruttoinntekt={sbBruttoinntekt}
                sbTidligereInntekt={sbTidligereInntekt}
              />
            )}
            {!harForespurtInntekt && (
              <>
                <Heading3 unPadded>Beregnet månedslønn</Heading3>
                <BodyLong>Vi trenger ikke informasjon om inntekt for dette sykefraværet.</BodyLong>
              </>
            )}
            <Faisu harGradertSykmeldingOgFlereArbeidsforhold={harFlereArbeidsforhold} />
            <Skillelinje />
            <RefusjonArbeidsgiver
              skalViseArbeidsgiverperiode={skalViseArbeidsgiverperiode}
              behandlingsdager={behandlingsdagerInnsending}
            />
            <Skillelinje />
            <Naturalytelser />
            <Skillelinje />
            <Checkbox id='bekreft-opplysninger' {...register('bekreft_opplysninger')}>
              Jeg bekrefter at opplysningene jeg har gitt, er riktige og fullstendige.
            </Checkbox>
            {errors.bekreft_opplysninger && (
              <Feilmelding id='errors.bekreft_opplysninger'>{errors.bekreft_opplysninger.message}</Feilmelding>
            )}
            <Feilsammendrag skjemafeil={memoErrors} />
            {innsendingUtenKvittering && (
              <LocalAlert status='warning'>
                <LocalAlert.Header>
                  <LocalAlert.Title as='h2'>
                    Inntektsmeldingen er sendt, men vi kan ikke vise kvitteringen.
                  </LocalAlert.Title>
                </LocalAlert.Header>
                <LocalAlert.Content>
                  <Link href={environment.saksoversiktUrl}>Gå til saksoversikten for å sjekke status</Link>
                </LocalAlert.Content>
              </LocalAlert>
            )}
            <div className={styles.outerButtonWrapper}>
              <div className={styles.buttonWrapper}>
                <Button
                  className={styles.sendButton}
                  loading={senderInn}
                  disabled={innsendingUtenKvittering}
                  id='knapp-innsending'
                >
                  Send
                </Button>

                <Link className={styles.lukkelenke} href={environment.saksoversiktUrl}>
                  Lukk
                </Link>
              </div>
            </div>
          </form>
        </FormProvider>
        <IngenTilgang open={ingenTilgangOpen} handleCloseModal={() => setIngenTilgangOpen(false)} />
        <HentingAvDataFeilet
          open={forespurtStatus !== undefined && forespurtStatus >= 400}
          manglerTilgang={forespurtStatus === 403}
          handleCloseModal={lukkHentingFeiletModal}
        />
      </PageContent>
    </div>
  );
};

export default Home;

function mapArbeidsforhold(ansettelsesforhold: {
  ansettelsesforhold: { startdato: string; yrkesbeskrivelse: string; stillingsprosent: number }[];
}) {
  return ansettelsesforhold.ansettelsesforhold.map((periode) => ({
    inntekt: undefined,
    yrkesbeskrivelse: periode.yrkesbeskrivelse,
    stillingsprosent: periode.stillingsprosent,
    inkludertISykefravaer: undefined
  }));
}

export async function getServerSideProps(context: GetServerSidePropsContext<{ slug: string[] }>) {
  const isDevelopment = process.env.NODE_ENV === 'development';

  const { slug, endre, agi } = context.query;
  const uuid = slug?.[0] ?? '';
  const action = slug?.[1];
  const erOverskriving = action === 'overskriv';
  const erEndringFraKvittering = Boolean(endre);
  const erNyArbeidsgiverInitiertInnsending = [
    'arbeidsgiverInitiertInnsending',
    'behandlingsdager',
    'unntattAaRegisteret'
  ].includes(uuid);
  const hasAgiQuery = Boolean(agi) || erNyArbeidsgiverInitiertInnsending;
  let forespurt: Awaited<ReturnType<typeof hentForespoerselSSR>> | null = null;
  let forespurtStatus: number | undefined;
  let harGradertSykmelding = false;
  let ansettelsesforhold: Ansettelsesforhold | null = null;

  if (!erNyArbeidsgiverInitiertInnsending && !isValidUUID(uuid)) {
    return createInvalidUuidProps(uuid, erEndringFraKvittering);
  }

  const auth = await getValidatedTokenOrRedirect(context, isDevelopment);
  if (auth.redirect) {
    return auth.redirect;
  }

  if (!hasAgiQuery) {
    const backendData = await fetchBackendData(uuid, auth.token, erEndringFraKvittering);
    forespurt = backendData.forespurt;
    ansettelsesforhold = backendData.ansettelsesforhold;
    forespurtStatus = backendData.forespurtStatus;

    const rejectedForespurtResponse = handleRejectedForespurtResult(backendData.forespurtResult, context);
    if (rejectedForespurtResponse) {
      return rejectedForespurtResponse;
    }
  } else {
    forespurtStatus = erEndringFraKvittering || erNyArbeidsgiverInitiertInnsending ? 200 : 500;
  }

  const harFlereArbeidsforhold = hasMultipleArbeidsforhold(ansettelsesforhold);
  if (harFlereArbeidsforhold) {
    logger.info(
      'Forespurt data inneholder flere ansettelsesforhold: %j',
      ansettelsesforhold?.ansettelsesforhold ?? null
    );
  }

  if (shouldRedirectToKvittering(forespurt, erOverskriving, erEndringFraKvittering)) {
    return createKvitteringRedirect(context, uuid);
  }

  return {
    props: {
      slug: uuid,
      erEndringFraKvittering,
      forespurt: erEndringFraKvittering ? null : forespurt,
      forespurtStatus: forespurtStatus,
      dataFraBackend: !!forespurt && !erEndringFraKvittering,
      harGradertSykmelding,
      harFlereArbeidsforhold,
      ansettelsesforhold: harFlereArbeidsforhold && ansettelsesforhold ? ansettelsesforhold : null
    }
  };
}
