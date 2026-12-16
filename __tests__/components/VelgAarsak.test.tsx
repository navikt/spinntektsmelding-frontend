import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import '@testing-library/jest-dom';
import { axe } from 'jest-axe';
import VelgAarsak from '../../components/VelgAarsak/VelgAarsak';

vi.mock('react-hook-form', () => ({
  Controller: ({ render }: { render: (props: { field: Record<string, unknown> }) => React.ReactNode }) =>
    render({
      field: {
        name: 'aarsak',
        value: '',
        onChange: () => {},
        onBlur: () => {}
      }
    }),
  useFormContext: () => ({
    formState: { errors: {} }
  })
}));

vi.mock('../../utils/findErrorInRHFErrors', () => ({
  default: vi.fn(() => undefined)
}));

describe('VelgAarsak', () => {
  const legend = 'Velg årsak';
  const name = 'aarsak';

  it('viser de sju hovedalternativene', () => {
    render(<VelgAarsak legend={legend} name={name} />);

    const alternativer = [
      ['Fraværet er under 16 dager og det er ikke fire ukers opptjeningstid', 'Under16DagerUtenOpptjeningstid'],
      ['Fraværet er over 16 dager når alle egenmeldingsdagene regnes med', 'Over16DagerMedEgenmeldingsdager'],
      ['Den ansatte har sendt norsk eller utenlandsk søknad om sykepenger på papir', 'PapirSoeknad'],
      ['Arbeidsgiverperioden består kun av behandlingsdager', 'KunBehandlingsdager'],
      [
        'Arbeidsgiverperioden består av en kombinasjon av behandlingsdager og annet sykefravær',
        'BehandlingsdagerMedAnnetSykefravaer'
      ],
      ['Sykmelding med reisetilskudd', 'Reisetilskudd'],
      ['Arbeidsforholdet er avsluttet i Aa-registeret', 'UtmeldtAaRegisteret']
    ];

    expect(screen.getByRole('radiogroup', { name: legend })).toBeInTheDocument();
    expect(screen.getAllByRole('radio')).toHaveLength(alternativer.length);
    for (const [label, value] of alternativer) {
      expect(screen.getByRole('radio', { name: label })).toHaveAttribute('value', value);
    }
    expect(screen.queryByRole('radio', { name: 'Fisker med hyre' })).not.toBeInTheDocument();
  });

  it('viser og skjuler de utvidede alternativene med riktig antall i knappeteksten', async () => {
    const user = userEvent.setup();
    render(<VelgAarsak legend={legend} name={name} />);

    const alternativer = [
      [
        'Du skal endre innsendt inntektsmelding, men den ligger ikke tilgjengelig i saksoversikten',
        'IkkeISaksoversikten'
      ],
      ['Arbeidsforholdet rapporteres ikke i Aa-registeret', 'RapporteresIkkeIAaRegisteret'],
      ['Kontrollundersøkelse som varer mer enn 24 timer', 'Kontrollundersoekelse'],
      ['Ingen av situasjonene passer', 'IngenPasser']
    ];
    const antallHovedalternativer = screen.getAllByRole('radio').length;
    const visFlere = screen.getByRole('button', { name: `Vis flere situasjoner (${alternativer.length})` });
    expect(visFlere).toHaveAttribute('aria-expanded', 'false');

    for (const [label] of alternativer) {
      expect(screen.queryByRole('radio', { name: label })).not.toBeInTheDocument();
    }

    await user.click(visFlere);

    expect(visFlere).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getAllByRole('radio')).toHaveLength(antallHovedalternativer + alternativer.length);
    for (const [label, value] of alternativer) {
      expect(screen.getByRole('radio', { name: label })).toHaveAttribute('value', value);
    }
    expect(
      screen.getByRole('radio', { name: 'Arbeidsforholdet rapporteres ikke i Aa-registeret' })
    ).toHaveAccessibleDescription(
      'For eksempel ambassadeansatte, fisker med hyre eller varig tilrettelagt arbeid i ordinær virksomhet'
    );

    await user.click(screen.getByRole('button', { name: 'Vis færre situasjoner' }));

    expect(screen.getAllByRole('radio')).toHaveLength(antallHovedalternativer);
    for (const [label] of alternativer) {
      expect(screen.queryByRole('radio', { name: label })).not.toBeInTheDocument();
    }
    expect(screen.getByRole('button', { name: `Vis flere situasjoner (${alternativer.length})` })).toHaveAttribute(
      'aria-expanded',
      'false'
    );
  });

  it('utvider og skjuler situasjoner uten å sende skjemaet', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(
      <form
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit();
        }}
      >
        <VelgAarsak legend={legend} name={name} />
        <button type='submit'>Send</button>
      </form>
    );

    await user.click(screen.getByRole('button', { name: 'Vis flere situasjoner (4)' }));
    expect(screen.getByRole('radio', { name: 'Ingen av situasjonene passer' })).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Vis færre situasjoner' }));
    expect(screen.queryByRole('radio', { name: 'Ingen av situasjonene passer' })).not.toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith();
  });

  it('should have no accessibility violations', async () => {
    const { container } = render(<VelgAarsak legend={legend} name={name} />);
    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });
});
