import { render, screen } from '@testing-library/react';
import { axe } from 'jest-axe';
import Heading3 from '../../components/Heading3/Heading3';
import styles from '../../components/Heading3/Heading3.module.css';

describe('Heading3', () => {
  it('renders a title text', () => {
    render(<Heading3>Innholdstekst</Heading3>);

    const HeadingTitle = screen.getByRole('heading', {
      level: 3,
      name: /Innholdstekst/i
    });

    expect(HeadingTitle).toBeInTheDocument();
  });

  it('forwards the id to the heading element', () => {
    render(<Heading3 id='arbeidsgiverperioder'>Arbeidsgiverperiode</Heading3>);

    expect(screen.getByRole('heading', { level: 3, name: 'Arbeidsgiverperiode' })).toHaveAttribute(
      'id',
      'arbeidsgiverperioder'
    );
  });

  it('still renders a title text', () => {
    render(<Heading3 className='Test'>Innholdstekst</Heading3>);

    const HeadingTitle = screen.getByRole('heading', {
      level: 3,
      name: /Innholdstekst/i
    });

    expect(HeadingTitle).toBeInTheDocument();
    expect(HeadingTitle).toHaveClass('Test');
  });

  it.each([
    { unPadded: false, topPadded: false, expected: [styles.heading] },
    { unPadded: true, topPadded: false, expected: [] },
    { unPadded: false, topPadded: true, expected: [styles.heading, styles.heading_top] },
    { unPadded: true, topPadded: true, expected: [styles.heading_top] }
  ])('applies padding with unPadded=$unPadded and topPadded=$topPadded', ({ unPadded, topPadded, expected }) => {
    render(
      <Heading3 unPadded={unPadded} topPadded={topPadded}>
        Innholdstekst
      </Heading3>
    );

    const heading = screen.getByRole('heading', { level: 3, name: 'Innholdstekst' });
    expect([styles.heading, styles.heading_top].filter((className) => heading.classList.contains(className))).toEqual(
      expected
    );
  });

  it('should have no accessibility violations', async () => {
    const { container } = render(<Heading3>Innholdstekst</Heading3>);
    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });
});
