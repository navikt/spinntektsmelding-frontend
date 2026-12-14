import { Button, Link, LocalAlert } from '@navikt/ds-react';
import { NextPage } from 'next';
import { z } from 'zod';
import { useForm, SubmitHandler, SubmitErrorHandler, FormProvider, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

import InitieringLayout from '../../components/Initiering/InitieringLayout';
import lokalStyling from '../../styles/initiering.module.css';
import TextLabel from '../../components/TextLabel';

import { useEffect, useEffectEvent, useMemo, useState } from 'react';
import SelectArbeidsgiver from '../../components/SelectArbeidsgiver/SelectArbeidsgiver';
import FeilListe from '../../components/Feilsammendrag/FeilListe';
import useBoundStore from '../../state/useBoundStore';
import InitieringSchema from '../../schema/InitieringSchema';

import Loading from '../../components/Loading/Loading';
import { SkjemaStatus } from '../../state/useSkjemadataStore';
import formatRHFFeilmeldinger from '../../utils/formatRHFFeilmeldinger';

import { useRouter } from 'next/navigation';
import {
  InitieringFritattSkjemaSchema,
  type InitieringFritattSkjema as Skjema
} from '../../schema/InitieringPeriodevalgSchema';
import { logger } from '@navikt/next-logger';
import ButtonTilbakestill from '../../components/ButtonTilbakestill';
import { SelvbestemtTypeConst } from '../../schema/konstanter/selvbestemtType';
import environment from '../../config/environment';
import useInitieringData from '../../utils/useInitieringData';
import InitieringPeriodevelger from '../../components/Initiering/InitieringPeriodevelger';
import initierMedArbeidsforhold from '../../utils/initierMedArbeidsforhold';
import { EndepunktArbeidsforholdSchema } from '../../schema/EndepunktArbeidsforholdSchema';
import type { SoeknadArbeidstaker } from '../../schema/EndepunktSykepengesoeknaderSchema';
import FeilVedHentingAvPersondata from '../../components/Initiering/FeilVedHentingAvPersondata';
import InitieringRefusjon from '../../components/Initiering/InitieringRefusjon';
import useMineTilganger from '../../utils/useMineTilganger';
import { mapArbeidsgiverTilganger } from '../../utils/initieringArbeidsgivere';
import ButtonBack from '../../components/Initiering/ButtonBack';
import logEvent from '../../utils/logEvent';

type SkjemaData = z.infer<typeof InitieringSchema>;

const ArbeidsforholdIkkeFunnetSchema = z.object({
  type: z.literal('NotFound')
});

const hentFeilmeldingHenting = (
  tilgangerFeil: boolean,
  arbeidsforholdFeil: boolean,
  soeknaderFeil: boolean
): string | undefined => {
  if (tilgangerFeil) {
    return 'Kunne ikke hente tilganger. Prøv igjen senere.';
  }
  if (arbeidsforholdFeil) {
    return 'Kunne ikke hente arbeidsforhold. Prøv igjen senere.';
  }
  if (soeknaderFeil) {
    return 'Kunne ikke hente sykepengesøknader. Prøv igjen senere.';
  }
  return undefined;
};

const InitieringFritatt: NextPage = () => {
  const sykmeldt = useBoundStore((state) => state.sykmeldt);
  const initPerson = useBoundStore((state) => state.initPerson);
  const setSkjemaStatus = useBoundStore((state) => state.setSkjemaStatus);
  const initFravaersperiode = useBoundStore((state) => state.initFravaersperiode);
  const initEgenmeldingsperiode = useBoundStore((state) => state.initEgenmeldingsperiode);
  const tilbakestillArbeidsgiverperiode = useBoundStore((state) => state.tilbakestillArbeidsgiverperiode);
  const setSelvbestemtType = useBoundStore((state) => state.setSelvbestemtType);
  const setVedtaksperiodeId = useBoundStore((state) => state.setVedtaksperiodeId);
  const setHarGradertSykmelding = useBoundStore((state) => state.setHarGradertSykmelding);

  const logSkjemaEvent = (message: string) => {
    logEvent('skjemaspørsmål besvart', {
      skjemanavn: 'InitieringFritatt',
      skjemaId: 'InitieringFritatt',
      spørsmål: 'Periodetype som er valgt',
      svar: message
    });
  };

  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);

  const methods = useForm<Skjema>({
    resolver: zodResolver(InitieringFritattSkjemaSchema)
  });

  const {
    register,
    setError,
    handleSubmit,
    reset,
    resetField,
    setValue,
    formState: { errors }
  } = methods;

  const feilmeldinger = formatRHFFeilmeldinger(errors);

  const visFeilmeldingliste = feilmeldinger.length > 0;

  const {
    data: tilganger,
    error: tilgangerError,
    isLoading: tilgangerLoading,
    isValidating: tilgangerValidating
  } = useMineTilganger(setError);

  const orgnr = useWatch({ name: 'organisasjonsnummer', control: methods.control });

  const arbeidsgiverTilganger = useMemo(() => mapArbeidsgiverTilganger(tilganger), [tilganger]);

  const {
    data: arbeidsforholdData,
    error: arbeidsforholdError,
    isLoading: arbeidsforholdLoading,
    isValidating: arbeidsforholdValidating,
    arbeidsforhold,
    fulltNavn,
    orgNavnMangler,
    organisasjonsnummer,
    spData,
    spError,
    spIsLoading: spLoading,
    spIsValidating: spValidating,
    forespoersler,
    sykepengePerioder
  } = useInitieringData(sykmeldt.fnr, orgnr, setError, true);

  const mottatteArbeidsforhold = useMemo(
    () => EndepunktArbeidsforholdSchema.safeParse(arbeidsforholdData),
    [arbeidsforholdData]
  );
  const arbeidsforholdIkkeFunnet = arbeidsforholdError
    ? arbeidsforholdError.status === 404
    : ArbeidsforholdIkkeFunnetSchema.safeParse(arbeidsforholdData).success;
  const arbeidsforholdFeil =
    !arbeidsforholdIkkeFunnet &&
    (arbeidsforholdError || (arbeidsforholdData !== undefined && !mottatteArbeidsforhold.success));
  const visningArbeidsgiverTilganger = useMemo(() => {
    if (arbeidsforhold.length === 0) {
      return arbeidsgiverTilganger;
    }
    const organisasjonsnumre = new Set(arbeidsforhold.map((arbeidsforhold) => arbeidsforhold.orgnrUnderenhet));
    return arbeidsgiverTilganger.filter((tilgang) => organisasjonsnumre.has(tilgang.orgnrUnderenhet));
  }, [arbeidsforhold, arbeidsgiverTilganger]);
  const grunnlagsFeil = tilgangerError || arbeidsforholdFeil;
  const arbeidsgivervalgKlart =
    !grunnlagsFeil &&
    !tilgangerLoading &&
    !tilgangerValidating &&
    !arbeidsforholdLoading &&
    !arbeidsforholdValidating &&
    tilganger !== undefined &&
    (arbeidsforholdData !== undefined || arbeidsforholdIkkeFunnet);
  const arbeidsgivervalgSynkronisert =
    visningArbeidsgiverTilganger.length !== 1 || orgnr === visningArbeidsgiverTilganger[0].orgnrUnderenhet;
  const valgtArbeidsgiver = visningArbeidsgiverTilganger.find((arbeidsgiver) => arbeidsgiver.orgnrUnderenhet === orgnr);
  const soeknaderFeil = spError && spError.status !== 404;
  const skjemaKlart = Boolean(
    arbeidsgivervalgKlart &&
    valgtArbeidsgiver &&
    !spLoading &&
    !spValidating &&
    !soeknaderFeil &&
    (spData !== undefined || spError?.status === 404)
  );
  const feilmeldingHenting = hentFeilmeldingHenting(
    Boolean(tilgangerError),
    Boolean(arbeidsforholdFeil),
    Boolean(arbeidsgivervalgKlart && valgtArbeidsgiver && soeknaderFeil)
  );

  const harArbeidsforhold = Boolean(
    spData && (spData.soeknaderArbeidstaker.length > 0 || spData.forespoersler.length > 0) && arbeidsforholdData
  );

  const submitForm: SubmitHandler<Skjema> = (formData: Skjema) => {
    if (!tilganger) {
      logger.warn('Fritatt fra aa-registeret. Innsending avbrutt: mangler tilgangsdata (data er undefined)');
      return;
    }
    if (!skjemaKlart) {
      logger.warn('Innsending avbrutt: opplysninger er ikke ferdig hentet');
      return;
    }
    if (!mottatteArbeidsforhold.success && !arbeidsforholdIkkeFunnet) {
      logger.info(
        `Validering av innsendte skjemadata feilet: ${JSON.stringify(
          mottatteArbeidsforhold.error.issues ?? 'Ingen issues funnet'
        )}`
      );
      return;
    }
    handleValidData(
      formData,
      mottatteArbeidsforhold.data ?? { fulltNavn: 'Ukjent navn', underenheter: [] },
      spData?.soeknaderArbeidstaker
    );
  };

  const submitError: SubmitErrorHandler<Skjema> = (formErrors) => {
    const formData = methods.getValues();
    logger.info(
      {
        skjemadata: {
          organisasjonsnummer: formData.organisasjonsnummer,
          endreRefusjon: formData.endreRefusjon,
          forespurtSykepengePeriodeId: [undefined, 'utenKobling', 'andrePerioder'].includes(
            formData.forespurtSykepengePeriodeId
          )
            ? formData.forespurtSykepengePeriodeId
            : '[MASKERT]',
          antallValgtePerioder: formData.sykepengePeriodeId?.length ?? 0
        },
        feil: Object.entries(formErrors).map(([felt, feil]) => ({
          felt,
          type: feil.type,
          message: feil.message
        }))
      },
      'Innsending feilet grunnet valideringsfeil i skjemaet...'
    );
  };

  const handleValidData = (
    formData: Skjema,
    mottatteData: z.infer<typeof EndepunktArbeidsforholdSchema>,
    mottatteSykepengesoeknader: SoeknadArbeidstaker[] | undefined
  ) => {
    const arbeidsgiver = arbeidsgiverTilganger.find(
      (arbeidsgiver) => arbeidsgiver.orgnrUnderenhet === formData.organisasjonsnummer
    );
    if (!arbeidsgiver) {
      logger.warn('Innsending avbrutt: valgt organisasjon finnes ikke i tilgangslisten');
      setError('organisasjonsnummer', {
        type: 'manual',
        message: 'Valgt organisasjon finnes ikke i tilgangslisten. Velg organisasjon på nytt.'
      });
      return;
    }
    const orgNavn = arbeidsgiver.virksomhetsnavn;

    if (
      formData.forespurtSykepengePeriodeId !== 'utenKobling' &&
      formData.forespurtSykepengePeriodeId !== 'andrePerioder'
    ) {
      if (formData.forespurtSykepengePeriodeId) {
        const forespurt = forespoersler.find(
          (periode) => periode.vedtaksperiodeId === formData.forespurtSykepengePeriodeId
        );
        if (forespurt?.erBesvart) {
          logSkjemaEvent('Kvittering');
        } else {
          logSkjemaEvent('Forespurt');
        }
        router.push(`/${formData.forespurtSykepengePeriodeId}`);
      }
      return;
    }

    const validertePersondata = InitieringSchema.safeParse({
      organisasjonsnummer: formData.organisasjonsnummer,
      fulltNavn: mottatteData?.fulltNavn ?? 'Ukjent navn',
      personnummer: sykmeldt.fnr
    });
    if (!validertePersondata.success) {
      logger.info('Validering av skjemadata feilet: %j', validertePersondata.error.issues);
      return;
    }

    if (formData.forespurtSykepengePeriodeId === 'utenKobling') {
      setIsLoading(true);
      logSkjemaEvent('EgendefinertPeriode');
      initierUtenArbeidsforhold(validertePersondata.data, orgNavn);
      return;
    }

    const sykmeldingsperioder = formData.sykepengePeriodeId
      ?.map((id) => mottatteSykepengesoeknader?.find((periode) => periode.vedtaksperiodeId === id))
      .filter((periode): periode is SoeknadArbeidstaker => periode !== undefined);

    if (!sykmeldingsperioder?.length) {
      logger.warn('Innsending feilet: ingen sykmeldingsperioder valgt.');
      setError('sykepengePeriodeId', {
        message: 'Ingen sykmeldingsperioder valgt',
        type: 'manual'
      });
      return;
    }

    setIsLoading(true);
    initierValgtePerioder(validertePersondata.data, sykmeldingsperioder, orgNavn);
  };

  const initierValgtePerioder = (
    validerteData: SkjemaData,
    sykmeldingsperioder: SoeknadArbeidstaker[],
    orgNavn: string
  ) => {
    initierMedArbeidsforhold(
      {
        initPerson,
        setSkjemaStatus,
        initFravaersperiode,
        initEgenmeldingsperiode,
        tilbakestillArbeidsgiverperiode,
        setVedtaksperiodeId,
        setSelvbestemtType,
        setHarGradertSykmelding
      },
      { ...validerteData, orgNavn },
      sykmeldingsperioder
    );
    logSkjemaEvent('IkkeForespurt');
    router.push('/arbeidsgiverInitiertInnsending');
  };

  const initierUtenArbeidsforhold = (validerteData: SkjemaData, orgNavn: string) => {
    initPerson(validerteData.fulltNavn, validerteData.personnummer, validerteData.organisasjonsnummer, orgNavn);
    setSkjemaStatus(SkjemaStatus.SELVBESTEMT);
    initFravaersperiode([]);
    initEgenmeldingsperiode([]);
    tilbakestillArbeidsgiverperiode();
    setSelvbestemtType(SelvbestemtTypeConst.UtenArbeidsforhold);
    router.push('/unntattAaRegisteret');
  };

  const onSetValue = useEffectEvent((field: 'organisasjonsnummer' | 'forespurtSykepengePeriodeId', value: string) => {
    setValue(field, value, { shouldValidate: true, shouldDirty: true });
  });

  useEffect(() => {
    if (
      arbeidsgivervalgKlart &&
      visningArbeidsgiverTilganger.length === 1 &&
      orgnr !== visningArbeidsgiverTilganger[0].orgnrUnderenhet
    ) {
      onSetValue('organisasjonsnummer', visningArbeidsgiverTilganger[0].orgnrUnderenhet);
    }
  }, [arbeidsgivervalgKlart, visningArbeidsgiverTilganger, orgnr]);

  const onResetField = useEffectEvent((field: keyof Skjema) => {
    resetField(field, { defaultValue: undefined });
  });

  const visUtenKobling =
    (spData?.forespoersler && spData?.forespoersler.length > 0) ||
    (spData?.soeknaderArbeidstaker && spData?.soeknaderArbeidstaker.length > 0);

  useEffect(() => {
    onResetField('sykepengePeriodeId');
    onResetField('endreRefusjon');
  }, [orgnr]);

  useEffect(() => {
    if (skjemaKlart && ((!visUtenKobling && spData) || spError?.status === 404)) {
      onSetValue('forespurtSykepengePeriodeId', 'utenKobling');
    } else {
      onResetField('forespurtSykepengePeriodeId');
    }
  }, [skjemaKlart, orgnr, visUtenKobling, spData, spError]);

  return (
    <InitieringLayout>
      <FormProvider {...methods}>
        <form className={lokalStyling.form} onSubmit={handleSubmit(submitForm, submitError)}>
          <FeilVedHentingAvPersondata fulltNavnMangler={fulltNavn === null} orgNavnMangler={orgNavnMangler} />
          <div className={lokalStyling.persondata}>
            <div>
              <TextLabel>Fødselsnummer</TextLabel>
              <p>{sykmeldt.fnr}</p>
            </div>
          </div>
          {(!arbeidsgivervalgKlart || !arbeidsgivervalgSynkronisert) && !grunnlagsFeil && <Loading />}
          {feilmeldingHenting && (
            <LocalAlert status='error'>
              <LocalAlert.Header>
                <LocalAlert.Title>{feilmeldingHenting}</LocalAlert.Title>
              </LocalAlert.Header>
            </LocalAlert>
          )}
          {arbeidsgivervalgKlart && visningArbeidsgiverTilganger.length === 0 && (
            <output>Ingen tilgjengelige arbeidsgivere for den ansatte.</output>
          )}
          {arbeidsgivervalgKlart && arbeidsgivervalgSynkronisert && visningArbeidsgiverTilganger.length > 0 && (
            <div>
              <SelectArbeidsgiver
                arbeidsforhold={visningArbeidsgiverTilganger}
                id='organisasjonsnummer'
                register={register}
                error={errors.organisasjonsnummer?.message as string}
                description='Dette vil være enheten du representerer når du sender inn inntektsmeldingen.'
                descriptionLabel='Hvilken underenhet er personen sykmeldt fra'
              />
            </div>
          )}
          {arbeidsgivervalgKlart && valgtArbeidsgiver && !skjemaKlart && !soeknaderFeil && <Loading />}
          {skjemaKlart && harArbeidsforhold && (
            <>
              <LocalAlert status='warning'>
                <LocalAlert.Header>
                  <LocalAlert.Title>Vi fant sykepengesøknader for disse periodene.</LocalAlert.Title>
                </LocalAlert.Header>
                <LocalAlert.Content>
                  Vi fant sykepengesøknader for disse periodene. Velg perioden du ønsker å sende inntektsmelding for.
                  Hvis ingen av periodene stemmer med inntektsmeldingen du ønsker å sende velger du &quot;Send
                  inntektsmelding for annen periode&quot;.
                </LocalAlert.Content>
              </LocalAlert>

              <InitieringPeriodevelger
                forespoersler={forespoersler}
                perioder={sykepengePerioder}
                visUtenKobling={visUtenKobling}
              />
              <InitieringRefusjon
                perioder={sykepengePerioder}
                forespoersler={forespoersler}
                organisasjonsnummer={organisasjonsnummer}
                arbeidsforhold={arbeidsforhold}
                fulltNavn={fulltNavn}
                fnr={sykmeldt.fnr}
                legend='Skal du endre refusjon for den ansatte?'
              />
            </>
          )}
          <div className={lokalStyling.knapperad}>
            <ButtonBack onClick={() => history.back()} />
            {skjemaKlart && (
              <Button variant='primary' className={lokalStyling.primaryKnapp} loading={isLoading}>
                Neste
              </Button>
            )}
            <ButtonTilbakestill onClick={() => reset()} />
          </div>
        </form>
      </FormProvider>
      Inntektsmeldinger som allerede er forespurt, kan også finnes i{' '}
      <Link href={environment.saksoversiktUrl}>saksoversikten</Link>.
      <FeilListe skalViseFeilmeldinger={visFeilmeldingliste} feilmeldinger={feilmeldinger} />
    </InitieringLayout>
  );
};

export default InitieringFritatt;
