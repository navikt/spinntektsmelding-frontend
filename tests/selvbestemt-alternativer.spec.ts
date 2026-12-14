import { test, expect } from '@playwright/test';
import { FormPage } from './utils/formPage';
import behandlingssoeknader from '../mockdata/sp-behandlingsdager-forespoersel.json';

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

  test('validerer behandlingsdager og sender bare de gjeldende RHF-valgene', async ({ page }) => {
    test.slow();
    const sidefeil: string[] = [];
    page.on('pageerror', (error) => sidefeil.push(error.message));
    await page.route('*/**/api/aktiveorgnr', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          fulltNavn: 'MUSKULØS VALS',
          underenheter: [{ orgnrUnderenhet: '810007842', virksomhetsnavn: 'ANSTENDIG PIGGSVIN BARNEHAGE' }]
        })
      })
    );
    await page.route('*/**/api/sp-soeknader', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(behandlingssoeknader) })
    );
    await page.route('*/**/api/selvbestemt-inntektsmelding', (route) =>
      route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ selvbestemtId: 'f32852af-888e-4d0c-ad67-081f22ee5c12' })
      })
    );
    let innsendinger = 0;
    page.on('request', (request) => {
      if (request.url().endsWith('/api/selvbestemt-inntektsmelding') && request.method() === 'POST') innsendinger++;
    });

    await page.getByRole('radio', { name: 'Arbeidsgiverperioden består kun av behandlingsdager' }).check();
    await page.getByLabel('Ansattes fødselsnummer').fill('25087327879');
    await page.getByRole('button', { name: 'Neste' }).click();
    await expect(page).toHaveURL(/\/initieringBehandlingsdager$/);
    await page.getByRole('radio', { name: /02\.04\.2026 - 30\.07\.2026/ }).check();
    await page.getByRole('button', { name: 'Neste' }).click();
    await expect(page).toHaveURL(/\/behandlingsdager$/, { timeout: 15_000 });

    const gruppe = page.getByRole('group', { name: 'Behandlingsdager med arbeidsgiverperiode' });
    const valg = gruppe.getByRole('checkbox');
    await expect(valg).toHaveCount(15);
    await expect(gruppe.getByRole('checkbox', { checked: true })).toHaveCount(12);
    const feil = page.locator('#behandlingsdager-feil');
    await valg.nth(12).check();
    await expect(feil).toBeVisible();
    await valg.nth(12).uncheck();
    await expect(feil).toHaveCount(0);
    await valg.first().uncheck();
    await expect(feil).toBeVisible();
    for (let index = 1; index < 12; index++) await valg.nth(index).uncheck();
    await expect(gruppe.getByRole('checkbox', { checked: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(feil).toBeVisible();
    expect(innsendinger).toBe(0);
    for (let index = 3; index < 15; index++) await valg.nth(index).check();
    await expect(gruppe.getByRole('checkbox', { checked: true })).toHaveCount(12);

    await page.getByRole('button', { name: 'Endre', exact: true }).first().click();
    await page.getByLabel(/Månedslønn \d{2}\.\d{2}\.\d{4}/).fill('36000');
    await page.getByLabel('Velg endringsårsak').selectOption({ label: 'Bonus' });
    const flereArbeidsforhold = page.getByRole('radiogroup', {
      name: 'Har ansatt lik eller tilnærmet lik lønn i arbeidsforholdene (timelønn)?'
    });
    if (await flereArbeidsforhold.count()) await flereArbeidsforhold.getByLabel('Ja').check();
    await page
      .getByRole('radiogroup', { name: /Betaler arbeidsgiver ut full lønn/ })
      .getByLabel('Ja')
      .check();
    await page
      .getByRole('radiogroup', { name: 'Betaler arbeidsgiver lønn og krever refusjon under sykefraværet?' })
      .getByLabel('Nei')
      .check();
    await page.getByLabel('Telefon innsender').fill('12345678');
    await page.getByLabel('Jeg bekrefter at opplysningene jeg har gitt, er riktige og fullstendige.').check();
    const request = page.waitForRequest('*/**/api/selvbestemt-inntektsmelding');
    const response = page.waitForResponse('*/**/api/selvbestemt-inntektsmelding');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    const payload = (await request).postDataJSON();
    expect((await response).status()).toBe(201);
    expect(payload.agp.perioder).toEqual(
      behandlingssoeknader.soeknaderBehandlingsdager[0].behandlingsdager.slice(3).map((dag) => ({ fom: dag, tom: dag }))
    );
    expect(payload.arbeidsforholdType).toEqual({ type: 'Behandlingsdager' });
    await page.waitForURL('**/im-dialog/kvittering/agi/f32852af-888e-4d0c-ad67-081f22ee5c12');
    expect(sidefeil).toEqual([]);
    await expect(page.getByRole('heading', { name: 'Kvittering - innsendt inntektsmelding' })).toBeVisible();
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
