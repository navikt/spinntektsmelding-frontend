import parseIsoDate from '../../utils/parseIsoDate';
import formatDate from '../../utils/formatDate';
import styling from './Behandlingsdager.module.css';
import { Checkbox, CheckboxGroup } from '@navikt/ds-react';
import { useController, useFormContext, useWatch } from 'react-hook-form';
import { useEffect, useEffectEvent } from 'react';
import Feilmelding from '../Feilmelding';
import { HovedskjemaSchema } from '../../schema/HovedskjemaSchema';
import z from 'zod';
import ensureValidHtmlId from '../../utils/ensureValidHtmlId';
import findErrorInRHFErrors from '../../utils/findErrorInRHFErrors';

interface BehandlingsdagerProps {
  behandlingsdager?: string[];
}

type Skjema = z.infer<typeof HovedskjemaSchema>;

export function Behandlingsdager({ behandlingsdager }: Readonly<BehandlingsdagerProps>) {
  const {
    control,
    formState: { errors },
    setError,
    clearErrors
  } = useFormContext<Skjema>();

  const { field } = useController({ name: 'agp.perioder', control, defaultValue: [] });

  const agpFraSkjema = useWatch({ name: 'agp.perioder' });

  const onClearAgpPerioder = useEffectEvent(() => {
    clearErrors('agp.perioder');
  });

  const onSetError = useEffectEvent((...args: Parameters<typeof setError>) => {
    setError(...args);
  });

  const antallValgteDager = agpFraSkjema?.length;

  useEffect(() => {
    if (antallValgteDager !== undefined && antallValgteDager !== 12) {
      const feil = 'Du må velge 12 behandlingsdager i arbeidsgiverperioden.';
      onSetError('agp.perioder', { type: 'manual', message: feil });
    } else {
      onClearAgpPerioder();
    }
  }, [antallValgteDager]);

  if (!behandlingsdager || behandlingsdager.length === 0) {
    return null;
  }

  const selectedDates: string[] = (field.value ?? []).map((p: { fom: string }) => p.fom);

  const handleChange = (valgteDatoer: string[]) => {
    field.onChange(valgteDatoer.map((dag) => ({ fom: dag, tom: dag })));
  };

  return (
    <div className={styling.behandlingsdager} id={ensureValidHtmlId('agp.perioder')}>
      <CheckboxGroup legend='Behandlingsdager med arbeidsgiverperiode' value={selectedDates} onChange={handleChange}>
        <div className={styling.behandlingsdagerListe}>
          {behandlingsdager.map((dag) => (
            <Checkbox key={dag} value={dag}>
              {formatDate(parseIsoDate(dag))}
            </Checkbox>
          ))}
        </div>
      </CheckboxGroup>
      {errors.agp?.perioder && (
        <Feilmelding id='behandlingsdager-feil'>{findErrorInRHFErrors('agp.perioder', errors)}</Feilmelding>
      )}
    </div>
  );
}
