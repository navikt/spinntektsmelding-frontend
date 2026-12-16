import { Button, TextField } from '@navikt/ds-react';
import { useRouter } from 'next/navigation';
import { FormProvider, SubmitHandler, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';

import useBoundStore from '../../state/useBoundStore';
import { PersonnummerSchema } from '../../schema/PersonnummerSchema';
import { SelvbestemtTypeConst } from '../../schema/konstanter/selvbestemtType';
import formatRHFFeilmeldinger from '../../utils/formatRHFFeilmeldinger';
import FeilListe from '../../components/Feilsammendrag/FeilListe';
import VelgAarsak from '../../components/VelgAarsak/VelgAarsak';
import lokalStyling from '../../styles/initiering.module.css';
import logEvent from '../../utils/logEvent';
import InitieringLayout from '../../components/Initiering/InitieringLayout';

const skjemaFnrSchema = z.object({
  identitetsnummer: PersonnummerSchema,
  aarsakInnsending: z.enum(SelvbestemtTypeConst, {
    error: 'Du må velge en årsak til at du vil opprette inntektsmelding.'
  })
});

export default function InitieringSkjema() {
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
      case SelvbestemtTypeConst.IngenPasser:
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
      case SelvbestemtTypeConst.IkkeISaksoversikten:
      case SelvbestemtTypeConst.BehandlingsdagerMedAnnetSykefravaer:
      case SelvbestemtTypeConst.MedArbeidsforhold:
      default:
        setAarsakSelvbestemtInnsending(SelvbestemtTypeConst.MedArbeidsforhold);
        router.push('/initieringAnnet', { scroll: false });
    }
  };

  const legendVelgAarsak = 'Velg situasjonen som passer';

  const feilmeldinger = formatRHFFeilmeldinger(errors);
  return (
    <InitieringLayout bannertittel='Inntektsmelding sykepenger' sidetittel='Inntektsmelding'>
      Nav ber vanligvis om inntektsmelding når arbeidsgiverperioden er over og den ansatte har søkt om sykepenger.
      Situasjonene under er unntak der du må sende uten at Nav har bedt om det.
      <FormProvider {...methods}>
        <form className={`${lokalStyling.form} ${lokalStyling.startForm}`} onSubmit={handleSubmit(submitForm)}>
          <VelgAarsak legend={legendVelgAarsak} name='aarsakInnsending' />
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
