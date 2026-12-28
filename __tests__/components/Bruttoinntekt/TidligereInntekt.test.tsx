import { render, screen, within } from '@testing-library/react';
import { axe } from 'jest-axe';
import TidligereInntekt from '../../../components/Bruttoinntekt/TidligereInntekt';

describe('TidligereInntekt', () => {
  const tidligereinntekt = new Map([
    ['2020-12', 234],
    ['2020-11', 123],
    ['2021-01', 345]
  ]);

  it('renders formatted income in chronological order across a year boundary', () => {
    render(<TidligereInntekt tidligereinntekt={tidligereinntekt} henterData={false} />);

    const table = within(screen.getByRole('table'));
    expect(table.getAllByRole('columnheader').map((header) => header.textContent)).toEqual(['Måned', 'Inntekt']);
    expect(
      table
        .getAllByRole('row')
        .slice(1)
        .map((row) =>
          within(row)
            .getAllByRole('cell')
            .map((cell) => cell.textContent)
        )
    ).toEqual([
      ['November:', '123,00 kr'],
      ['Desember:', '234,00 kr'],
      ['Januar:', '345,00 kr']
    ]);
  });

  it('renders three placeholder rows without income values while loading', () => {
    render(<TidligereInntekt tidligereinntekt={new Map()} henterData />);

    const rows = within(screen.getByRole('table')).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(3);
    for (const row of rows) {
      expect(row.querySelectorAll('.aksel-skeleton')).toHaveLength(2);
      expect(within(row).getAllByRole('cell')[1]).toHaveTextContent(/^$/);
    }
  });

  it('renders a dash for missing or negative income but formats zero as income', () => {
    const inntekter = new Map([
      ['2021-01', null],
      ['2021-02', -100],
      ['2021-03', 0]
    ]);
    render(<TidligereInntekt tidligereinntekt={inntekter} henterData={false} />);

    expect(
      within(screen.getByRole('row', { name: /Januar/ })).getByRole('cell', { name: 'Ikke rapportert' })
    ).toBeVisible();
    expect(
      within(screen.getByRole('row', { name: /Februar/ })).getByRole('cell', { name: 'Ikke rapportert' })
    ).toBeVisible();
    expect(within(screen.getByRole('row', { name: /Mars/ })).getByRole('cell', { name: '0,00 kr' })).toBeVisible();
  });

  it('has no accessibility violations in the populated table', async () => {
    const { container } = render(<TidligereInntekt tidligereinntekt={tidligereinntekt} henterData={false} />);

    const results = await axe(container);

    expect(results).toHaveNoViolations();
  });
});
