import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { axe } from 'jest-axe';
import userEvent from '@testing-library/user-event';
import { FormProvider, useForm } from 'react-hook-form';
import { useEffect } from 'react';
import React from 'react';

import Arbeidsgiverperiode from '../../../components/Arbeidsgiverperiode';
import { Periode } from '../../../state/state';
import { vi, expect, describe, beforeEach } from 'vitest';
import { SkjemaStatus } from '../../../state/useSkjemadataStore';
import useBoundStore from '../../../state/useBoundStore';
import { tilSkjemaperioder } from '../../../utils/arbeidsgiverperioder';
import parseIsoDate from '../../../utils/parseIsoDate';
import formatIsoDate from '../../../utils/formatIsoDate';
import type Datovelger from '../../../components/Datovelger';
import { zodResolver } from '@hookform/resolvers/zod';
import { createHovedskjemaSchema, HovedskjemaSchema } from '../../../schema/HovedskjemaSchema';
import { ApiPeriode } from '../../../schema/ApiPeriodeSchema';
import { z } from 'zod';

vi.mock('../../../components/Datovelger', () => ({
  default: ({
    label,
    defaultSelected,
    onDateChange,
    inputRef,
    onBlur,
    error,
    id
  }: React.ComponentProps<typeof Datovelger>) => (
    <>
      <input
        aria-label={label}
        id={id}
        ref={inputRef}
        value={formatIsoDate(defaultSelected) ?? ''}
        onBlur={onBlur}
        onChange={(event) => onDateChange?.(event.target.value ? parseIsoDate(event.target.value) : undefined)}
      />
      {error && <span>{error}</span>}
    </>
  )
}));

function TestWrapper({
  children,
  defaultValues = {}
}: Readonly<{
  children: React.ReactNode;
  defaultValues?: Record<string, unknown>;
}>) {
  const methods = useForm<z.input<typeof HovedskjemaSchema>, unknown, z.output<typeof HovedskjemaSchema>>({
    resolver: zodResolver(createHovedskjemaSchema(false)),
    defaultValues: {
      avsenderTlf: '12345678',
      refusjon: { beloepPerMaaned: 0, isEditing: false },
      bekreft_opplysninger: true,
      kreverRefusjon: 'Nei',
      agp: {
        perioder: React.isValidElement<{ arbeidsgiverperioder?: Periode[] }>(children)
          ? tilSkjemaperioder(children.props.arbeidsgiverperioder)
          : [],
        redusertLoennIAgp: {
          beloep: undefined,
          begrunnelse: undefined
        }
      },
      fullLonn: undefined,
      ...defaultValues
    }
  });
  const { getValues, setValue } = methods;
  useEffect(() => {
    getFormValues = getValues;
    setPerioder = (perioder) => setValue('agp.perioder', perioder, { shouldDirty: true });
  }, [getValues, setValue]);
  return (
    <FormProvider {...methods}>
      {children}
      <button type='button' onClick={methods.handleSubmit(() => {})}>
        Valider
      </button>
      <input type='hidden' {...methods.register('fullLonn')} />
    </FormProvider>
  );
}

const initialState = useBoundStore.getState();
const mockSetIsDirtyForm = vi.fn();
const mockOnTilbakestillArbeidsgiverperiode = vi.fn();
let getFormValues: () => unknown = () => ({});
let setPerioder: (perioder: ApiPeriode[]) => void = () => {};

describe('TidligereInntekt', () => {
  it('creates exactly one editable row when an empty employer period mounts in StrictMode', async () => {
    useBoundStore.setState({ endretArbeidsgiverperiode: true });
    render(
      <React.StrictMode>
        <TestWrapper>
          <Arbeidsgiverperiode
            arbeidsgiverperioder={[]}
            setIsDirtyForm={mockSetIsDirtyForm}
            skjemastatus={SkjemaStatus.FULL}
            onTilbakestillArbeidsgiverperiode={mockOnTilbakestillArbeidsgiverperiode}
            skalViseArbeidsgiverperiode={false}
            skalViseEgenmelding={false}
          />
        </TestWrapper>
      </React.StrictMode>
    );
    await waitFor(() => expect(screen.getAllByRole('textbox', { name: 'Fra' })).toHaveLength(1));
    expect(getFormValues()).toMatchObject({ agp: { perioder: [{ fom: '', tom: '' }] } });
    expect(useBoundStore.getState().arbeidsgiverperioder).toBeUndefined();
  });

  it('removes an invalid row and revalidates the remaining RHF periods without changing bootstrap state', async () => {
    const user = userEvent.setup();
    const perioder = [
      { fom: '2026-01-01', tom: '2026-01-16' },
      { fom: '2026-01-17', tom: '' }
    ];
    useBoundStore.setState({ endretArbeidsgiverperiode: true });
    render(
      <TestWrapper defaultValues={{ agp: { perioder, redusertLoennIAgp: null } }}>
        <Arbeidsgiverperiode
          arbeidsgiverperioder={[]}
          setIsDirtyForm={mockSetIsDirtyForm}
          skjemastatus={SkjemaStatus.FULL}
          onTilbakestillArbeidsgiverperiode={mockOnTilbakestillArbeidsgiverperiode}
          skalViseArbeidsgiverperiode={false}
          skalViseEgenmelding={false}
        />
      </TestWrapper>
    );
    await user.click(screen.getByRole('button', { name: 'Valider' }));
    expect(await screen.findByText('Ugyldig til dato')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Slett/ }));
    await waitFor(() => expect(screen.queryByText('Ugyldig til dato')).not.toBeInTheDocument());
    expect(getFormValues()).toMatchObject({ agp: { perioder: [perioder[0]] } });
    expect(useBoundStore.getState().arbeidsgiverperioder).toBeUndefined();
  });

  it('shows and clears the shared array error when a date is corrected', async () => {
    const user = userEvent.setup();
    useBoundStore.setState({ endretArbeidsgiverperiode: true });
    render(
      <TestWrapper
        defaultValues={{ agp: { perioder: [{ fom: '2026-01-01', tom: '2026-01-17' }], redusertLoennIAgp: null } }}
      >
        <Arbeidsgiverperiode
          arbeidsgiverperioder={[]}
          setIsDirtyForm={mockSetIsDirtyForm}
          skjemastatus={SkjemaStatus.FULL}
          onTilbakestillArbeidsgiverperiode={mockOnTilbakestillArbeidsgiverperiode}
          skalViseArbeidsgiverperiode={false}
          skalViseEgenmelding={false}
        />
      </TestWrapper>
    );
    await user.click(screen.getByRole('button', { name: 'Valider' }));
    expect(
      await screen.findByText(
        'Arbeidsgiverperioden er oppgitt til 17 dager, men kan ikke være mer enn 16 dager totalt.'
      )
    ).toBeInTheDocument();
    const tom = screen.getByRole('textbox', { name: 'Til' });
    fireEvent.change(tom, { target: { value: '2026-01-16' } });
    await waitFor(() =>
      expect(
        screen.queryByText('Arbeidsgiverperioden er oppgitt til 17 dager, men kan ikke være mer enn 16 dager totalt.')
      ).not.toBeInTheDocument()
    );
    expect(getFormValues()).toMatchObject({ agp: { perioder: [{ fom: '2026-01-01', tom: '2026-01-16' }] } });
  });

  beforeEach(() => {
    useBoundStore.setState(initialState, true);
    vi.clearAllMocks();
    getFormValues = () => ({});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should have no violations', async () => {
    const arbeidsgiverperiode: Array<Periode> = [{ fom: new Date(2025, 6, 6), tom: new Date(2025, 6, 16), id: '123' }];

    const { container } = render(
      <TestWrapper>
        <Arbeidsgiverperiode
          arbeidsgiverperioder={arbeidsgiverperiode}
          setIsDirtyForm={mockSetIsDirtyForm}
          skjemastatus={SkjemaStatus.FULL}
          onTilbakestillArbeidsgiverperiode={mockOnTilbakestillArbeidsgiverperiode}
          skalViseArbeidsgiverperiode={false}
          skalViseEgenmelding={true}
        />
      </TestWrapper>
    );

    const results = await axe(container);

    expect(results).toHaveNoViolations();
  });

  it('should be able to add periode', async () => {
    const user = userEvent.setup();
    const arbeidsgiverperiode: Array<Periode> = [{ fom: new Date(2025, 6, 6), tom: new Date(2025, 6, 16), id: '123' }];

    const { container } = render(
      <TestWrapper>
        <Arbeidsgiverperiode
          arbeidsgiverperioder={arbeidsgiverperiode}
          setIsDirtyForm={mockSetIsDirtyForm}
          skjemastatus={SkjemaStatus.FULL}
          onTilbakestillArbeidsgiverperiode={mockOnTilbakestillArbeidsgiverperiode}
          skalViseArbeidsgiverperiode={false}
          skalViseEgenmelding={true}
        />
      </TestWrapper>
    );

    await user.click(screen.getByText('Endre'));

    const leggTilKnapp = await screen.findByText('Legg til periode');
    expect(leggTilKnapp).toBeInTheDocument();

    const results = await axe(container);

    expect(results).toHaveNoViolations();
  });

  it('should give a warning when arbeidsgiverperiode is more than 16 days', async () => {
    const arbeidsgiverperiode: Array<Periode> = [{ fom: new Date(2025, 6, 6), tom: new Date(2025, 6, 24), id: '123' }];

    const { container } = render(
      <TestWrapper>
        <Arbeidsgiverperiode
          arbeidsgiverperioder={arbeidsgiverperiode}
          setIsDirtyForm={mockSetIsDirtyForm}
          skjemastatus={SkjemaStatus.FULL}
          onTilbakestillArbeidsgiverperiode={mockOnTilbakestillArbeidsgiverperiode}
          skalViseArbeidsgiverperiode={false}
          skalViseEgenmelding={true}
        />
      </TestWrapper>
    );

    const tekst = screen.getByText(
      'Arbeidsgiverperioden er oppgitt til 19 dager, men kan ikke være mer enn 16 dager totalt.'
    );

    expect(tekst).toBeInTheDocument();

    const results = await axe(container);

    expect(results).toHaveNoViolations();
  });

  it('should give a warning when arbeidsgiverperiode is empty', async () => {
    const arbeidsgiverperiode: Array<Periode> = [];

    const { container } = render(
      <TestWrapper>
        <Arbeidsgiverperiode
          arbeidsgiverperioder={arbeidsgiverperiode}
          setIsDirtyForm={mockSetIsDirtyForm}
          skjemastatus={SkjemaStatus.FULL}
          onTilbakestillArbeidsgiverperiode={mockOnTilbakestillArbeidsgiverperiode}
          skalViseArbeidsgiverperiode={false}
          skalViseEgenmelding={true}
        />
      </TestWrapper>
    );

    const tekst = screen.getByText(/Du har lagt inn arbeidsgiverperiode på 0 dager./);

    expect(tekst).toBeInTheDocument();

    const results = await axe(container);

    expect(results).toHaveNoViolations();
  });

  it('should be able to tilbakestille', async () => {
    const user = userEvent.setup();
    const arbeidsgiverperiode = undefined;

    const { container } = render(
      <TestWrapper>
        <Arbeidsgiverperiode
          arbeidsgiverperioder={arbeidsgiverperiode}
          setIsDirtyForm={mockSetIsDirtyForm}
          skjemastatus={SkjemaStatus.FULL}
          onTilbakestillArbeidsgiverperiode={mockOnTilbakestillArbeidsgiverperiode}
          skalViseArbeidsgiverperiode={true}
          skalViseEgenmelding={false}
        />
      </TestWrapper>
    );

    const tekst = screen.getByText(/Velg begrunnelse for kort arbeidsgiverperiode/);

    expect(tekst).toBeInTheDocument();

    await user.click(screen.getByText('Endre'));
    await user.click(screen.getByText('Tilbakestill'));

    const leggTilKnapp = await screen.findByText('Legg til periode');
    expect(leggTilKnapp).toBeInTheDocument();

    const results = await axe(container);

    expect(results).toHaveNoViolations();
  });

  it('should show egenmelding text when skalViseEgenmelding is true and skalViseArbeidsgiverperiode is false', async () => {
    const arbeidsgiverperiode: Array<Periode> = [{ fom: new Date(2025, 6, 6), tom: new Date(2025, 6, 16), id: '123' }];

    render(
      <TestWrapper>
        <Arbeidsgiverperiode
          arbeidsgiverperioder={arbeidsgiverperiode}
          setIsDirtyForm={mockSetIsDirtyForm}
          skjemastatus={SkjemaStatus.FULL}
          onTilbakestillArbeidsgiverperiode={mockOnTilbakestillArbeidsgiverperiode}
          skalViseArbeidsgiverperiode={false}
          skalViseEgenmelding={true}
        />
      </TestWrapper>
    );

    const egenmeldingTekst = screen.getByText(
      /Vi har brukt egenmeldinger og sykmeldingsperiode til å foreslå en arbeidsgiverperiode/
    );

    expect(egenmeldingTekst).toBeInTheDocument();
  });

  it('should not show egenmelding text when skalViseEgenmelding is false', async () => {
    const arbeidsgiverperiode: Array<Periode> = [{ fom: new Date(2025, 6, 6), tom: new Date(2025, 6, 16), id: '123' }];

    render(
      <TestWrapper>
        <Arbeidsgiverperiode
          arbeidsgiverperioder={arbeidsgiverperiode}
          setIsDirtyForm={mockSetIsDirtyForm}
          skjemastatus={SkjemaStatus.FULL}
          onTilbakestillArbeidsgiverperiode={mockOnTilbakestillArbeidsgiverperiode}
          skalViseArbeidsgiverperiode={false}
          skalViseEgenmelding={false}
        />
      </TestWrapper>
    );

    const egenmeldingTekst = screen.queryByText(
      /Vi har brukt egenmeldinger og sykmeldingsperiode til å foreslå en arbeidsgiverperiode/
    );

    expect(egenmeldingTekst).not.toBeInTheDocument();
  });

  it('should not show egenmelding text when skalViseArbeidsgiverperiode is true regardless of skalViseEgenmelding', async () => {
    const arbeidsgiverperiode: Array<Periode> = [{ fom: new Date(2025, 6, 6), tom: new Date(2025, 6, 16), id: '123' }];

    render(
      <TestWrapper>
        <Arbeidsgiverperiode
          arbeidsgiverperioder={arbeidsgiverperiode}
          setIsDirtyForm={mockSetIsDirtyForm}
          skjemastatus={SkjemaStatus.FULL}
          onTilbakestillArbeidsgiverperiode={mockOnTilbakestillArbeidsgiverperiode}
          skalViseArbeidsgiverperiode={true}
          skalViseEgenmelding={true}
        />
      </TestWrapper>
    );

    const egenmeldingTekst = screen.queryByText(
      /Vi har brukt egenmeldinger og sykmeldingsperiode til å foreslå en arbeidsgiverperiode/
    );

    expect(egenmeldingTekst).not.toBeInTheDocument();
  });

  it('should always show external link when arbeidsgiverperiode is not shown', async () => {
    const arbeidsgiverperiode: Array<Periode> = [{ fom: new Date(2025, 6, 6), tom: new Date(2025, 6, 16), id: '123' }];

    render(
      <TestWrapper>
        <Arbeidsgiverperiode
          arbeidsgiverperioder={arbeidsgiverperiode}
          setIsDirtyForm={mockSetIsDirtyForm}
          skjemastatus={SkjemaStatus.FULL}
          onTilbakestillArbeidsgiverperiode={mockOnTilbakestillArbeidsgiverperiode}
          skalViseArbeidsgiverperiode={false}
          skalViseEgenmelding={false}
        />
      </TestWrapper>
    );

    const eksternLink = screen.getByText('Les mer om arbeidsgiverperiode og hvordan denne beregnes.');

    expect(eksternLink).toBeInTheDocument();
  });

  it('should update the employer period state when toggling no employer period', async () => {
    const user = userEvent.setup();
    const arbeidsgiverperiode: Array<Periode> = [{ fom: new Date(2025, 6, 6), tom: new Date(2025, 6, 16), id: '123' }];

    render(
      <TestWrapper
        defaultValues={{
          agp: {
            perioder: tilSkjemaperioder(arbeidsgiverperiode),
            redusertLoennIAgp: { beloep: 500, begrunnelse: 'Annet' }
          }
        }}
      >
        <Arbeidsgiverperiode
          arbeidsgiverperioder={arbeidsgiverperiode}
          setIsDirtyForm={mockSetIsDirtyForm}
          skjemastatus={SkjemaStatus.FULL}
          onTilbakestillArbeidsgiverperiode={mockOnTilbakestillArbeidsgiverperiode}
          skalViseArbeidsgiverperiode={false}
          skalViseEgenmelding={false}
        />
      </TestWrapper>
    );

    await user.click(screen.getByText('Endre'));
    const noEmployerPeriodCheckbox = screen.getByRole('checkbox', {
      name: 'Det er ikke arbeidsgiverperiode i dette sykefraværet'
    });

    await user.click(noEmployerPeriodCheckbox);

    expect(useBoundStore.getState().arbeidsgiverperiodeDisabled).toBe(true);
    expect(getFormValues()).toMatchObject({ agp: { perioder: [] } });
    expect(getFormValues()).toMatchObject({ fullLonn: 'Nei' });
    expect(getFormValues()).toMatchObject({ agp: { redusertLoennIAgp: { beloep: 0, begrunnelse: 'Annet' } } });

    await user.click(noEmployerPeriodCheckbox);

    expect(useBoundStore.getState().arbeidsgiverperiodeDisabled).toBe(false);
    expect(useBoundStore.getState().fullLonnIArbeidsgiverPerioden?.status).toBe('Nei');
    expect(mockSetIsDirtyForm).toHaveBeenCalledWith(true);
  });

  it('should update short-period state for self-determined employer periods', () => {
    const shortArbeidsgiverperiode: Array<Periode> = [
      { fom: new Date(2025, 6, 6), tom: new Date(2025, 6, 16), id: '123' }
    ];
    const fullArbeidsgiverperiode: Array<Periode> = [
      { fom: new Date(2025, 6, 6), tom: new Date(2025, 6, 21), id: '123' }
    ];

    useBoundStore.setState({
      sykmeldingsperioder: [{ fom: new Date(2025, 6, 6), tom: new Date(2025, 6, 21), id: '123' }]
    });

    render(
      <TestWrapper>
        <Arbeidsgiverperiode
          arbeidsgiverperioder={shortArbeidsgiverperiode}
          setIsDirtyForm={mockSetIsDirtyForm}
          skjemastatus={SkjemaStatus.SELVBESTEMT}
          onTilbakestillArbeidsgiverperiode={mockOnTilbakestillArbeidsgiverperiode}
          skalViseArbeidsgiverperiode={false}
          skalViseEgenmelding={false}
        />
      </TestWrapper>
    );

    expect(useBoundStore.getState().arbeidsgiverperiodeKort).toBe(true);
    expect(useBoundStore.getState().fullLonnIArbeidsgiverPerioden?.status).toBe('Nei');
    expect(getFormValues()).toMatchObject({ fullLonn: 'Nei' });

    act(() => setPerioder(tilSkjemaperioder(fullArbeidsgiverperiode)));

    expect(useBoundStore.getState().arbeidsgiverperiodeKort).toBe(false);
    expect(useBoundStore.getState().fullLonnIArbeidsgiverPerioden?.status).toBeUndefined();
  });

  it('should update short-period state for self-determined employer periods, fullLonn should not be set when sykmeldingsperioder is missing', () => {
    const shortArbeidsgiverperiode: Array<Periode> = [
      { fom: new Date(2025, 6, 6), tom: new Date(2025, 6, 16), id: '123' }
    ];
    const fullArbeidsgiverperiode: Array<Periode> = [
      { fom: new Date(2025, 6, 6), tom: new Date(2025, 6, 21), id: '123' }
    ];

    render(
      <TestWrapper>
        <Arbeidsgiverperiode
          arbeidsgiverperioder={shortArbeidsgiverperiode}
          setIsDirtyForm={mockSetIsDirtyForm}
          skjemastatus={SkjemaStatus.SELVBESTEMT}
          onTilbakestillArbeidsgiverperiode={mockOnTilbakestillArbeidsgiverperiode}
          skalViseArbeidsgiverperiode={false}
          skalViseEgenmelding={false}
        />
      </TestWrapper>
    );

    expect(useBoundStore.getState().arbeidsgiverperiodeKort).toBe(true);
    expect(useBoundStore.getState().fullLonnIArbeidsgiverPerioden?.status).toBe('Nei');
    expect(getFormValues()).toMatchObject({ fullLonn: '' });

    act(() => setPerioder(tilSkjemaperioder(fullArbeidsgiverperiode)));

    expect(useBoundStore.getState().arbeidsgiverperiodeKort).toBe(false);
    expect(useBoundStore.getState().fullLonnIArbeidsgiverPerioden?.status).toBeUndefined();
  });
});
