import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import '@testing-library/jest-dom';
import { axe } from 'jest-axe';
import VelgAarsak from '../../components/VelgAarsak/VelgAarsak';
// import VelgAarsak from './VelgAarsak';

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

  it('renders the legend and all radio options', () => {
    render(<VelgAarsak legend={legend} name={name} />);

    // RadioGroup should have the correct accessible name
    expect(screen.getByRole('radiogroup', { name: legend })).toBeInTheDocument();

    // Each radio option by its label
    expect(
      screen.getByLabelText(
        /Ansatte som ikke er registrert i Aa-registeret, eller ikke kan sende digital søknad om sykepenger/
      )
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/Fisker med hyre/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Annen årsak/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Enkeltstående behandlingsdager/)).toBeInTheDocument();
  });

  it('preserves the formatted accessible description for behandlingsdager', () => {
    render(<VelgAarsak legend={legend} name={name} />);

    const radio = screen.getByRole('radio', { name: 'Enkeltstående behandlingsdager' });
    const description = document.getElementById(radio.getAttribute('aria-describedby')!);

    expect(radio).toHaveAccessibleDescription(
      'Ansatt som har godkjent sykmelding og sendt søknad for enkeltstående behandlingsdager. ' +
        'Inneholder arbeidsgiverperioden en kombinasjon av behandlingsdager og annet sykefravær slik at den ' +
        'varer i 16 dager, må du velge Annen årsak og knytte inntektsmeldingen til søknaden for det ' +
        'ordinære sykefraværet og legge til behandlingsdagene og eventuelle egenmeldingsdager i arbeidsgiverperioden.'
    );
    expect(description?.querySelector('span')?.className).toContain('toppsetning');
    expect(description?.querySelector('em')).toHaveTextContent('Annen årsak');
  });

  it('beholder dagens fire alternativer når flagget er av', () => {
    render(<VelgAarsak legend={legend} name={name} visNyeAlternativer={false} />);

    expect(screen.getAllByRole('radio')).toHaveLength(4);
    expect(screen.queryByRole('button', { name: /Vis flere situasjoner/ })).not.toBeInTheDocument();
  });

  it('viser de sju nye hovedalternativene når flagget er på', () => {
    render(<VelgAarsak legend={legend} name={name} visNyeAlternativer />);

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
    render(<VelgAarsak legend={legend} name={name} visNyeAlternativer />);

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
        <VelgAarsak legend={legend} name={name} visNyeAlternativer />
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

  it.skip('allows selecting a radio option', async () => {
    render(<VelgAarsak legend={legend} name={name} />);

    // const fiskerRadio = screen.getByLabelText('Fisker med hyre') as HTMLInputElement;
    const fiskerRadio = screen.getByRole('radio', { name: /Fisker med hyre/i });

    await userEvent.click(fiskerRadio);
    expect(fiskerRadio).toBeChecked();
  });

  it('should have no accessibility violations', async () => {
    const { container } = render(<VelgAarsak legend={legend} name={name} />);
    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });
});
