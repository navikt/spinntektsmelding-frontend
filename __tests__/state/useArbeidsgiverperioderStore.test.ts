import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import useBoundStore from '../../state/useBoundStore';
import { nanoid } from 'nanoid';
import parseIsoDate from '../../utils/parseIsoDate';
import { tilDatoperioder, tilSkjemaperioder } from '../../utils/arbeidsgiverperioder';

vi.mock('nanoid');

const initialState = useBoundStore.getState();
const mottatt = [
  { fom: '2025-10-03', tom: '2025-10-05' },
  { fom: '2025-10-10', tom: '2025-10-15' }
];

describe('arbeidsgiverperiode bootstrap and calculations', () => {
  beforeEach(() => {
    useBoundStore.setState(initialState, true);
    vi.mocked(nanoid).mockReturnValue('id');
  });
  afterEach(() => vi.resetAllMocks());

  it('sets bootstrap periods', () => {
    const { result } = renderHook(() => useBoundStore((state) => state));
    const perioder = tilDatoperioder(mottatt);
    act(() => result.current.setArbeidsgiverperioder(perioder));
    expect(result.current.arbeidsgiverperioder).toEqual(perioder);
  });

  it('initializes dates and an independent original snapshot', () => {
    const { result } = renderHook(() => useBoundStore((state) => state));
    act(() => result.current.initArbeidsgiverperioder(mottatt));
    expect(tilSkjemaperioder(result.current.arbeidsgiverperioder)).toEqual(mottatt);
    expect(result.current.opprinneligArbeidsgiverperioder).toEqual(result.current.arbeidsgiverperioder);
    expect(result.current.opprinneligArbeidsgiverperioder).not.toBe(result.current.arbeidsgiverperioder);
  });

  it('restores original bootstrap periods without other absence periods', () => {
    const { result } = renderHook(() => useBoundStore((state) => state));
    act(() => {
      result.current.initArbeidsgiverperioder(mottatt);
      result.current.setArbeidsgiverperioder([]);
      result.current.setEndreArbeidsgiverperiode(true);
      result.current.tilbakestillArbeidsgiverperiode();
    });
    expect(tilSkjemaperioder(result.current.arbeidsgiverperioder)).toEqual(mottatt);
    expect(result.current.endretArbeidsgiverperiode).toBe(false);
  });

  it('recalculates bootstrap periods and the income date on initialization reset', () => {
    const { result } = renderHook(() => useBoundStore((state) => state));
    const fravaer = [{ fom: '2021-10-01', tom: '2021-10-05' }];
    act(() => {
      result.current.initArbeidsgiverperioder(mottatt);
      result.current.initFravaersperiode(fravaer);
      result.current.tilbakestillArbeidsgiverperiode();
    });
    expect(tilSkjemaperioder(result.current.arbeidsgiverperioder)).toEqual(fravaer);
    expect(result.current.bestemmendeFravaersdag).toEqual(parseIsoDate('2021-10-01'));
  });

  it('clears all bootstrap periods', () => {
    const { result } = renderHook(() => useBoundStore((state) => state));
    act(() => {
      result.current.initArbeidsgiverperioder(mottatt);
      result.current.slettAlleArbeidsgiverperioder();
    });
    expect(result.current.arbeidsgiverperioder).toEqual([]);
  });

  it('retains edit, disabled and suggested-date state', () => {
    const { result } = renderHook(() => useBoundStore((state) => state));
    act(() => {
      result.current.setEndreArbeidsgiverperiode(true);
      result.current.setArbeidsgiverperiodeDisabled(true);
      result.current.setForeslaattBestemmendeFravaersdag(parseIsoDate('2025-10-01'));
    });
    expect(result.current.endretArbeidsgiverperiode).toBe(true);
    expect(result.current.arbeidsgiverperiodeDisabled).toBe(true);
    expect(result.current.foreslaattBestemmendeFravaersdag).toEqual(parseIsoDate('2025-10-01'));
    act(() => {
      result.current.setArbeidsgiverperiodeDisabled(false);
      result.current.setForeslaattBestemmendeFravaersdag(undefined);
    });
    expect(result.current.arbeidsgiverperiodeDisabled).toBe(false);
    expect(result.current.foreslaattBestemmendeFravaersdag).toBeUndefined();
  });

  it('recalculates from explicit RHF periods without replacing bootstrap data or field errors', () => {
    const { result } = renderHook(() => useBoundStore((state) => state));
    const rekalkulerBruttoinntekt = vi.fn();
    useBoundStore.setState({
      rekalkulerBruttoinntekt,
      sykmeldingsperioder: tilDatoperioder([{ fom: '2026-01-01', tom: '2026-02-20' }]),
      egenmeldingsperioder: [],
      arbeidsgiverperioder: tilDatoperioder(mottatt),
      feilmeldinger: [{ felt: 'avsenderTlf', text: 'Telefon mangler' }]
    });
    act(() =>
      result.current.rekalkulerInntektFraArbeidsgiverperioder(
        tilDatoperioder([{ fom: '2026-01-01', tom: '2026-01-16' }])
      )
    );
    expect(rekalkulerBruttoinntekt).toHaveBeenCalledWith(parseIsoDate('2026-01-01'));
    expect(result.current.bestemmendeFravaersdag).toEqual(parseIsoDate('2026-01-01'));
    expect(tilSkjemaperioder(result.current.arbeidsgiverperioder)).toEqual(mottatt);
    expect(result.current.feilmeldinger).toEqual([{ felt: 'avsenderTlf', text: 'Telefon mangler' }]);
  });
});
