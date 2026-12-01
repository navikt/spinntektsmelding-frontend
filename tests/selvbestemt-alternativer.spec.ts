import { test, expect } from '@playwright/test';
import { FormPage } from './utils/formPage';

test.describe('Nye selvbestemte alternativer', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('*/**/api/logger', (route) =>
      route.fulfill({ status: 200, contentType: 'text/plain', body: 'OK' })
    );
    await page.goto('http://localhost:3000/im-dialog/initiering');
  });

  test('viser nye valg og beholder valgt utvidet situasjon når listen lukkes', async ({ page }) => {
    const formPage = new FormPage(page);
    const group = page.getByRole('radiogroup', { name: 'Velg situasjonen som passer' });
    const annet = group.getByRole('radio', { name: 'Ingen av situasjonene passer' });

    await expect(group.getByRole('radio')).toHaveCount(7);
    await expect(group.getByRole('radio', { name: 'Annen årsak', exact: true })).toHaveCount(0);
    await expect(annet).toHaveCount(0);

    await page.getByRole('button', { name: 'Vis flere situasjoner (4)' }).click();
    await expect(group.getByRole('radio')).toHaveCount(11);
    await annet.check();
    await page.getByRole('button', { name: 'Vis færre situasjoner' }).click();

    await expect(annet).toBeChecked();
    await expect(group.getByRole('radio')).toHaveCount(8);
    await page.getByLabel('Ansattes fødselsnummer').fill('25087327879');
    await formPage.clickButton('Neste');
    await expect(page).toHaveURL('http://localhost:3000/im-dialog/initieringFritatt');
  });

  for (const { option, path } of [
    { option: 'Den ansatte har sendt norsk eller utenlandsk søknad om sykepenger på papir', path: 'initieringFritatt' },
    { option: 'Arbeidsgiverperioden består kun av behandlingsdager', path: 'initieringBehandlingsdager' },
    {
      option: 'Arbeidsgiverperioden består av en kombinasjon av behandlingsdager og annet sykefravær',
      path: 'initieringAnnet'
    }
  ]) {
    test(`navigerer til ${path} for ${option}`, async ({ page }) => {
      const formPage = new FormPage(page);
      await formPage.checkRadioButton('Velg situasjonen som passer', option);
      await page.getByLabel('Ansattes fødselsnummer').fill('25087327879');
      await formPage.clickButton('Neste');

      await expect(page).toHaveURL(`http://localhost:3000/im-dialog/${path}`);
    });
  }
});
