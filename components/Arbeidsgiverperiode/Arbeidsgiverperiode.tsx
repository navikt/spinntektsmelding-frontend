import formatDate from '../../utils/formatDate';
import stringishToNumber from '../../utils/stringishToNumber';

import TextLabel from '../TextLabel';
import { BodyLong, Button, Checkbox, InfoCard } from '@navikt/ds-react';
import { InformationSquareIcon } from '@navikt/aksel-icons';
import useBoundStore from '../../state/useBoundStore';
import ButtonEndre from '../ButtonEndre';
import Periodevelger, { PeriodeParam } from '../Bruttoinntekt/Periodevelger';
import { Periode, YesNo } from '../../state/state';
import Heading3 from '../Heading3';
import lokalStyling from './Arbeidsgiverperiode.module.css';
import Feilmelding from '../Feilmelding';
import ButtonTilbakestill from '../ButtonTilbakestill/ButtonTilbakestill';
import LenkeEksternt from '../LenkeEksternt/LenkeEksternt';
import { useEffect, useEffectEvent, useMemo, useState } from 'react';
import logEvent from '../../utils/logEvent';
import { addDays, differenceInCalendarDays, differenceInDays, startOfDay, subYears } from 'date-fns';
import { SkjemaStatus } from '../../state/useSkjemadataStore';
import SelectBegrunnelseKortArbeidsgiverperiode from './SelectBegrunnelseKortArbeidsgiverperiode';
import finnArbeidsgiverperiode, {
  finnSammenhengendePeriodeManuellJustering
} from '../../utils/finnArbeidsgiverperiode';
import perioderInneholderHelgeopphold from '../../utils/perioderInneholderHelgeopphold';
import AlertBetvilerArbeidsevne from '../AlertBetvilerArbeidsevne/AlertBetvilerArbeidsevne';
import { finnSammenhengendePeriode } from '../../utils/finnBestemmendeFravaersdag';
import ensureValidHtmlId from '../../utils/ensureValidHtmlId';
import { useShallow } from 'zustand/react/shallow';
import NumberField from '../NumberField/NumberField';
import { Controller, useFieldArray, useFormContext, useWatch } from 'react-hook-form';
import findErrorInRHFErrors from '../../utils/findErrorInRHFErrors';
import useFeilmeldinger from '../../state/useFeilmeldinger';
import { z } from 'zod';
import { HovedskjemaSchema } from '../../schema/HovedskjemaSchema';
import { tilDatoperioder, tilSkjemaperioder } from '../../utils/arbeidsgiverperioder';
import formatIsoDate from '../../utils/formatIsoDate';

type Skjema = z.infer<typeof HovedskjemaSchema>;

interface ArbeidsgiverperiodeProps {
  arbeidsgiverperioder: Array<Periode> | undefined;
  setIsDirtyForm: (dirty: boolean) => void;
  skjemastatus: SkjemaStatus;
  onTilbakestillArbeidsgiverperiode: () => void;
  skalViseArbeidsgiverperiode: boolean;
  skalViseEgenmelding: boolean;
}

export default function Arbeidsgiverperiode({
  arbeidsgiverperioder: opprinneligePerioder,
  setIsDirtyForm,
  skjemastatus,
  onTilbakestillArbeidsgiverperiode,
  skalViseArbeidsgiverperiode,
  skalViseEgenmelding
}: Readonly<ArbeidsgiverperiodeProps>) {
  const {
    endretArbeidsgiverperiode,
    setEndreArbeidsgiverperiode,
    rekalkulerInntektFraArbeidsgiverperioder,
    begrunnelseRedusertUtbetaling,
    arbeidsgiverBetalerFullLonnIArbeidsgiverperioden,
    slettArbeidsgiverBetalerFullLonnIArbeidsgiverperioden,
    inngangFraKvittering,
    arbeidsgiverperiodeDisabled,
    setArbeidsgiverperiodeDisabled,
    setArbeidsgiverperiodeKort,
    sykmeldingsperioder,
    egenmeldingsperioder
  } = useBoundStore(
    useShallow((state) => ({
      endretArbeidsgiverperiode: state.endretArbeidsgiverperiode,
      setEndreArbeidsgiverperiode: state.setEndreArbeidsgiverperiode,
      rekalkulerInntektFraArbeidsgiverperioder: state.rekalkulerInntektFraArbeidsgiverperioder,
      begrunnelseRedusertUtbetaling: state.begrunnelseRedusertUtbetaling,
      arbeidsgiverBetalerFullLonnIArbeidsgiverperioden: state.arbeidsgiverBetalerFullLonnIArbeidsgiverperioden,
      slettArbeidsgiverBetalerFullLonnIArbeidsgiverperioden:
        state.slettArbeidsgiverBetalerFullLonnIArbeidsgiverperioden,
      inngangFraKvittering: state.inngangFraKvittering,
      arbeidsgiverperiodeDisabled: state.arbeidsgiverperiodeDisabled,
      setArbeidsgiverperiodeDisabled: state.setArbeidsgiverperiodeDisabled,
      setArbeidsgiverperiodeKort: state.setArbeidsgiverperiodeKort,
      sykmeldingsperioder: state.sykmeldingsperioder,
      egenmeldingsperioder: state.egenmeldingsperioder
    }))
  );

  const agpFeilmeldinger = useFeilmeldinger('agp.');

  const {
    control,
    register,
    setValue,
    resetField,
    getValues,
    trigger,
    formState: { errors, isSubmitted }
  } = useFormContext<Skjema>();
  const { fields, append, remove, replace } = useFieldArray({ control, name: 'agp.perioder' });
  const skjemaperioder = useWatch({ control, name: 'agp.perioder' });
  const arbeidsgiverperioder = useMemo(() => tilDatoperioder(skjemaperioder), [skjemaperioder]);
  const revaliderPerioder = useEffectEvent(() => {
    void trigger('agp.perioder');
  });
  useEffect(() => {
    if (isSubmitted) revaliderPerioder();
  }, [skjemaperioder, isSubmitted]);
  const sikreTomRad = useEffectEvent(() => {
    if (getValues('agp.perioder')?.length === 0) {
      append({ fom: '', tom: '' }, { shouldFocus: false });
    }
  });
  useEffect(() => {
    if (endretArbeidsgiverperiode && !arbeidsgiverperiodeDisabled && fields.length === 0) sikreTomRad();
  }, [endretArbeidsgiverperiode, arbeidsgiverperiodeDisabled, fields.length]);

  const [manuellEndring, setManuellEndring] = useState<boolean>(false);

  const analyticsComponent = 'Arbeidsgiverperiode';

  const brukteArbeidsgiverperioder = arbeidsgiverperiodeDisabled
    ? []
    : fields.map((field, index) => ({ ...arbeidsgiverperioder[index], id: field.id }));

  const antallDagerIArbeidsgiverperioderManuellJustering = (perioder: Array<Periode> | undefined) => {
    if (perioder === undefined) {
      return 0;
    }

    if (perioder.length === 0) {
      return 0;
    }

    let dagerTotalt = 0;

    const mergeDatePeriods = finnSammenhengendePeriodeManuellJustering(perioder);

    if (mergeDatePeriods.length === 0) {
      return 0;
    }

    mergeDatePeriods
      .filter((periode) => periode.fom && periode.tom)
      .forEach((periode) => {
        const justering = periode.fom === periode.tom ? 0 : 1;
        dagerTotalt = differenceInDays(periode.tom!, periode.fom!) + dagerTotalt + justering;
      });
    return dagerTotalt;
  };

  const antallDagerIArbeidsgiverperioder = (perioder: Array<Periode> | undefined) => {
    if (perioder === undefined) {
      return 0;
    }

    let dagerTotalt = 0;

    const mergeDatePeriods = finnSammenhengendePeriode(perioder);

    if (mergeDatePeriods.length === 0) {
      return 0;
    }

    mergeDatePeriods
      .filter((periode) => periode?.fom && periode?.tom)
      .forEach((periode) => {
        const justering = periode.fom === periode.tom ? 0 : 1;
        dagerTotalt = differenceInCalendarDays(periode.tom!, periode.fom!) + dagerTotalt + justering;
      });
    return dagerTotalt;
  };

  const clickSlettArbeidsgiverperiode = (periodeIndex: number) => {
    logEvent('knapp klikket', {
      tittel: 'Slett arbeidsgiverperiode',
      component: analyticsComponent
    });
    setIsDirtyForm(true);
    remove(periodeIndex);
    setEndreArbeidsgiverperiode(true);
    rekalkulerInntektFraArbeidsgiverperioder(tilDatoperioder(getValues('agp.perioder')));
  };

  const clickLeggTilArbeidsgiverperiodeHandler = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();

    logEvent('knapp klikket', {
      tittel: 'Legg til arbeidsgiverperiode',
      component: analyticsComponent
    });

    append({ fom: '', tom: '' });
    setEndreArbeidsgiverperiode(true);
    setIsDirtyForm(true);
  };

  const clickEndreArbeidsgiverperiodeHandler = (event: React.MouseEvent<HTMLButtonElement>) => {
    setManuellEndring(true);
    event.preventDefault();

    logEvent('knapp klikket', {
      tittel: 'Endre arbeidsgiverperiode',
      component: analyticsComponent
    });

    setEndreArbeidsgiverperiode(true);
    if (getValues('agp.perioder')?.length === 0) {
      append({ fom: '', tom: '' }, { shouldFocus: false });
    }
  };

  const tilbakestillPerioder = () => {
    const fravaer = sykmeldingsperioder ? sykmeldingsperioder.concat(egenmeldingsperioder ?? []) : egenmeldingsperioder;
    const perioder = fravaer ? finnArbeidsgiverperiode(fravaer) : opprinneligePerioder;
    replace(tilSkjemaperioder(perioder));
    rekalkulerInntektFraArbeidsgiverperioder(perioder ?? []);
    setEndreArbeidsgiverperiode(false);
  };

  const clickTilbakestillArbeidsgiverperiodeHandler = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();

    logEvent('knapp klikket', {
      tittel: 'Tilbakestill arbeidsgiverperiode',
      component: analyticsComponent
    });
    if (skalViseArbeidsgiverperiode) {
      onTilbakestillArbeidsgiverperiode();
    } else {
      setArbeidsgiverperiodeDisabled(false);
      tilbakestillPerioder();
      resetField('agp.redusertLoennIAgp.begrunnelse', { defaultValue: undefined });
      resetField('agp.redusertLoennIAgp.beloep', { defaultValue: undefined });
      resetField('fullLonn', { defaultValue: undefined });
    }
  };

  const setArbeidsgiverperiodeDatofelt = (periode: PeriodeParam | undefined, periodeIndex: number) => {
    if (arbeidsgiverperiodeDisabled) return;
    setIsDirtyForm(true);
    setValue(`agp.perioder.${periodeIndex}.fom`, formatIsoDate(periode?.fom) ?? '', {
      shouldDirty: true,
      shouldValidate: isSubmitted
    });
    setValue(`agp.perioder.${periodeIndex}.tom`, formatIsoDate(periode?.tom) ?? '', {
      shouldDirty: true,
      shouldValidate: isSubmitted
    });
    setEndreArbeidsgiverperiode(true);
    rekalkulerInntektFraArbeidsgiverperioder(tilDatoperioder(getValues('agp.perioder')));
  };

  const handleIngenArbeidsgiverperiodeChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setArbeidsgiverperiodeDisabled(event.target.checked);

    if (event.target.checked === true) {
      setValue('fullLonn', 'Nei');
      setValue('agp.redusertLoennIAgp.beloep', 0);
      replace([]);
      setEndreArbeidsgiverperiode(true);
    } else {
      resetField('fullLonn', { defaultValue: undefined });
      resetField('agp.redusertLoennIAgp.beloep', { defaultValue: undefined });
      resetField('agp.redusertLoennIAgp.begrunnelse', { defaultValue: undefined });
      slettArbeidsgiverBetalerFullLonnIArbeidsgiverperioden();
      setArbeidsgiverperiodeDisabled(false);
      if (skjemastatus !== SkjemaStatus.SELVBESTEMT) tilbakestillPerioder();
      else replace([{ fom: '', tom: '' }]);
      begrunnelseRedusertUtbetaling(undefined);
    }
    setIsDirtyForm(true);
  };

  const antallDager = useMemo(
    () =>
      manuellEndring
        ? antallDagerIArbeidsgiverperioderManuellJustering(arbeidsgiverperioder)
        : antallDagerIArbeidsgiverperioder(arbeidsgiverperioder),
    [arbeidsgiverperioder, manuellEndring]
  );

  const advarselLangPeriode =
    antallDager > 16
      ? `Arbeidsgiverperioden er oppgitt til ${antallDager} dager, men kan ikke være mer enn 16 dager totalt.`
      : '';

  const advarselKortPeriode =
    antallDager < 16 && !arbeidsgiverperiodeDisabled
      ? `Du har lagt inn arbeidsgiverperiode på ${antallDager} dager. Angi begrunnelse for kort arbeidsgiverperiode hvis dette er korrekt.`
      : '';

  const onArbeidsgiverBetalerFullLonnIArbeidsgiverperioden = useEffectEvent((value: YesNo) => {
    if (sykmeldingsperioder && sykmeldingsperioder.length > 0) {
      setValue('fullLonn', value);
    }
    arbeidsgiverBetalerFullLonnIArbeidsgiverperioden(value);
  });

  const onSlettArbeidsgiverBetalerFullLonnIArbeidsgiverperioden = useEffectEvent(() => {
    slettArbeidsgiverBetalerFullLonnIArbeidsgiverperioden();
  });

  const onSetArbeidsgiverperiodeKort = useEffectEvent((disabled: boolean) => {
    setArbeidsgiverperiodeKort(disabled);
  });

  const onSetArbeidsgiverperiodeDisabled = useEffectEvent((disabled: boolean) => {
    setValue('fullLonn', disabled ? 'Nei' : undefined);
    setArbeidsgiverperiodeDisabled(disabled);
  });

  useEffect(() => {
    if (skjemastatus === SkjemaStatus.SELVBESTEMT) {
      onSetArbeidsgiverperiodeKort(antallDager < 16 && !arbeidsgiverperiodeDisabled);
      if (antallDager < 16) {
        onArbeidsgiverBetalerFullLonnIArbeidsgiverperioden('Nei');
      } else {
        onSlettArbeidsgiverBetalerFullLonnIArbeidsgiverperioden();
      }
    }
  }, [antallDager, skjemastatus, arbeidsgiverperiodeDisabled]);

  const onResetField = useEffectEvent((field: Parameters<typeof resetField>[0]) => {
    resetField(field, { defaultValue: undefined });
  });

  useEffect(() => {
    if (arbeidsgiverperioder && arbeidsgiverperioder?.length > 0) {
      onSetArbeidsgiverperiodeKort(antallDager < 16);
    }
    if (!manuellEndring || arbeidsgiverperiodeDisabled) {
      return;
    }

    if (arbeidsgiverperioder && arbeidsgiverperioder?.length > 0) {
      if (antallDager < 16) {
        onArbeidsgiverBetalerFullLonnIArbeidsgiverperioden('Nei');
      } else {
        onSlettArbeidsgiverBetalerFullLonnIArbeidsgiverperioden();
        onResetField('agp.redusertLoennIAgp.begrunnelse');
        onResetField('agp.redusertLoennIAgp.beloep');
        onResetField('fullLonn');
      }
    }
  }, [antallDager, arbeidsgiverperioder, manuellEndring, arbeidsgiverperiodeDisabled]);

  const advarselOppholdHelg = useMemo(() => {
    if (arbeidsgiverperioder && arbeidsgiverperioder?.length > 1) {
      if (perioderInneholderHelgeopphold(arbeidsgiverperioder)) {
        return 'Normalt inkluderes lørdag og søndag i arbeidsgiverperioden uansett om arbeid  i helgen har vært planlagt eller ikke. Du skal kun legge inn opphold i arbeidsgiverperioden i helgen de dagene den ansatte har vært på jobb.';
      }
    }
    return '';
  }, [arbeidsgiverperioder]);

  useEffect(() => {
    if (inngangFraKvittering && arbeidsgiverperioder?.length === 0) {
      onSetArbeidsgiverperiodeDisabled(true);
    }
  }, [inngangFraKvittering, arbeidsgiverperioder]);

  const betvilerArbeidsevne =
    useWatch({ control, name: 'agp.redusertLoennIAgp.begrunnelse' }) === 'BetvilerArbeidsufoerhet';

  const minFomDate = useMemo(() => {
    const fireAarSiden = startOfDay(subYears(new Date(), 10));
    if (skalViseArbeidsgiverperiode && sykmeldingsperioder && sykmeldingsperioder.length > 0) {
      const perioder = sykmeldingsperioder.concat(egenmeldingsperioder ?? []);
      const minFom = perioder.reduce<Date | undefined>((acc, periode) => {
        if (!periode.fom) {
          return acc;
        }
        if (!acc || periode.fom < acc) {
          return periode.fom;
        }
        return acc;
      }, undefined);
      return addDays(minFom ?? fireAarSiden, 1);
    }
    return fireAarSiden;
  }, [skalViseArbeidsgiverperiode, sykmeldingsperioder, egenmeldingsperioder]);

  const maxTomDate = useMemo(() => {
    if (skalViseArbeidsgiverperiode) {
      return sykmeldingsperioder && sykmeldingsperioder.length > 0 ? sykmeldingsperioder.at(-1)?.tom! : undefined;
    }
    return undefined;
  }, [skalViseArbeidsgiverperiode, sykmeldingsperioder]);

  return (
    <>
      <Heading3 unPadded id='arbeidsgiverperioder'>
        Arbeidsgiverperiode
      </Heading3>
      {!skalViseArbeidsgiverperiode && (
        <BodyLong>
          {skalViseEgenmelding && (
            <>
              Vi har brukt egenmeldinger og sykmeldingsperiode til å foreslå en arbeidsgiverperiode. Hvis dette er feil
              må du endre perioden.{' '}
            </>
          )}
          <LenkeEksternt href='https://www.nav.no/arbeidsgiver/sykepenger-i-arbeidsgiverperioden#arbeidsgiverperioden'>
            Les mer om arbeidsgiverperiode og hvordan denne beregnes.
          </LenkeEksternt>
        </BodyLong>
      )}
      {skalViseArbeidsgiverperiode && (
        <>
          <BodyLong>
            Vi trenger ikke informasjon om arbeidsgiverperioden for denne sykmeldingen. Sykmeldingen er en forlengelse
            av en tidligere sykeperiode. Hvis du mener dette er feil og at det skal være arbeidsgiverperiode kan du
            endre dette.
          </BodyLong>
          <InfoCard data-color='info' className={lokalStyling.infoAlert}>
            <InfoCard.Message icon={<InformationSquareIcon aria-hidden />}>
              <p>
                Arbeidsgiverperiode skal fylles ut hvis sykmeldt har arbeidet i sykmeldingsperioden slik at første dag
                med sykefravær er mer enn 16 dager etter forrige sykefravær.
              </p>
              <p>
                Hvis arbeidsgiverperioden er den samme som tidligere sykmeldingsperiode så skal arbeidsgiverperioden
                ikke fylles ut. Da skal inntektsmeldingen sendes uten arbeidsgiverperiode.
              </p>
            </InfoCard.Message>
          </InfoCard>
        </>
      )}
      {brukteArbeidsgiverperioder?.map((periode, periodeIndex) => {
        const onRangeChange = (oppdatertPeriode: PeriodeParam | undefined) =>
          setArbeidsgiverperiodeDatofelt(oppdatertPeriode, periodeIndex);
        const onSlettRad = () => clickSlettArbeidsgiverperiode(periodeIndex);

        return (
          <div key={periode.id} className={lokalStyling.dateWrapper}>
            {!endretArbeidsgiverperiode && (
              <div className={lokalStyling.endrearbeidsgiverperiode}>
                <div className={lokalStyling.datepickerEscape}>
                  <TextLabel data-cy={`arbeidsgiverperiode-${periodeIndex}-fra`}>Fra</TextLabel>
                  <div
                    data-cy={`arbeidsgiverperiode-${periodeIndex}-fra-dato`}
                    id={ensureValidHtmlId(`agp.perioder.${periodeIndex}.fom`)}
                  >
                    {formatDate(periode.fom)}
                  </div>
                </div>
                <div className={lokalStyling.datepickerEscape}>
                  <TextLabel data-cy={`arbeidsgiverperiode-${periodeIndex}-til`}>Til</TextLabel>
                  <div
                    data-cy={`arbeidsgiverperiode-${periodeIndex}-til-dato`}
                    id={ensureValidHtmlId(`agp.perioder.${periodeIndex}.tom`)}
                  >
                    {formatDate(periode.tom)}
                  </div>
                </div>
              </div>
            )}
            {endretArbeidsgiverperiode && (
              <Controller
                name={`agp.perioder.${periodeIndex}.fom`}
                control={control}
                render={({ field: fomField }) => (
                  <Controller
                    name={`agp.perioder.${periodeIndex}.tom`}
                    control={control}
                    render={({ field: tomField }) => (
                      <Periodevelger
                        fomTekst='Fra'
                        fomID={`agp.perioder.${periodeIndex}.fom`}
                        fomError={findErrorInRHFErrors(`agp.perioder.${periodeIndex}.fom`, errors)}
                        tomTekst='Til'
                        tomID={`agp.perioder.${periodeIndex}.tom`}
                        tomError={findErrorInRHFErrors(`agp.perioder.${periodeIndex}.tom`, errors)}
                        fomRef={fomField.ref}
                        tomRef={tomField.ref}
                        onFomBlur={fomField.onBlur}
                        onTomBlur={tomField.onBlur}
                        onRangeChange={onRangeChange}
                        defaultRange={periode}
                        kanSlettes={periodeIndex > 0}
                        periodeId={periodeIndex.toString()}
                        onSlettRad={onSlettRad}
                        toDate={maxTomDate ?? new Date()}
                        fromDate={minFomDate}
                        defaultMonth={
                          periodeIndex > 0
                            ? brukteArbeidsgiverperioder?.[periodeIndex - 1].tom
                            : (sykmeldingsperioder?.[0].fom ?? undefined)
                        }
                      />
                    )}
                  />
                )}
              />
            )}
          </div>
        );
      })}
      {(!brukteArbeidsgiverperioder || brukteArbeidsgiverperioder?.length === 0) && (
        <>
          {!endretArbeidsgiverperiode && (
            <div className={lokalStyling.endrearbeidsgiverperiode}>
              <div className={lokalStyling.datepickerEscape}>
                <TextLabel data-cy={`arbeidsgiverperiode-1-fra`}>Fra</TextLabel>
                <div data-cy={`arbeidsgiverperiode-1-fra-dato`} id={ensureValidHtmlId(`arbeidsgiverperioder[1].fom`)}>
                  -
                </div>
              </div>
              <div className={lokalStyling.datepickerEscape}>
                <TextLabel data-cy={`arbeidsgiverperiode-1-til`}>Til</TextLabel>
                <div data-cy={`arbeidsgiverperiode-1-til-dato`} id={ensureValidHtmlId(`arbeidsgiverperioder[1].tom`)}>
                  -
                </div>
              </div>
            </div>
          )}
        </>
      )}
      {!endretArbeidsgiverperiode && (
        <div className={lokalStyling.endreknapp}>
          <ButtonEndre
            onClick={(event) => clickEndreArbeidsgiverperiodeHandler(event)}
            data-cy='endre-arbeidsgiverperiode'
          />
        </div>
      )}
      {advarselOppholdHelg.length > 0 && (
        <InfoCard data-color='info' id={ensureValidHtmlId('arbeidsgiverperioder-helg')}>
          <InfoCard.Message icon={<InformationSquareIcon aria-hidden />}>{advarselOppholdHelg}</InfoCard.Message>
        </InfoCard>
      )}
      {advarselLangPeriode.length > 0 && (
        <Feilmelding id={ensureValidHtmlId('agp.perioder')}>{advarselLangPeriode}</Feilmelding>
      )}
      {(findErrorInRHFErrors('agp.perioder', errors) || agpFeilmeldinger['agp.perioder']) &&
        advarselLangPeriode.length === 0 && (
          <Feilmelding id={ensureValidHtmlId('agp.perioder')}>
            {findErrorInRHFErrors('agp.perioder', errors) ?? agpFeilmeldinger['agp.perioder']}
          </Feilmelding>
        )}
      {advarselKortPeriode.length > 0 && (
        <span className={lokalStyling.arbeidsgiverKortPeriode} id={ensureValidHtmlId('arbeidsgiverperiode-kort-feil')}>
          {advarselKortPeriode}
        </span>
      )}
      {advarselKortPeriode.length > 0 && !arbeidsgiverperiodeDisabled && (
        <>
          <div className={lokalStyling.wrapperUtbetaling}>
            <NumberField
              className={lokalStyling.refusjonBeloep}
              label='Utbetalt under arbeidsgiverperiode'
              {...register('agp.redusertLoennIAgp.beloep', { setValueAs: stringishToNumber })}
              id={ensureValidHtmlId('agp.redusertLoennIAgp.beloep')}
              error={findErrorInRHFErrors('agp.redusertLoennIAgp.beloep', errors)}
            />
            <Controller
              name='agp.redusertLoennIAgp.begrunnelse'
              control={control}
              render={({ field }) => (
                <SelectBegrunnelseKortArbeidsgiverperiode
                  onChangeBegrunnelse={field.onChange}
                  value={field.value}
                  error={findErrorInRHFErrors('agp.redusertLoennIAgp.begrunnelse', errors)}
                />
              )}
            />
          </div>
          {betvilerArbeidsevne && <AlertBetvilerArbeidsevne />}
        </>
      )}
      {endretArbeidsgiverperiode && !skalViseArbeidsgiverperiode && (
        <>
          <Checkbox
            value='IngenPeriode'
            onChange={handleIngenArbeidsgiverperiodeChange}
            checked={arbeidsgiverperiodeDisabled}
          >
            Det er ikke arbeidsgiverperiode i dette sykefraværet
          </Checkbox>
          {arbeidsgiverperiodeDisabled && (
            <>
              <Controller
                name='agp.redusertLoennIAgp.begrunnelse'
                control={control}
                render={({ field }) => (
                  <SelectBegrunnelseKortArbeidsgiverperiode
                    onChangeBegrunnelse={field.onChange}
                    value={field.value}
                    error={findErrorInRHFErrors('agp.redusertLoennIAgp.begrunnelse', errors)}
                    label='Velg begrunnelse'
                  />
                )}
              />
              {betvilerArbeidsevne && <AlertBetvilerArbeidsevne />}
            </>
          )}
        </>
      )}
      {endretArbeidsgiverperiode && !arbeidsgiverperiodeDisabled && (
        <div className={lokalStyling.endreknapper}>
          <Button
            variant='secondary'
            className={lokalStyling.leggTilKnapp}
            onClick={(event) => clickLeggTilArbeidsgiverperiodeHandler(event)}
          >
            Legg til periode
          </Button>
          <ButtonTilbakestill onClick={clickTilbakestillArbeidsgiverperiodeHandler} />
        </div>
      )}
    </>
  );
}
