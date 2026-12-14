import lokalStyling from './Bruttoinntekt.module.css';
import formatCurrency from '../../utils/formatCurrency';
import formatDate from '../../utils/formatDate';
import { Button } from '@navikt/ds-react';
import SelectEndringBruttoinntekt from './SelectEndringBruttoinntekt';
import ButtonTilbakestill from '../ButtonTilbakestill/ButtonTilbakestill';
import { Inntekt } from '../../state/state';
import React, { Fragment, useEffect } from 'react';
import AarsakDetaljer from './AarsakDetaljer';
import { useFieldArray, useFormContext } from 'react-hook-form';
import stringishToNumber from '../../utils/stringishToNumber';
import findErrorInRHFErrors from '../../utils/findErrorInRHFErrors';
import ButtonSlette from '../ButtonSlette';
import ensureValidHtmlId from '../../utils/ensureValidHtmlId';
import NumberField from '../NumberField/NumberField';

interface AarsaksvelgerProps {
  bruttoinntekt?: Inntekt;
  handleResetMaanedsinntekt: (event: React.MouseEvent<HTMLButtonElement>) => void;
  visFeilmeldingTekst: (feilmelding: string) => string;
  bestemmendeFravaersdag?: Date;
  nyInnsending: boolean;
  kanIkkeTilbakestilles?: boolean;
}

export default function Aarsaksvelger({
  bruttoinntekt,
  handleResetMaanedsinntekt,
  bestemmendeFravaersdag,
  nyInnsending,
  kanIkkeTilbakestilles
}: Readonly<AarsaksvelgerProps>) {
  const handleLeggTilEndringAarsak = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    leggTilEndringsaarsak({});
  };

  const {
    formState: { errors },
    register,
    control
  } = useFormContext();

  const {
    fields,
    append: leggTilEndringsaarsak,
    remove: slettEndringsaarsak,
    replace: initialiserEndringsaarsaker
  } = useFieldArray({
    control,
    name: 'inntekt.endringAarsaker'
  });

  const beloepFeltnavn = 'inntekt.beloep';
  const beloepError = findErrorInRHFErrors(beloepFeltnavn, errors);

  useEffect(() => {
    if (fields.length === 0) {
      initialiserEndringsaarsaker([{}]);
    }
  }, [fields.length, initialiserEndringsaarsaker]);
  return (
    <div className={lokalStyling.endremaaanedsinntektwrapper}>
      {fields?.map((aarsak, key) => (
        <Fragment key={aarsak.id}>
          <div className={`${lokalStyling.endremaaanedsinntekt} ${lokalStyling.aarsaksrad}`}>
            {key === 0 && (
              <NumberField
                label={`Månedslønn ${formatDate(bestemmendeFravaersdag)}`}
                defaultValue={bruttoinntekt?.bruttoInntekt ? formatCurrency(bruttoinntekt.bruttoInntekt) : ''}
                id={ensureValidHtmlId('inntekt.beregnetInntekt')}
                error={beloepError}
                className={lokalStyling.bruttoinntektendringsbeloep}
                data-cy='inntekt-beloep-input'
                {...register('inntekt.beloep', {
                  setValueAs: (value) => stringishToNumber(value)
                })}
              />
            )}
            <div className={lokalStyling.selectEndringBruttoinntektWrapper}>
              <SelectEndringBruttoinntekt
                id={`inntekt.endringAarsaker.${key}.aarsak`}
                nyInnsending={nyInnsending}
                begrunnelserId={`inntekt.endringAarsaker`}
              />
            </div>

            <div className={lokalStyling.slettHandling}>
              <ButtonSlette
                className={lokalStyling.kontrollerknapp}
                onClick={() => slettEndringsaarsak(key)}
                title={'Slett'}
              />
            </div>
            {!kanIkkeTilbakestilles && key === 0 && (
              <div className={lokalStyling.tilbakestillHandling}>
                <ButtonTilbakestill className={lokalStyling.kontrollerknapp} onClick={handleResetMaanedsinntekt} />
              </div>
            )}
          </div>
          <AarsakDetaljer bestemmendeFravaersdag={bestemmendeFravaersdag} id={key.toString()} />
        </Fragment>
      ))}
      <Button variant='secondary' onClick={handleLeggTilEndringAarsak} className={lokalStyling.leggTilAarsak}>
        Legg til annen endringsårsak
      </Button>
    </div>
  );
}
