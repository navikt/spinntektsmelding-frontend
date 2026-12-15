import { Button } from '@navikt/ds-react';
import { RadioCard, RadioCardGroup } from '@navikt/ds-react/PREVIEW';
import { useState } from 'react';
import { Controller, useFormContext } from 'react-hook-form';

import findErrorInRHFErrors from '../../utils/findErrorInRHFErrors';
import ensureValidHtmlId from '../../utils/ensureValidHtmlId';
import { SelvbestemtTypeConst } from '../../schema/konstanter/selvbestemtType';

import lokalStyling from './VelgAarsak.module.css';
import { ChevronDownIcon, ChevronUpIcon } from '@navikt/aksel-icons';
import { SurveyIngenPasser } from '../Initiering/SurveyIngenPasser';

interface VelgAarsakProps {
  legend: string;
  name: string;
}

export default function VelgAarsak({ legend, name }: Readonly<VelgAarsakProps>) {
  const {
    formState: { errors }
  } = useFormContext();

  const [visUtvidedeKategorier, setVisUtvidedeKategorier] = useState(false);

  const error = findErrorInRHFErrors(name, errors);

  const utvidedeKategorier = [
    {
      value: SelvbestemtTypeConst.RapporteresIkkeIAaRegisteret,
      label: 'Arbeidsforholdet rapporteres ikke i Aa-registeret',
      description: 'For eksempel ambassadeansatte, fisker med hyre eller varig tilrettelagt arbeid i ordinær virksomhet'
    },
    {
      value: SelvbestemtTypeConst.IkkeISaksoversikten,
      label: 'Du skal endre innsendt inntektsmelding, men den ligger ikke tilgjengelig i saksoversikten'
    },
    {
      value: SelvbestemtTypeConst.Kontrollundersoekelse,
      label: 'Kontrollundersøkelse som varer mer enn 24 timer'
    },
    {
      value: SelvbestemtTypeConst.IngenPasser,
      label: 'Ingen av situasjonene passer'
    }
  ];

  return (
    <Controller
      name={name}
      defaultValue={''}
      rules={{ required: 'Du må velge årsaken til at du vil sende inn her.' }}
      render={({ field }) => (
        <RadioCardGroup {...field} legend={legend} error={error} id={ensureValidHtmlId(name)}>
          <RadioCard
            value={SelvbestemtTypeConst.Under16DagerUtenOpptjeningstid}
            id={ensureValidHtmlId(field.name + '_Under16DagerUtenOpptjeningstid')}
          >
            Fraværet er under 16 dager og det er ikke fire ukers opptjeningstid
          </RadioCard>
          <RadioCard
            value={SelvbestemtTypeConst.Over16DagerMedEgenmeldingsdager}
            id={ensureValidHtmlId(field.name + '_Over16DagerMedEgenmeldingsdager')}
          >
            Fraværet er over 16 dager når alle egenmeldingsdagene regnes med
          </RadioCard>
          <RadioCard value={SelvbestemtTypeConst.PapirSoeknad} id={ensureValidHtmlId(field.name + '_PapirSoeknad')}>
            Den ansatte har sendt norsk eller utenlandsk søknad om sykepenger på papir
          </RadioCard>
          <RadioCard
            value={SelvbestemtTypeConst.KunBehandlingsdager}
            id={ensureValidHtmlId(field.name + '_KunBehandlingsdager')}
          >
            Arbeidsgiverperioden består kun av behandlingsdager
          </RadioCard>
          <RadioCard
            value={SelvbestemtTypeConst.BehandlingsdagerMedAnnetSykefravaer}
            id={ensureValidHtmlId(field.name + '_BehandlingsdagerMedAnnetSykefravaer')}
          >
            Arbeidsgiverperioden består av en kombinasjon av behandlingsdager og annet sykefravær
          </RadioCard>
          <RadioCard value={SelvbestemtTypeConst.Reisetilskudd} id={ensureValidHtmlId(field.name + '_Reisetilskudd')}>
            Sykmelding med reisetilskudd
          </RadioCard>
          <RadioCard
            value={SelvbestemtTypeConst.UtmeldtAaRegisteret}
            id={ensureValidHtmlId(field.name + '_UtmeldtAaRegisteret')}
          >
            Arbeidsforholdet er avsluttet i Aa-registeret
          </RadioCard>
          {utvidedeKategorier
            .filter((kategori) => visUtvidedeKategorier || kategori.value === field.value)
            .map((kategori) => (
              <RadioCard
                key={kategori.value}
                value={kategori.value}
                id={ensureValidHtmlId(field.name + '_' + kategori.value)}
                description={kategori.description}
              >
                {kategori.label}
              </RadioCard>
            ))}
          {field.value === SelvbestemtTypeConst.IngenPasser && <SurveyIngenPasser />}
          <Button
            type='button'
            variant='tertiary'
            aria-expanded={visUtvidedeKategorier}
            onClick={() => setVisUtvidedeKategorier((vis) => !vis)}
            icon={visUtvidedeKategorier ? <ChevronUpIcon aria-hidden='true' /> : <ChevronDownIcon aria-hidden='true' />}
            className={lokalStyling.toggleButton}
          >
            {visUtvidedeKategorier ? 'Vis færre situasjoner' : `Vis flere situasjoner (${utvidedeKategorier.length})`}
          </Button>
        </RadioCardGroup>
      )}
    />
  );
}
