import { test, expect } from '@playwright/test';
import inntektData from '../mockdata/inntektData.json';
import { FormPage } from './utils/formPage';

test.describe('Utfylling og innsending av skjema – kort arbeidsgiverperiode', () => {
  const uuid = '8d50ef20-37b5-4829-ad83-56219e70b375';
  const baseUrl = `http://localhost:3000/im-dialog/${uuid}`;

  test.beforeEach(async ({ page }) => {
    // stub inntektsdata
    await page.route('*/**/api/inntektsdata', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(inntektData)
      })
    );
    // stub innsending
    await page.route('*/**/api/innsendingInntektsmelding', (route) =>
      route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ name: 'Nothing' })
      })
    );

    await page.goto(baseUrl);
  });

  test('can check the radioboxes for refusjon and submit', async ({ page }) => {
    const formPage = new FormPage(page);

    await formPage.clickByDataCy('endre-arbeidsgiverperiode');
    await formPage.fillInputLast('Til', '16.03.23');

    // endre utbetalt beløp under arbeidsgiverperiode
    await formPage.assertInputVisible('Utbetalt under arbeidsgiverperiode');
    await formPage.fillInput('Utbetalt under arbeidsgiverperiode', '50000');

    // velg begrunnelse for kort arbeidsgiverperiode
    await formPage.assertInputVisible('Velg begrunnelse for kort arbeidsgiverperiode');
    await formPage.selectOption('Velg begrunnelse for kort arbeidsgiverperiode', 'Arbeidsforholdet er avsluttet');

    // velg "Nei" for refusjon under sykefraværet
    await page
      .getByRole('radiogroup', { name: 'Betaler arbeidsgiver lønn og krever refusjon under sykefraværet?' })
      .getByLabel('Nei')
      .check();

    // bekreft opplysninger
    await page.getByLabel('Jeg bekrefter at opplysningene jeg har gitt, er riktige og fullstendige.').check();

    // send inn skjemaet

    // avvent innsending-request og sjekk payload
    const reqPromise = page.waitForRequest('*/**/api/innsendingInntektsmelding');
    await formPage.clickButton('Send');
    const req = await reqPromise;

    const body = JSON.parse(req.postData()!);
    expect(body).toEqual({
      forespoerselId: uuid,
      agp: {
        perioder: [
          { fom: '2023-02-20', tom: '2023-03-04' },
          { fom: '2023-03-15', tom: '2023-03-16' }
        ],
        redusertLoennIAgp: { beloep: 50000, begrunnelse: 'ArbeidOpphoert' }
      },
      inntekt: {
        beloep: 77000,
        inntektsdato: '2023-03-15',
        endringAarsaker: []
      },
      refusjon: null,
      avsenderTlf: '12345678',
      naturalytelser: [],
      flereArbeidsforhold: null
    });

    // bekreft kvitteringsside
    // await expect(page).toHaveURL(`/im-dialog/kvittering/${uuid}`);
    await expect(page.locator('text="Kvittering - innsendt inntektsmelding"')).toBeVisible();
  });

  test('retter samlefeil og tilbakestiller RHF-periodene før ny redigering', async ({ page }) => {
    await page.locator('[data-cy="endre-arbeidsgiverperiode"]').click();
    const til = page.getByRole('textbox', { name: 'Til', exact: true });
    await til.first().fill('05.03.2023');
    await til.first().blur();
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    const samlefeil = page.getByRole('link', { name: 'Arbeidsgiverperioden kan ikke overstige 16 dager.' });
    await expect(samlefeil).toHaveAttribute('href', '#agp-perioder');
    await expect(page.locator('#agp-perioder')).toBeVisible();

    await til.first().fill('04.03.2023');
    await til.first().blur();
    await expect(samlefeil).toHaveCount(0);
    await til.last().fill('16.03.2023');
    await til.last().blur();
    await expect(page.getByLabel('Utbetalt under arbeidsgiverperiode')).toBeVisible();
    await page.getByRole('button', { name: 'Tilbakestill', exact: true }).click();
    await expect(page.locator('[data-cy="arbeidsgiverperiode-1-til-dato"]')).toHaveText('17.03.2023');
    await page.locator('[data-cy="endre-arbeidsgiverperiode"]').click();
    await expect(til.first()).toHaveValue('04.03.2023');
    await expect(til.last()).toHaveValue('17.03.2023');
  });
});
