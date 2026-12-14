import { render, screen, fireEvent } from '@testing-library/react';
import { vi, Mock } from 'vitest';
import { axe } from 'jest-axe';
import useBoundStore from '../../state/useBoundStore';
import RefusjonArbeidsgiver from '../../components/RefusjonArbeidsgiver';
import parseIsoDate from '../../utils/parseIsoDate';
import { FormProvider, useForm, useWatch } from 'react-hook-form';
import formatIsoDate from '../../utils/formatIsoDate';
import type Datovelger from '../../components/Datovelger';

vi.mock('../../components/Datovelger', () => ({
  default: ({ fromDate, label }: React.ComponentProps<typeof Datovelger>) => (
    <input aria-label={label} data-min-date={formatIsoDate(fromDate)} />
  )
}));

vi.mock('../../state/useBoundStore', () => ({
  __esModule: true,
  default: vi.fn(),
  useBoundStore: vi.fn()
}));

const { default: actualUseBoundStore } =
  await vi.importActual<typeof import('../../state/useBoundStore')>('../../state/useBoundStore');

// Wrapper-komponent for å gi FormProvider context
function TestWrapper({
  children,
  defaultValues = {}
}: Readonly<{
  children: React.ReactNode;
  defaultValues?: Record<string, unknown>;
}>) {
  const methods = useForm({
    defaultValues: {
      refusjon: {
        beloepPerMaaned: 500000,
        isEditing: false,
        harEndringer: undefined,
        endringer: []
      },
      kreverRefusjon: undefined,
      agp: {
        fullLonn: undefined,
        utbetalt: undefined,
        begrunnelse: undefined
      },
      ...defaultValues
    }
  });

  return <FormProvider {...methods}>{children}</FormProvider>;
}

function BeloepValueProbe() {
  const value = useWatch({ name: 'agp.redusertLoennIAgp.beloep' });

  return <div data-testid='agp-redusert-loenn-beloep'>{String(value ?? '')}</div>;
}

function buildState(overrides: Partial<Record<string, any>> = {}) {
  return {
    ...actualUseBoundStore.getState(),
    arbeidsgiverperioder: [
      { id: '1', fom: parseIsoDate('2023-10-11'), tom: parseIsoDate('2023-10-16') },
      { id: '2', fom: parseIsoDate('2023-10-01'), tom: parseIsoDate('2023-10-10') }
    ],
    arbeidsgiverperiodeDisabled: false,
    arbeidsgiverperiodeKort: false,
    sykmeldingsperioder: [],
    egenmeldingsperioder: [],
    ...overrides
  };
}

describe('RefusjonArbeidsgiver', () => {
  it('uses the RHF employer period rather than bootstrap dates for the earliest refund change', async () => {
    const state = buildState();
    vi.mocked(useBoundStore).mockImplementation((selector) => selector(state));
    render(
      <TestWrapper
        defaultValues={{
          kreverRefusjon: 'Ja',
          refusjon: { harEndringer: 'Ja', endringer: [] },
          agp: { perioder: [{ fom: '2024-12-06', tom: '2024-12-21' }] }
        }}
      >
        <RefusjonArbeidsgiver skalViseArbeidsgiverperiode />
      </TestWrapper>
    );
    expect(await screen.findByLabelText('Dato for endring')).toHaveAttribute('data-min-date', '2024-12-22');
  });

  it('should show full lønn radio when skalViseArbeidsgiverperiode is true', () => {
    const state = buildState();
    (useBoundStore as unknown as unknown as Mock).mockImplementation((fn) => fn(state));

    render(
      <TestWrapper defaultValues={{ agp: { fullLonn: 'Nei' } }}>
        <RefusjonArbeidsgiver skalViseArbeidsgiverperiode={true} />
      </TestWrapper>
    );

    expect(screen.getByText(/Betaler arbeidsgiver ut full lønn i arbeidsgiverperioden/)).toBeInTheDocument();
  });

  it('should show utbetalt field when agp.fullLonn is Nei', () => {
    const state = buildState();
    (useBoundStore as unknown as unknown as Mock).mockImplementation((fn) => fn(state));

    render(
      <TestWrapper defaultValues={{ fullLonn: 'Nei' }}>
        <RefusjonArbeidsgiver skalViseArbeidsgiverperiode={true} />
      </TestWrapper>
    );

    const textField = screen.getByLabelText('Utbetalt under arbeidsgiverperiode');
    expect(textField).toBeInTheDocument();
  });

  it('should show a warning when sykefravaer betviles', () => {
    vi.clearAllMocks();
    const state = buildState();
    (useBoundStore as unknown as unknown as Mock).mockImplementation((fn) => fn(state));

    render(
      <TestWrapper
        defaultValues={{ fullLonn: 'Nei', agp: { redusertLoennIAgp: { begrunnelse: 'BetvilerArbeidsufoerhet' } } }}
      >
        <RefusjonArbeidsgiver skalViseArbeidsgiverperiode={true} />
      </TestWrapper>
    );

    expect(screen.getByText(/Innen 14 dager må du sende et brev til Nav/)).toBeInTheDocument();
  });

  it('should update utbetalt when text field is changed', () => {
    const state = buildState();
    (useBoundStore as unknown as unknown as Mock).mockImplementation((fn) => fn(state));

    render(
      <TestWrapper defaultValues={{ fullLonn: 'Nei' }}>
        <RefusjonArbeidsgiver skalViseArbeidsgiverperiode />
      </TestWrapper>
    );

    const belopInput = screen.getByLabelText(/Utbetalt under arbeidsgiverperiode/i);
    fireEvent.change(belopInput, { target: { value: '12345' } });

    expect(belopInput).toHaveValue('12345');
  });

  it('should convert norwegian decimal input for utbetalt field', () => {
    const state = buildState();
    (useBoundStore as unknown as unknown as Mock).mockImplementation((fn) => fn(state));

    render(
      <TestWrapper defaultValues={{ fullLonn: 'Nei' }}>
        <RefusjonArbeidsgiver skalViseArbeidsgiverperiode />
        <BeloepValueProbe />
      </TestWrapper>
    );

    const belopInput = screen.getByLabelText(/Utbetalt under arbeidsgiverperiode/i);
    fireEvent.change(belopInput, { target: { value: '123,45' } });

    expect(belopInput).toHaveValue('123,45');
    expect(screen.getByTestId('agp-redusert-loenn-beloep')).toHaveTextContent('123.45');
  });

  it('handles agp.fullLonn = Ja path without showing utbetalt field', () => {
    const state = buildState();
    (useBoundStore as unknown as unknown as Mock).mockImplementation((fn) => fn(state));

    render(
      <TestWrapper defaultValues={{ agp: { fullLonn: 'Ja' } }}>
        <RefusjonArbeidsgiver skalViseArbeidsgiverperiode />
      </TestWrapper>
    );

    expect(screen.queryByLabelText(/Utbetalt under arbeidsgiverperiode/i)).toBeNull();
  });

  it('should show refusjon fields when lonnISykefravaeret is Ja', () => {
    const state = buildState();
    (useBoundStore as unknown as unknown as Mock).mockImplementation((fn) => fn(state));

    render(
      <TestWrapper defaultValues={{ kreverRefusjon: 'Ja' }}>
        <RefusjonArbeidsgiver skalViseArbeidsgiverperiode />
      </TestWrapper>
    );

    expect(screen.getByText(/Er det endringer i refusjonsbeløpet/)).toBeInTheDocument();
  });

  it('should not show refusjon fields when lonnISykefravaeret is Nei', () => {
    const state = buildState();
    (useBoundStore as unknown as unknown as Mock).mockImplementation((fn) => fn(state));

    render(
      <TestWrapper defaultValues={{ kreverRefusjon: 'Nei' }}>
        <RefusjonArbeidsgiver skalViseArbeidsgiverperiode />
      </TestWrapper>
    );

    expect(screen.queryByText(/Er det endringer i refusjonsbeløpet/)).toBeNull();
  });

  it('should have no accessibility violations', async () => {
    const state = buildState();
    (useBoundStore as unknown as unknown as Mock).mockImplementation((fn) => fn(state));

    const { container } = render(
      <TestWrapper defaultValues={{ agp: { fullLonn: 'Nei' }, kreverRefusjon: 'Ja' }}>
        <RefusjonArbeidsgiver skalViseArbeidsgiverperiode={true} />
      </TestWrapper>
    );
    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });
});
