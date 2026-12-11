import { Button, InfoCard, TextField } from '@navikt/ds-react';
import { InformationSquareIcon } from '@navikt/aksel-icons';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { FormProvider, SubmitHandler, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';

import useBoundStore from '../../state/useBoundStore';
import { PersonnummerSchema } from '../../schema/PersonnummerSchema';
import { SelvbestemtTypeConst } from '../../schema/konstanter/selvbestemtType';
import { hentLaasteSelvbestemtAlternativer } from '../../utils/selvbestemtAlternativerSnapshot';
import formatRHFFeilmeldinger from '../../utils/formatRHFFeilmeldinger';
import FeilListe from '../Feilsammendrag/FeilListe';
import VelgAarsak from '../VelgAarsak/VelgAarsak';
import lokalStyling from '../../styles/initiering.module.css';
import logEvent from '../../utils/logEvent';
import InitieringLayout from './InitieringLayout';

export interface InitieringSkjemaProps {
  nyeSelvbestemteAlternativer: boolean;
  startNyInntektsmelding?: boolean;
}

const skjemaFnrSchema = z.object({
  identitetsnummer: PersonnummerSchema,
  aarsakInnsending: z.enum(SelvbestemtTypeConst, {
    error: 'Du må velge en årsak til at du vil opprette inntektsmelding.'
  })
});

export default function InitieringSkjema({
  nyeSelvbestemteAlternativer,
  startNyInntektsmelding = false
}: Readonly<InitieringSkjemaProps>) {
  const [alternativer, setAlternativer] = useState(() => ({
    startNyInntektsmelding,
    visNyeAlternativer: hentLaasteSelvbestemtAlternativer(nyeSelvbestemteAlternativer, startNyInntektsmelding)
  }));
  if (alternativer.startNyInntektsmelding !== startNyInntektsmelding) {
    setAlternativer({
      startNyInntektsmelding,
      visNyeAlternativer: hentLaasteSelvbestemtAlternativer(nyeSelvbestemteAlternativer, startNyInntektsmelding)
    });
  }

  type SkjemaFnr = z.infer<typeof skjemaFnrSchema>;
  const setIdentitetsnummer = useBoundStore((state) => state.setIdentitetsnummer);
  const setAarsakSelvbestemtInnsending = useBoundStore((state) => state.setAarsakSelvbestemtInnsending);
  const methods = useForm({ resolver: zodResolver(skjemaFnrSchema) });
  const {
    register,
    handleSubmit,
    formState: { errors }
  } = methods;

  const router = useRouter();
  useEffect(() => {
    if (!startNyInntektsmelding) return;
    const url = new URL(window.location.href);
    url.searchParams.delete('ny');
    router.replace(`/initiering${url.search}${url.hash}`, { scroll: false });
  }, [router, startNyInntektsmelding]);

  const submitForm: SubmitHandler<SkjemaFnr> = (skjemaData) => {
    setIdentitetsnummer(skjemaData.identitetsnummer);
    logEvent('skjemaspørsmål besvart', {
      skjemanavn: 'InitieringSkjema',
      skjemaId: 'InitieringSkjema',
      spørsmål: 'Årsak til at du vil opprette inntektsmelding.',
      svar: skjemaData.aarsakInnsending
    });
    switch (skjemaData.aarsakInnsending) {
      case SelvbestemtTypeConst.Kontrollundersoekelse:
      case SelvbestemtTypeConst.UtmeldtAaRegisteret:
      case SelvbestemtTypeConst.PapirSoeknad:
      case SelvbestemtTypeConst.UtenArbeidsforhold:
      case SelvbestemtTypeConst.RapporteresIkkeIAaRegisteret:
      case SelvbestemtTypeConst.Annet:
        setAarsakSelvbestemtInnsending(SelvbestemtTypeConst.UtenArbeidsforhold);
        router.push('/initieringFritatt', { scroll: false });
        return;
      case SelvbestemtTypeConst.Fisker:
        setAarsakSelvbestemtInnsending(SelvbestemtTypeConst.Fisker);
        router.push('/initieringFiskere', { scroll: false });
        return;
      case SelvbestemtTypeConst.KunBehandlingsdager:
      case SelvbestemtTypeConst.Behandlingsdager:
        setAarsakSelvbestemtInnsending(SelvbestemtTypeConst.Behandlingsdager);
        router.push('/initieringBehandlingsdager', { scroll: false });
        return;
      case SelvbestemtTypeConst.IngenPasser:
      case SelvbestemtTypeConst.IkkeISaksoversikten:
      case SelvbestemtTypeConst.BehandlingsdagerMedAnnetSykefravaer:
      case SelvbestemtTypeConst.MedArbeidsforhold:
      default:
        setAarsakSelvbestemtInnsending(SelvbestemtTypeConst.MedArbeidsforhold);
        router.push('/initieringAnnet', { scroll: false });
    }
  };

  const legendVelgAarsak = alternativer.visNyeAlternativer
    ? 'Velg situasjonen som passer'
    : 'Årsak til at du vil opprette inntektsmelding';

  const feilmeldinger = formatRHFFeilmeldinger(errors);
  return (
    <InitieringLayout
      bannertittel='Inntektsmelding sykepenger'
      sidetittel='Inntektsmelding'
      nyeSelvbestemteAlternativer={alternativer.visNyeAlternativer}
    >
      {alternativer.visNyeAlternativer ? (
        <>
          Nav ber vanligvis om inntektsmelding når arbeidsgiverperioden er over og den ansatte har søkt om sykepenger.
          Situasjonene under er unntak der du må sende uten at Nav har bedt om det.
        </>
      ) : (
        <InfoCard data-color='info'>
          <InfoCard.Header icon={<InformationSquareIcon aria-hidden />}>
            <InfoCard.Title>Du vil normalt få et varsel når Nav trenger inntektsmelding.</InfoCard.Title>
          </InfoCard.Header>
          <InfoCard.Content>
            Vi sender ut varsel når arbeidsgiverperioden er ferdig og den sykmeldte har sendt inn søknad om sykepenger.
            Hvis du ikke fått denne oppgaven og du mener at du skal levere inntektsmelding så er det mulig å opprette
            den manuelt.
          </InfoCard.Content>
        </InfoCard>
      )}
      <FormProvider {...methods}>
        <form className={`${lokalStyling.form} ${lokalStyling.startForm}`} onSubmit={handleSubmit(submitForm)}>
          <VelgAarsak
            legend={legendVelgAarsak}
            name='aarsakInnsending'
            visNyeAlternativer={alternativer.visNyeAlternativer}
          />
          <TextField
            label='Ansattes fødselsnummer'
            description='(ddmmååxxxxx)'
            className={lokalStyling.personnummer}
            {...register('identitetsnummer')}
            error={errors.identitetsnummer?.message as string}
          />
          <Button variant='primary' className={lokalStyling.primaryKnapp}>
            Neste
          </Button>
        </form>
      </FormProvider>
      <FeilListe skalViseFeilmeldinger={feilmeldinger.length > 0} feilmeldinger={feilmeldinger ?? []} />
    </InitieringLayout>
  );
}
