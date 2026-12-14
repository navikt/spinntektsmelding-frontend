import { test, expect } from '@playwright/test';
// import originalData from '../mockdata/trenger-originalen.json';
import { FormPage } from './utils/formPage';

const uuid = '588e055c-5d72-449b-b88f-56aa43457668';
const baseUrl = `http://localhost:3000/im-dialog/${uuid}`;

test.describe('Utfylling og innsending av skjema – endre månedsinntekt', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(baseUrl);
  });

  test('holder felt og knapper på rad når etiketten brytes, også med feltfeil', async ({ page }) => {
    await page.setViewportSize({ width: 650, height: 900 });
    await page.locator('[data-cy="endre-beloep"]').click();

    const beloep = page.getByRole('textbox', { name: 'Månedslønn 15.03.2023' });
    const aarsak = page.getByRole('combobox', { name: 'Velg endringsårsak' });
    const etikett = page.locator('label[for="inntekt-beregnetinntekt"]');
    const etikettHoyde = await etikett.evaluate((element) => ({
      hoyde: element.getBoundingClientRect().height,
      linjehoyde: Number.parseFloat(getComputedStyle(element).lineHeight)
    }));
    expect(etikettHoyde.hoyde).toBeGreaterThan(etikettHoyde.linjehoyde);

    for (const visFeil of [false, true]) {
      if (visFeil) {
        await page.getByRole('button', { name: 'Send', exact: true }).click();
        await expect(aarsak).toHaveAttribute('aria-invalid', 'true');
      }

      const beloepBoks = await beloep.boundingBox();
      if (!beloepBoks) throw new Error('Månedslønn-feltet er ikke synlig');

      for (const kontroll of [
        aarsak,
        page.getByRole('button', { name: 'Slett', exact: true }),
        page.getByRole('button', { name: 'Tilbakestill', exact: true })
      ]) {
        const boks = await kontroll.boundingBox();
        expect(boks?.y).toBeCloseTo(beloepBoks.y, 1);
        expect(boks?.height).toBeCloseTo(beloepBoks.height, 1);
      }
    }
  });

  test('kan endre bruttoinntekt og refusjon', async ({ page }) => {
    const formPage = new FormPage(page);

    // velg full lønn og refusjon
    await formPage.checkRadioButton('Betaler arbeidsgiver ut full lønn i arbeidsgiverperioden?', 'Ja');
    await formPage.checkRadioButton('Betaler arbeidsgiver lønn og krever refusjon under sykefraværet?', 'Ja');
    await formPage.checkRadioButton(
      'Er det endringer i refusjonsbeløpet eller skal refusjonen opphøre i perioden?',
      'Nei'
    );

    // klikk for å endre inntekt
    await formPage.clickByDataCy('endre-beloep');
    // bekreft opplysninger
    await formPage.checkCheckbox('Jeg bekrefter at opplysningene jeg har gitt, er riktige og fullstendige.');

    // skriv ugyldig beløp

    await formPage.fillInput('Månedslønn 15.03.2023', '70000kroner');

    // send for validering
    await formPage.clickButton('Send');

    await expect(page.getByText('Vennligst angi årsak til endringen.', { exact: true })).toHaveCount(2);

    // skriv gyldig beløp
    await formPage.fillInput('Månedslønn 15.03.2023', '70000');
    await expect(page.getByText('Vennligst angi bruttoinntekt på formatet 1234,50')).toHaveCount(0);

    // sjekk at refusjon beløp oppdateres
    const text = await page.locator('[data-cy="refusjon-arbeidsgiver-beloep"]').textContent();
    expect(text).toMatch(/70\s000,00\skr\/måned/);

    // endre refusjonsbeløp
    await formPage.clickByDataCy('endre-refusjon-arbeidsgiver-beloep');
    await formPage.fillInput('Månedslønn 15.03.2023', '75000');
    await expect(page.getByLabel('Oppgi refusjonsbeløpet per måned')).toHaveValue('70000');
  });
});
