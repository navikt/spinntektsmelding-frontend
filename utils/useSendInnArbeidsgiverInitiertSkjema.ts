import useBoundStore from '../state/useBoundStore';
import logEvent from './logEvent';
import { ValiderTekster } from './validerInntektsmelding';
import environment from '../config/environment';
import useErrorRespons, { ErrorResponse } from './useErrorResponse';
import { useRouter } from 'next/router';
import { logger } from '@navikt/next-logger';
import useFyllAapenInnsending from '../state/useFyllAapenInnsending';
import { SkjemaStatus } from '../state/useSkjemadataStore';
import isValidUUID from './isValidUUID';
import { postInnsending } from './postInnsending';
import {
  byggIngenEndringFeil,
  checkCommonValidations,
  mapValidationErrors,
  MinimalData,
  SafeParseMinimal
} from './sendInnCommon';
import { LonnIArbeidsgiverperioden } from '../state/state';
import { z } from 'zod';
import { HovedskjemaSchema } from '../schema/HovedskjemaSchema';
import validerKvitteringsId from './validerKvitteringsId';
import { safeTeamLogger } from './safeTeamLogger';

type ValiderteAapenInnsending = ReturnType<ReturnType<typeof useFyllAapenInnsending>>;
type Skjema = z.infer<typeof HovedskjemaSchema>;

type SendInnArbeidsgiverInitiertSkjemaParams = {
  pathSlug: string;
  isDirtyForm: boolean;
  formData: Skjema;
  erBegrensetForespoersel: boolean;
};

export default function useSendInnArbeidsgiverInitiertSkjema(
  innsendingFeiletIngenTilgang: (feilet: boolean) => void,
  analyticsComponent: string,
  skjemastatus: SkjemaStatus,
  visManglendeKvittering: () => void
) {
  const fyllFeilmeldinger = useBoundStore((state) => state.fyllFeilmeldinger);
  const setSkalViseFeilmeldinger = useBoundStore((state) => state.setSkalViseFeilmeldinger);

  const setMottatt = useBoundStore((state) => state.setMottatt);
  const setKvitteringData = useBoundStore((state) => state.setKvitteringData);
  const errorResponse = useErrorRespons();
  const router = useRouter();
  const fyllAapenInnsending = useFyllAapenInnsending();

  const showErrors = (errors: Array<ErrorResponse | ValiderTekster>) => {
    fyllFeilmeldinger([]);
    errorResponse(errors as Array<ErrorResponse>);
    setSkalViseFeilmeldinger(true);
  };

  const buildClientSideErrors = (validerteData: ValiderteAapenInnsending, formData: Skjema): ValiderTekster[] => {
    const { lonnISykefravaeret, harRefusjonEndringer } = useBoundStore.getState();
    const errors: ValiderTekster[] = [];

    if (validerteData.success === false) {
      errors.push(
        ...validerteData.error.issues.map((issue: any) => ({
          text: issue.error ?? issue.message,
          felt: issue.path.join('.')
        }))
      );
    }

    const innsendingData = validerteData.success ? validerteData.data : undefined;

    const fullLonnIArbeidsgiverPerioden: LonnIArbeidsgiverperioden = {
      status: formData.fullLonn,
      utbetalt: innsendingData?.agp?.redusertLoennIAgp?.beloep,
      begrunnelse: innsendingData?.agp?.redusertLoennIAgp?.begrunnelse
    };

    const harForespurtArbeidsgiverperiode = true; // Alltid true for selvbestemt
    errors.push(
      ...checkCommonValidations(
        fullLonnIArbeidsgiverPerioden,
        harForespurtArbeidsgiverperiode,
        lonnISykefravaeret,
        harRefusjonEndringer,
        formData.bekreft_opplysninger,
        validerteData as SafeParseMinimal<MinimalData>
      )
    );
    return errors;
  };

  return async ({
    pathSlug,
    isDirtyForm,
    formData,
    erBegrensetForespoersel
  }: SendInnArbeidsgiverInitiertSkjemaParams) => {
    logEvent('skjema fullført', {
      tittel: 'Har trykket send',
      component: analyticsComponent
    });

    if (!isDirtyForm) {
      logEvent('skjema fullført', {
        tittel: 'Innsending uten endringer i skjema',
        component: analyticsComponent
      });

      logger.info('Innsending uten endringer i skjema');

      showErrors(byggIngenEndringFeil());
      return false;
    }

    const { selvbestemtType } = useBoundStore.getState();
    const validerteData = fyllAapenInnsending(formData, selvbestemtType, erBegrensetForespoersel);
    const errors = buildClientSideErrors(validerteData, formData);

    setSkalViseFeilmeldinger(true);

    if (errors.length > 0 || validerteData.success !== true) {
      fyllFeilmeldinger(errors);
      logger.warn(
        `Feil ved validering av skjema - Åpen innsending ${JSON.stringify(validerteData.error)} ${JSON.stringify(errors)}`
      );
      logEvent('skjemavalidering feilet', { tittel: 'Validering feilet', component: analyticsComponent });
      return false;
    }

    fyllFeilmeldinger([]);

    const innsending = { ...validerteData.data, selvbestemtId: isValidUUID(pathSlug) ? pathSlug : null };

    const URI = environment.innsendingAGInitiertUrl;

    return postInnsending({
      url: URI,
      body: innsending,
      analyticsComponent,
      onUnauthorized: () => innsendingFeiletIngenTilgang(true),
      onSuccess: async (body) => {
        const resultat = validerKvitteringsId(body, innsending.selvbestemtId);
        if ('feil' in resultat) {
          void safeTeamLogger.errorKunTeamlogg(
            {
              feilkode: 'kvitterings_id_ugyldig',
              aarsak: resultat.feil,
              innsending: innsending.selvbestemtId ? 'endring' : 'ny',
              selvbestemtId: resultat.verdi
            },
            'Innsendingen er mottatt, men responsen mangler en gyldig kvitterings-ID'
          );
          visManglendeKvittering();
          return;
        }
        const kvitteringsId = resultat.id;
        setKvitteringData(validerteData.data);
        setMottatt(new Date());
        if (skjemastatus === SkjemaStatus.SELVBESTEMT) {
          await router.push(`/kvittering/agi/${kvitteringsId}?fromSubmit=true`, `/kvittering/agi/${kvitteringsId}`);
        } else {
          await router.push(`/kvittering/${kvitteringsId}?fromSubmit=true`, `/kvittering/${kvitteringsId}`);
        }
      },
      mapValidationErrors,
      setErrorResponse: errorResponse,
      setShowErrorList: setSkalViseFeilmeldinger
    });
  };
}
