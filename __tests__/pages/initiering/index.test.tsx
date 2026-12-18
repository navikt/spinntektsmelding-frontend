import { cleanup, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import userEvent from '@testing-library/user-event';
import { useRouter } from 'next/navigation';
import Initiering from '../../../pages/initiering';
import { vi } from 'vitest';
import testFnr from '../../../mockdata/testFnr';
import useBoundStore from '../../../state/useBoundStore';
import { renderToString } from 'react-dom/server';

vi.mock('next/navigation', () => ({ useRouter: vi.fn() }));

describe('Initiering Page', () => {
  const pushMock = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useRouter).mockReturnValue({
      push: pushMock,
      replace: vi.fn(),
      back: vi.fn(),
      bfcacheId: 'initiering',
      forward: vi.fn(),
      refresh: vi.fn(),
      prefetch: vi.fn()
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('viser skjemaet ved serverrendering', () => {
    const html = renderToString(<Initiering />);

    expect(html).toContain('Velg situasjonen som passer');
    expect(html).toContain('type="radio"');
  });

  it('renders the page heading and form in a single main landmark', () => {
    render(<Initiering />);

    const main = screen.getByRole('main');
    expect(main).toContainElement(
      screen.getByRole('heading', {
        level: 1,
        name: 'Hvorfor må du sende inn inntektsmelding uten at Nav har bedt om det?'
      })
    );
    expect(main).toContainElement(screen.getByLabelText(/Ansattes fødselsnummer/i));
  });

  it('går til /initieringFritatt når arbeidsforholdet ikke rapporteres i Aa-registeret', async () => {
    const user = userEvent.setup();
    render(<Initiering />);

    await user.click(screen.getByRole('button', { name: 'Vis flere situasjoner (4)' }));
    await user.click(screen.getByRole('radio', { name: 'Arbeidsforholdet rapporteres ikke i Aa-registeret' }));
    await user.type(screen.getByLabelText(/Ansattes fødselsnummer/i), testFnr.GyldigeFraDolly.TestPerson1);
    await user.click(screen.getByRole('button', { name: 'Neste' }));

    await waitFor(() => expect(pushMock).toHaveBeenCalledWith('/initieringFritatt', { scroll: false }));
    const { aarsakSelvbestemtInnsending, brukervalgSelvbestemtInnsending, sykmeldt } = useBoundStore.getState();
    expect(aarsakSelvbestemtInnsending).toBe('UtenArbeidsforhold');
    expect(brukervalgSelvbestemtInnsending).toBe('RapporteresIkkeIAaRegisteret');
    expect(sykmeldt.fnr).toBe(testFnr.GyldigeFraDolly.TestPerson1);
  });

  it('beholder valgt utvidet alternativ når listen lukkes', async () => {
    const user = userEvent.setup();
    render(<Initiering />);

    await user.click(screen.getByRole('button', { name: 'Vis flere situasjoner (4)', expanded: false }));
    const valgtAlternativ = screen.getByRole('radio', {
      name: 'Arbeidsforholdet rapporteres ikke i Aa-registeret'
    });
    await user.click(valgtAlternativ);
    await user.click(screen.getByRole('button', { name: 'Vis færre situasjoner', expanded: true }));

    expect(screen.getByRole('button', { name: 'Vis flere situasjoner (4)', expanded: false })).toBeInTheDocument();
    expect(valgtAlternativ).toBeVisible();
    expect(valgtAlternativ).toBeChecked();
    expect(screen.getAllByRole('radio')).toHaveLength(8);
  });
});
