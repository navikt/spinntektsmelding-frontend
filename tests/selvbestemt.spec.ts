import { test, expect, Page } from '@playwright/test';
import { FormPage } from './utils/formPage';
import mineTilganger from '../mockdata/endepunktAltinnTilganger.json';
import mineTilgangerEnkel from '../mockdata/endepunktAltinnTilganger-enkel.json';

const situasjoner = 'Velg situasjonen som passer';
const over16Dager = 'Fraværet er over 16 dager når alle egenmeldingsdagene regnes med';
const historiskFiskerId = 'f32852af-888e-4d0c-ad67-081f22ee5c12';
const historiskFiskerKvittering = `/im-dialog/kvittering/agi/${historiskFiskerId}`;

async function velgArbeidsforholdUtenAaRegister(formPage: FormPage) {
  await formPage.clickButton('Vis flere situasjoner (4)');
  await formPage.checkRadioButton(situasjoner, 'Arbeidsforholdet rapporteres ikke i Aa-registeret');
}

async function answerFullLonnIfVisible(page: Page) {
  const fullLonnGroup = page.getByRole('radiogroup', { name: /Betaler arbeidsgiver ut full lønn/i });
  if (await fullLonnGroup.count()) {
    const yesOption = fullLonnGroup.getByLabel('Ja');
    if (await yesOption.isEnabled()) {
      await yesOption.check();
    }
  }
}

async function answerFaisuIfVisible(page: Page) {
  const faisuGroup = page.getByRole('radiogroup', {
    name: 'Har ansatt lik eller tilnærmet lik lønn i arbeidsforholdene (timelønn)?'
  });
  if (await faisuGroup.count()) {
    await faisuGroup.getByLabel('Ja').check();
  }
}

const spSoeknader = {
  forespoersler: [
    {
      forespoerselId: '049c78f1-ab2d-4886-91dd-36bb8787b4a4',
      sykmeldingsperioder: [{ fom: '2025-04-01', tom: '2025-04-19' }],
      egenmeldingsperioder: [{ fom: '2025-03-30', tom: '2025-03-31' }],
      erBesvart: true,
      vedtaksperiodeId: '049c78f1-ab2d-4886-91dd-36bb8787b4a4'
    }
  ],
  soeknader: [],
  soeknaderArbeidstaker: [
    {
      sykmeldingsperiode: {
        fom: '2024-08-09',
        tom: '2024-08-15'
      },
      egenmeldingsperioder: [{ fom: '2024-08-06', tom: '2024-08-07' }],
      erGradert: false,
      vedtaksperiodeId: '399a6090-1ec9-48e5-b53c-df60d9e95e0e'
    },
    {
      sykmeldingsperiode: {
        fom: '2024-09-11',
        tom: '2024-09-15'
      },
      egenmeldingsperioder: [{ fom: '2024-09-06', tom: '2024-09-10' }],
      erGradert: false,
      vedtaksperiodeId: '8396932c-9656-3f65-96b2-3e37eacff584'
    },
    {
      sykmeldingsperiode: {
        fom: '2024-09-16',
        tom: '2024-09-17'
      },
      egenmeldingsperioder: [],
      erGradert: false,
      vedtaksperiodeId: '4009c928-d13b-45f9-90e4-1c98a421f464',
      forlengerVedtaksperiodeId: '8396932c-9656-3f65-96b2-3e37eacff584'
    }
  ],
  soeknaderBehandlingsdager: []
};

const activeOrgnr = {
  fulltNavn: 'MUSKULØS VALS',
  underenheter: [{ orgnrUnderenhet: '810007842', virksomhetsnavn: 'ANSTENDIG PIGGSVIN BARNEHAGE' }]
};

const activeOrgnrEnkel = {
  ...activeOrgnr,
  underenheter: [{ orgnrUnderenhet: '314418778', virksomhetsnavn: 'STABIL LIVLIG HUND DA' }]
};

test.describe('Utfylling og innsending av selvbestemt skjema', () => {
  test.describe.configure({ mode: 'serial' });

  test.beforeEach(async ({ page }) => {
    // stub logger
    await page.route('*/**/api/logger', (r) => r.fulfill({ status: 200, contentType: 'text/plain', body: 'OK' }));
    // stub innsending
    await page.route('*/**/api/selvbestemt-inntektsmelding', (r) =>
      r.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ selvbestemtId: 'f32852af-888e-4d0c-ad67-081f22ee5c12' })
      })
    );
    // stub organisasjoner
    await page.route('*/**/api/aktiveorgnr', (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(activeOrgnr) })
    );

    await page.route('*/**/api/mine-tilganger', (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mineTilganger.hierarki) })
    );

    // start on initialisering
    await page.goto('http://localhost:3000/im-dialog/initiering');
    // await page.waitForResponse('*/**/api/sp-soeknader');
  });

  test('selvbestemt med ferie', async ({ page }) => {
    await page.route('*/**/api/sp-soeknader', (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(spSoeknader) })
    );
    const formPage = new FormPage(page);
    // select fødselsnummer and next
    await page.getByLabel('Ansattes fødselsnummer').fill('25087327879');
    await formPage.checkRadioButton(situasjoner, over16Dager);

    await formPage.clickButton('Neste');
    await page.waitForURL('**/im-dialog/initieringAnnet');

    // choose period with ferie dager
    await page.getByLabel('Eller velg en annen periode du vil sende inntektsmelding for:').check();
    await page.getByLabel(/11.09.2024 - 15.09.2024/).check();
    await formPage.clickButton('Neste');

    // fill utbetalt under AGP
    await page.getByLabel('Utbetalt under arbeidsgiverperiode').fill('5000');
    // choose kort AGP begrunnelse
    await page
      .getByLabel('Velg begrunnelse for kort arbeidsgiverperiode')
      .selectOption({ label: 'Det er ikke fire ukers opptjeningstid' });
    // click last Endre to change inntekt
    await page.getByRole('button', { name: 'Endre' }).last().click();

    // clear and fill new inntekt
    const manedslonn = page.getByLabel('Månedslønn 06.09.2024');
    await expect(manedslonn).not.toHaveValue('');
    await expect(async () => {
      await manedslonn.fill('7500');
      await expect(manedslonn).toHaveValue('7500');
    }).toPass();
    // select endringsårsak Ferie
    await page.getByLabel('Velg endringsårsak').selectOption({ label: 'Ferie' });
    // fill ferie-perioder
    await formPage.fillInputLast('Ferie til', '07.07.24');
    await formPage.fillInputLast('Ferie fra', '01.07.24');
    // select refusjon under sykefraværet = Nei
    await formPage.checkRadioButton('Betaler arbeidsgiver lønn og krever refusjon under sykefraværet?', 'Nei');
    await answerFullLonnIfVisible(page);
    await answerFaisuIfVisible(page);
    // fill phone and confirm
    await formPage.fillInputLast('Telefon innsender', '12345678');
    await formPage.checkCheckbox('Jeg bekrefter at opplysningene jeg har gitt, er riktige og fullstendige.');
    // send

    // assert payload
    const reqPromise = page.waitForRequest('*/**/api/selvbestemt-inntektsmelding');
    await formPage.clickButton('Send');
    const req = await reqPromise;
    expect(JSON.parse(req.postData()!)).toEqual({
      agp: {
        perioder: [{ fom: '2024-09-06', tom: '2024-09-15' }],
        redusertLoennIAgp: {
          beloep: 5000,
          begrunnelse: 'ManglerOpptjening'
        }
      },
      inntekt: {
        beloep: 7500,
        inntektsdato: '2024-09-06',
        endringAarsaker: [
          {
            aarsak: 'Ferie',
            ferier: [{ fom: '2024-07-01', tom: '2024-07-07' }]
          }
        ]
      },
      refusjon: null,
      sykmeldtFnr: '25087327879',
      avsender: { orgnr: '810007842', tlf: '12345678' },
      sykmeldingsperioder: [{ fom: '2024-09-11', tom: '2024-09-15' }],
      selvbestemtId: null,
      arbeidsforholdType: {
        type: 'MedArbeidsforhold',
        vedtaksperiodeId: '8396932c-9656-3f65-96b2-3e37eacff584'
      },
      naturalytelser: [],
      flereArbeidsforhold: null
    });

    // confirm receipt page
    await expect(page.locator('text="Kvittering - innsendt inntektsmelding"')).toBeVisible();

    // await expect(page.locator("h2:has-text('Kvittering - innsendt inntektsmelding')")).toBeVisible();
    await expect(page).toHaveURL('/im-dialog/kvittering/agi/f32852af-888e-4d0c-ad67-081f22ee5c12');
    await expect(page.getByText('7 500,00 kr/måned', { exact: true })).toBeVisible();
    await expect(page.getByText('01.07.2024', { exact: true })).toBeVisible();
    await expect(page.getByText('07.07.2024', { exact: true })).toBeVisible();

    await page.reload();

    await expect(page.getByText('12 345,00 kr/måned', { exact: true })).toBeVisible();
    await expect(page.locator('[data-cy="bestemmendefravaersdag"]')).toHaveText('01.11.2025');
  });

  test('viser backend-data ved direkte åpning av kvitteringen', async ({ page }) => {
    await page.goto('http://localhost:3000/im-dialog/kvittering/agi/f32852af-888e-4d0c-ad67-081f22ee5c12');

    await expect(page.getByText('12 345,00 kr/måned', { exact: true })).toBeVisible();
    await expect(page.locator('[data-cy="bestemmendefravaersdag"]')).toHaveText('01.11.2025');
  });

  test('selvbestemt med varig lønnsendring', async ({ page }) => {
    await page.route('*/**/api/sp-soeknader', (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(spSoeknader) })
    );
    // fill personnummer and next
    const formPage = new FormPage(page);
    await page.getByLabel('Ansattes fødselsnummer').fill('25087327879');
    await formPage.checkRadioButton(situasjoner, over16Dager);
    await page.getByRole('button', { name: 'Neste' }).click();

    await page.waitForURL('**/initieringAnnet');

    // select the period that is not a continuation
    await page.getByLabel('Eller velg en annen periode du vil sende inntektsmelding for:').check();
    await page.getByLabel(/11.09.2024 - 15.09.2024/).check();
    await page.getByRole('button', { name: 'Neste' }).click();
    await page.waitForURL('**/arbeidsgiverInitiertInnsending');

    // fill phone and utbetalt
    await page.getByLabel('Telefon innsender').fill('12345678');
    await page.getByLabel('Utbetalt under arbeidsgiverperiode').fill('5000');
    // short AGP reason
    await page
      .getByLabel('Velg begrunnelse for kort arbeidsgiverperiode')
      .selectOption({ label: 'Det er ikke fire ukers opptjeningstid' });
    // click last Endre and change amount
    await page.getByRole('button', { name: 'Endre' }).last().click();
    const amtInput = page.locator('[data-cy="inntekt-beloep-input"]');
    await amtInput.fill('7500');
    // select endringsårsak Varig lønnsendring
    await page.getByLabel('Velg endringsårsak').selectOption({ label: 'Varig lønnsendring' });
    await page.getByLabel('Lønnsendring gjelder fra').fill('30.06.24');
    // refusjon = Nei
    await formPage.checkRadioButton('Betaler arbeidsgiver lønn og krever refusjon under sykefraværet?', 'Nei');
    await answerFullLonnIfVisible(page);
    await answerFaisuIfVisible(page);
    // confirm + send
    await formPage.checkCheckbox('Jeg bekrefter at opplysningene jeg har gitt, er riktige og fullstendige.');

    // assert payload
    const req2Promise = page.waitForRequest('*/**/api/selvbestemt-inntektsmelding');
    await formPage.clickButton('Send');
    const req2 = await req2Promise;
    expect(JSON.parse(req2.postData()!)).toEqual({
      agp: {
        perioder: [{ fom: '2024-09-06', tom: '2024-09-15' }],
        redusertLoennIAgp: {
          beloep: 5000,
          begrunnelse: 'ManglerOpptjening'
        }
      },
      inntekt: {
        beloep: 7500,
        inntektsdato: '2024-09-06',
        endringAarsaker: [{ aarsak: 'VarigLoennsendring', gjelderFra: '2024-06-30' }]
      },
      refusjon: null,
      sykmeldtFnr: '25087327879',
      avsender: { orgnr: '810007842', tlf: '12345678' },
      sykmeldingsperioder: [{ fom: '2024-09-11', tom: '2024-09-15' }],
      selvbestemtId: null,
      arbeidsforholdType: {
        type: 'MedArbeidsforhold',
        vedtaksperiodeId: '8396932c-9656-3f65-96b2-3e37eacff584'
      },
      naturalytelser: [],
      flereArbeidsforhold: null
    });

    await expect(page.locator("h2:has-text('Kvittering - innsendt inntektsmelding')")).toBeVisible();
  });

  test('selvbestemt fisker uten Aa-registrering med varig lønnsendring', async ({ page }) => {
    const formPage = new FormPage(page);
    await test.step('Endre en historisk fiskermelding før en ny innsending i samme fane', async () => {
      await page.goto(`http://localhost:3000${historiskFiskerKvittering}`);
      await expect(page.getByRole('heading', { name: 'Kvittering - innsendt inntektsmelding' })).toBeVisible();
      await formPage.clickButton('Endre');
      await expect(page).toHaveURL(`/im-dialog/${historiskFiskerId}`);
      await formPage.fillInput('Telefon innsender', '87654321');
      await answerFaisuIfVisible(page);
      await formPage.checkCheckbox('Jeg bekrefter at opplysningene jeg har gitt, er riktige og fullstendige.');

      const request = await formPage.submitAndWaitForRequest('*/**/api/selvbestemt-inntektsmelding');
      expect(request.postDataJSON()).toMatchObject({
        selvbestemtId: historiskFiskerId,
        arbeidsforholdType: { type: 'Fisker' }
      });
      await expect(page).toHaveURL(historiskFiskerKvittering);

      await page.goto('http://localhost:3000/im-dialog/initiering');
    });

    await page.route('*/**/api/sp-soeknader', (r) =>
      r.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          forespoersler: [],
          soeknaderArbeidstaker: [],
          soeknaderBehandlingsdager: []
        })
      })
    );
    // fill personnummer and next
    await page.getByLabel('Ansattes fødselsnummer').fill('25087327879');
    await velgArbeidsforholdUtenAaRegister(formPage);
    await page.getByRole('button', { name: 'Neste' }).click();

    await page.waitForURL('**/initieringFritatt');

    await page.getByRole('button', { name: 'Neste' }).click();

    // fill phone and utbetalt
    await page.getByLabel('Telefon innsender').fill('12345678');

    await page.getByRole('textbox', { name: 'Fra' }).first().fill('06.09.24');
    await page.getByRole('textbox', { name: 'Til' }).first().fill('08.09.24');
    await page.getByRole('textbox', { name: 'Fra' }).nth(1).fill('10.09.24');
    await page.getByRole('textbox', { name: 'Til' }).nth(1).fill('17.09.24');

    await page.getByLabel('Telefon innsender').fill('12345678');

    await page.getByLabel('Utbetalt under arbeidsgiverperiode').fill('5000');
    // short AGP reason
    await page
      .getByLabel('Velg begrunnelse for kort arbeidsgiverperiode')
      .selectOption({ label: 'Det er ikke fire ukers opptjeningstid' });
    // click last Endre and change amount
    await page.getByRole('button', { name: 'Endre' }).last().click();
    const amtInput = page.locator('[data-cy="inntekt-beloep-input"]');
    await amtInput.fill('7500');
    // select endringsårsak Varig lønnsendring
    await page.getByLabel('Velg endringsårsak').selectOption({ label: 'Varig lønnsendring' });
    await page.getByLabel('Lønnsendring gjelder fra').fill('30.06.24');
    // refusjon = Nei
    await formPage.checkRadioButton('Betaler arbeidsgiver lønn og krever refusjon under sykefraværet?', 'Nei');
    await answerFullLonnIfVisible(page);
    await answerFaisuIfVisible(page);
    // confirm + send
    await formPage.checkCheckbox('Jeg bekrefter at opplysningene jeg har gitt, er riktige og fullstendige.');

    // assert payload
    const req2Promise = page.waitForRequest('*/**/api/selvbestemt-inntektsmelding');
    await formPage.clickButton('Send');
    const req2 = await req2Promise;
    expect(JSON.parse(req2.postData()!)).toEqual({
      agp: {
        perioder: [
          { fom: '2024-09-06', tom: '2024-09-08' },
          { fom: '2024-09-10', tom: '2024-09-17' }
        ],
        redusertLoennIAgp: {
          beloep: 5000,
          begrunnelse: 'ManglerOpptjening'
        }
      },
      inntekt: {
        beloep: 7500,
        inntektsdato: '2024-09-10',
        endringAarsaker: [{ aarsak: 'VarigLoennsendring', gjelderFra: '2024-06-30' }]
      },
      refusjon: null,
      sykmeldtFnr: '25087327879',
      avsender: { orgnr: '810007842', tlf: '12345678' },
      sykmeldingsperioder: [
        {
          fom: '2024-09-06',
          tom: '2024-09-08'
        },
        {
          fom: '2024-09-10',
          tom: '2024-09-17'
        }
      ],
      selvbestemtId: null,
      arbeidsforholdType: {
        type: 'UtenArbeidsforhold'
      },
      naturalytelser: [],
      flereArbeidsforhold: null
    });

    // await expect(page.locator("h2:has-text('Kvittering - innsendt inntektsmelding')")).toBeVisible();
  });

  test('selvbestemt ambassadepersonell e.l. med varig lønnsendring', async ({ page }) => {
    await page.route('*/**/api/aktiveorgnr', (route) => route.fulfill({ status: 200, json: activeOrgnrEnkel }));
    await page.route('*/**/api/sp-soeknader', (r) =>
      r.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({}) })
    );

    await page.route('*/**/api/mine-tilganger', (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mineTilgangerEnkel.hierarki) })
    );

    // fill personnummer and next
    const formPage = new FormPage(page);
    await page.getByLabel('Ansattes fødselsnummer').fill('25087327879');
    await velgArbeidsforholdUtenAaRegister(formPage);
    await page.getByRole('button', { name: 'Neste' }).click();

    await page.waitForURL('**/initieringFritatt');

    await page.getByRole('button', { name: 'Neste' }).click();

    // fill phone and utbetalt
    await page.getByLabel('Telefon innsender').fill('12345678');

    await page.getByRole('textbox', { name: 'Fra' }).first().fill('06.09.24');
    await page.getByRole('textbox', { name: 'Til' }).first().fill('08.09.24');
    await page.getByRole('textbox', { name: 'Fra' }).nth(1).fill('10.09.24');
    await page.getByRole('textbox', { name: 'Til' }).nth(1).fill('17.09.24');

    await page.getByLabel('Telefon innsender').fill('12345678');

    await page.getByLabel('Utbetalt under arbeidsgiverperiode').fill('5000');
    // short AGP reason
    await page
      .getByLabel('Velg begrunnelse for kort arbeidsgiverperiode')
      .selectOption({ label: 'Det er ikke fire ukers opptjeningstid' });
    // click last Endre and change amount
    await page.getByRole('button', { name: 'Endre' }).last().click();
    const amtInput = page.locator('[data-cy="inntekt-beloep-input"]');
    await amtInput.fill('7500');
    // select endringsårsak Varig lønnsendring
    await page.getByLabel('Velg endringsårsak').selectOption({ label: 'Varig lønnsendring' });
    await page.getByLabel('Lønnsendring gjelder fra').fill('30.06.24');
    // refusjon = Nei
    await formPage.checkRadioButton('Betaler arbeidsgiver lønn og krever refusjon under sykefraværet?', 'Nei');
    await answerFullLonnIfVisible(page);
    await answerFaisuIfVisible(page);
    // confirm + send
    await formPage.checkCheckbox('Jeg bekrefter at opplysningene jeg har gitt, er riktige og fullstendige.');

    // assert payload
    const req2Promise = page.waitForRequest('*/**/api/selvbestemt-inntektsmelding');
    await formPage.clickButton('Send');
    const req2 = await req2Promise;
    expect(JSON.parse(req2.postData()!)).toEqual({
      agp: {
        perioder: [
          { fom: '2024-09-06', tom: '2024-09-08' },
          { fom: '2024-09-10', tom: '2024-09-17' }
        ],
        redusertLoennIAgp: {
          beloep: 5000,
          begrunnelse: 'ManglerOpptjening'
        }
      },
      inntekt: {
        beloep: 7500,
        inntektsdato: '2024-09-10',
        endringAarsaker: [{ aarsak: 'VarigLoennsendring', gjelderFra: '2024-06-30' }]
      },
      refusjon: null,
      sykmeldtFnr: '25087327879',
      avsender: { orgnr: '314418778', tlf: '12345678' },
      sykmeldingsperioder: [
        {
          fom: '2024-09-06',
          tom: '2024-09-08'
        },
        {
          fom: '2024-09-10',
          tom: '2024-09-17'
        }
      ],
      selvbestemtId: null,
      arbeidsforholdType: {
        type: 'UtenArbeidsforhold'
      },
      naturalytelser: [],
      flereArbeidsforhold: null
    });

    await expect(page.locator("h2:has-text('Kvittering - innsendt inntektsmelding')")).toBeVisible();
  });

  test('selvbestemt ambassadepersonell e.l. som skulle brukt "annen årsak"', async ({ page }) => {
    await page.route('*/**/api/aktiveorgnr', (route) => route.fulfill({ status: 200, json: activeOrgnrEnkel }));
    // fill personnummer and next
    await page.route('*/**/api/sp-soeknader', (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(spSoeknader) })
    );
    await page.route('*/**/api/mine-tilganger', (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mineTilgangerEnkel.hierarki) })
    );

    const formPage = new FormPage(page);
    await page.getByLabel('Ansattes fødselsnummer').fill('10107400090');
    await velgArbeidsforholdUtenAaRegister(formPage);
    await page.getByRole('button', { name: 'Neste' }).click();

    await page.waitForURL('**/initieringFritatt');

    await formPage.assertVisibleText('Nav har bedt om inntektsmelding for disse periodene:');

    const annenPeriodeRadio = page
      .getByRole('radiogroup', { name: 'Nav har bedt om inntektsmelding for disse periodene:' })
      .getByRole('radio', { name: 'Send inntektsmelding for annen periode' });
    await page
      .getByRole('radiogroup', { name: 'Nav har bedt om inntektsmelding for disse periodene:' })
      .getByRole('radio', { name: 'Eller velg en annen periode du vil sende inntektsmelding for:' })
      .click();
    await annenPeriodeRadio.click();
    await expect(annenPeriodeRadio).toBeChecked();

    await page.getByRole('button', { name: 'Neste' }).click();

    // fill phone and utbetalt
    await page.getByLabel('Telefon innsender').fill('12345678');

    await page.getByRole('textbox', { name: 'Fra' }).first().fill('06.09.24');
    await page.getByRole('textbox', { name: 'Til' }).first().fill('08.09.24');
    await page.getByRole('textbox', { name: 'Fra' }).nth(1).fill('10.09.24');
    await page.getByRole('textbox', { name: 'Til' }).nth(1).fill('17.09.24');

    await page.getByLabel('Telefon innsender').fill('12345678');

    await page.getByLabel('Utbetalt under arbeidsgiverperiode').fill('5000');
    // short AGP reason
    await page
      .getByLabel('Velg begrunnelse for kort arbeidsgiverperiode')
      .selectOption({ label: 'Det er ikke fire ukers opptjeningstid' });
    // click last Endre and change amount
    await page.getByRole('button', { name: 'Endre' }).last().click();
    const amtInput = page.locator('[data-cy="inntekt-beloep-input"]');
    await amtInput.fill('7500');
    // select endringsårsak Varig lønnsendring
    await page.getByLabel('Velg endringsårsak').selectOption({ label: 'Varig lønnsendring' });
    await page.getByLabel('Lønnsendring gjelder fra').fill('30.06.24');
    // refusjon = Nei
    await formPage.checkRadioButton('Betaler arbeidsgiver lønn og krever refusjon under sykefraværet?', 'Nei');
    await answerFullLonnIfVisible(page);
    await answerFaisuIfVisible(page);
    // confirm + send
    await formPage.checkCheckbox('Jeg bekrefter at opplysningene jeg har gitt, er riktige og fullstendige.');

    // assert payload
    const req2Promise = page.waitForRequest('*/**/api/selvbestemt-inntektsmelding');
    await formPage.clickButton('Send');
    const req2 = await req2Promise;
    expect(JSON.parse(req2.postData()!)).toEqual({
      agp: {
        perioder: [
          { fom: '2024-09-06', tom: '2024-09-08' },
          { fom: '2024-09-10', tom: '2024-09-17' }
        ],
        redusertLoennIAgp: {
          beloep: 5000,
          begrunnelse: 'ManglerOpptjening'
        }
      },
      inntekt: {
        beloep: 7500,
        inntektsdato: '2024-09-10',
        endringAarsaker: [{ aarsak: 'VarigLoennsendring', gjelderFra: '2024-06-30' }]
      },
      refusjon: null,
      sykmeldtFnr: '10107400090',
      avsender: { orgnr: '314418778', tlf: '12345678' },
      sykmeldingsperioder: [
        {
          fom: '2024-09-06',
          tom: '2024-09-08'
        },
        {
          fom: '2024-09-10',
          tom: '2024-09-17'
        }
      ],
      selvbestemtId: null,
      arbeidsforholdType: {
        type: 'UtenArbeidsforhold'
      },
      naturalytelser: [],
      flereArbeidsforhold: null
    });

    await formPage.assertVisibleText('Kvittering - innsendt inntektsmelding');
    // await expect(page.locator("h2:has-text('Kvittering - innsendt inntektsmelding')")).toBeVisible();
  });

  test('selvbestemt ambassadepersonell e.l. som skulle sendt inn ikke forespurt im', async ({ page }) => {
    await page.route('*/**/api/aktiveorgnr', (route) => route.fulfill({ status: 200, json: activeOrgnrEnkel }));
    // fill personnummer and next
    await page.route('*/**/api/sp-soeknader', (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(spSoeknader) })
    );
    await page.route('*/**/api/mine-tilganger', (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mineTilgangerEnkel.hierarki) })
    );
    const formPage = new FormPage(page);
    await page.getByLabel('Ansattes fødselsnummer').fill('10107400090');
    await velgArbeidsforholdUtenAaRegister(formPage);
    await page.getByRole('button', { name: 'Neste' }).click();

    await page.waitForURL('**/initieringFritatt');

    await formPage.assertVisibleText('Nav har bedt om inntektsmelding for disse periodene:');

    const periodegruppe = page.getByRole('radiogroup', {
      name: 'Nav har bedt om inntektsmelding for disse periodene:'
    });
    await periodegruppe
      .getByRole('radio', { name: 'Eller velg en annen periode du vil sende inntektsmelding for:' })
      .click();

    await page.getByLabel(/11\.09\.2024 - 15\.09\.2024/).check();

    await page.getByRole('button', { name: 'Neste' }).click();

    // fill phone and utbetalt
    await page.getByLabel('Telefon innsender').fill('12345678');

    await page.getByLabel('Telefon innsender').fill('12345678');

    await page.getByLabel('Utbetalt under arbeidsgiverperiode').fill('5000');
    // short AGP reason
    await page
      .getByLabel('Velg begrunnelse for kort arbeidsgiverperiode')
      .selectOption({ label: 'Det er ikke fire ukers opptjeningstid' });
    // click last Endre and change amount
    await page.getByRole('button', { name: 'Endre' }).last().click();
    const amtInput = page.locator('[data-cy="inntekt-beloep-input"]');
    await amtInput.fill('7500');
    // select endringsårsak Varig lønnsendring
    await page.getByLabel('Velg endringsårsak').selectOption({ label: 'Varig lønnsendring' });
    await page.getByLabel('Lønnsendring gjelder fra').fill('30.06.24');
    // refusjon = Nei
    await formPage.checkRadioButton('Betaler arbeidsgiver lønn og krever refusjon under sykefraværet?', 'Nei');
    await answerFullLonnIfVisible(page);
    await answerFaisuIfVisible(page);
    // confirm + send
    await formPage.checkCheckbox('Jeg bekrefter at opplysningene jeg har gitt, er riktige og fullstendige.');

    // assert payload
    const req2Promise = page.waitForRequest('*/**/api/selvbestemt-inntektsmelding');
    await formPage.clickButton('Send');
    const req2 = await req2Promise;
    expect(JSON.parse(req2.postData()!)).toEqual({
      agp: {
        perioder: [{ fom: '2024-09-06', tom: '2024-09-15' }],
        redusertLoennIAgp: {
          beloep: 5000,
          begrunnelse: 'ManglerOpptjening'
        }
      },
      inntekt: {
        beloep: 7500,
        inntektsdato: '2024-09-06',
        endringAarsaker: [{ aarsak: 'VarigLoennsendring', gjelderFra: '2024-06-30' }]
      },
      refusjon: null,
      sykmeldtFnr: '10107400090',
      avsender: { orgnr: '314418778', tlf: '12345678' },
      sykmeldingsperioder: [
        {
          fom: '2024-09-11',
          tom: '2024-09-15'
        }
      ],
      selvbestemtId: null,
      arbeidsforholdType: {
        type: 'MedArbeidsforhold',
        vedtaksperiodeId: '8396932c-9656-3f65-96b2-3e37eacff584'
      },
      naturalytelser: [],
      flereArbeidsforhold: null
    });

    await expect(page.locator("h2:has-text('Kvittering - innsendt inntektsmelding')")).toBeVisible();
  });

  test('selvbestemt med refusjon', async ({ page }) => {
    await page.route('*/**/api/sp-soeknader', (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(spSoeknader) })
    );
    await page.route('*/**/api/mine-tilganger', (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mineTilgangerEnkel.hierarki) })
    );
    const formPage = new FormPage(page);
    // select fødselsnummer and next
    await page.getByLabel('Ansattes fødselsnummer').fill('25087327879');
    await formPage.checkRadioButton(situasjoner, over16Dager);

    await formPage.clickButton('Neste');
    await page.waitForURL('**/im-dialog/initieringAnnet');

    // choose period with ferie dager
    await page.getByLabel('Eller velg en annen periode du vil sende inntektsmelding for:').check();
    await page.getByLabel(/11\.09\.2024 - 15\.09\.2024/).check();
    await formPage.clickButton('Neste');

    // fill utbetalt under AGP
    await page.getByLabel('Utbetalt under arbeidsgiverperiode').fill('5000');
    // choose kort AGP begrunnelse
    await page
      .getByLabel('Velg begrunnelse for kort arbeidsgiverperiode')
      .selectOption({ label: 'Det er ikke fire ukers opptjeningstid' });
    // click last Endre to change inntekt
    await page.getByRole('button', { name: 'Endre' }).last().click();

    // clear and fill new inntekt
    const manedslonn = page.getByLabel('Månedslønn 06.09.2024');
    await expect(manedslonn).not.toHaveValue('');
    await expect(async () => {
      await manedslonn.fill('7500');
      await expect(manedslonn).toHaveValue('7500');
    }).toPass();
    // select endringsårsak Ferie
    await page.getByLabel('Velg endringsårsak').selectOption({ label: 'Ferie' });
    // fill ferie-perioder
    await formPage.fillInputLast('Ferie til', '07.07.24');
    await formPage.fillInputLast('Ferie fra', '01.07.24');
    // select refusjon under sykefraværet = Ja
    await formPage.checkRadioButton('Betaler arbeidsgiver lønn og krever refusjon under sykefraværet?', 'Ja');

    await formPage.checkRadioButton(
      'Er det endringer i refusjonsbeløpet eller skal refusjonen opphøre i perioden?',
      'Nei'
    );
    await answerFullLonnIfVisible(page);
    await answerFaisuIfVisible(page);
    // fill phone and confirm
    await formPage.fillInputLast('Telefon innsender', '12345678');
    await formPage.checkCheckbox('Jeg bekrefter at opplysningene jeg har gitt, er riktige og fullstendige.');
    // send

    // assert payload
    const reqPromise = page.waitForRequest('*/**/api/selvbestemt-inntektsmelding');
    await formPage.clickButton('Send');
    const req = await reqPromise;
    expect(JSON.parse(req.postData()!)).toEqual({
      agp: {
        perioder: [{ fom: '2024-09-06', tom: '2024-09-15' }],
        redusertLoennIAgp: {
          beloep: 5000,
          begrunnelse: 'ManglerOpptjening'
        }
      },
      inntekt: {
        beloep: 7500,
        inntektsdato: '2024-09-06',
        endringAarsaker: [
          {
            aarsak: 'Ferie',
            ferier: [{ fom: '2024-07-01', tom: '2024-07-07' }]
          }
        ]
      },
      refusjon: {
        beloepPerMaaned: 7500,
        endringer: []
      },
      sykmeldtFnr: '25087327879',
      avsender: { orgnr: '810007842', tlf: '12345678' },
      sykmeldingsperioder: [{ fom: '2024-09-11', tom: '2024-09-15' }],
      selvbestemtId: null,
      arbeidsforholdType: {
        type: 'MedArbeidsforhold',
        vedtaksperiodeId: '8396932c-9656-3f65-96b2-3e37eacff584'
      },
      naturalytelser: [],
      flereArbeidsforhold: null
    });

    // confirm receipt page
    await expect(page.locator("h2:has-text('Kvittering - innsendt inntektsmelding')")).toBeVisible();
    await expect(page).toHaveURL('/im-dialog/kvittering/agi/f32852af-888e-4d0c-ad67-081f22ee5c12');
  });

  test('venter på ferdige arbeidsgivervalg og deretter søknadssvar før innsending', async ({ page }) => {
    let frigiTilganger!: () => void;
    let frigiSoeknader!: () => void;
    const tilgangerKlare = new Promise<void>((resolve) => {
      frigiTilganger = resolve;
    });
    const soeknaderKlare = new Promise<void>((resolve) => {
      frigiSoeknader = resolve;
    });
    const arbeidsforhold = {
      ...activeOrgnr,
      underenheter: [
        ...activeOrgnr.underenheter,
        { orgnrUnderenhet: '810007982', virksomhetsnavn: 'ANSTENDIG PIGGSVIN SYKEHJEM' }
      ]
    };
    await page.route('*/**/api/aktiveorgnr', (route) => route.fulfill({ status: 200, json: arbeidsforhold }));
    await page.route('*/**/api/mine-tilganger', async (route) => {
      await tilgangerKlare;
      await route.fulfill({ status: 200, json: mineTilganger.hierarki });
    });
    await page.route('*/**/api/sp-soeknader', async (route) => {
      await soeknaderKlare;
      await route.fulfill({ status: 404, json: {} });
    });

    try {
      await page.getByLabel('Ansattes fødselsnummer').fill('25087327879');
      await velgArbeidsforholdUtenAaRegister(new FormPage(page));
      const arbeidsforholdResponse = page.waitForResponse('*/**/api/aktiveorgnr');
      await page.getByRole('button', { name: 'Neste' }).click();
      await page.waitForURL('**/initieringFritatt');
      await arbeidsforholdResponse;

      await expect(page.getByRole('combobox')).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Neste' })).toHaveCount(0);

      frigiTilganger();
      const arbeidsgivervalg = page.getByRole('combobox', { name: /Hvilken underenhet/ });
      await expect(arbeidsgivervalg).toBeVisible();
      await arbeidsgivervalg.click();
      await expect(page.getByRole('option')).toHaveCount(2);
      const soeknadsRequest = page.waitForRequest('*/**/api/sp-soeknader');
      await page
        .getByRole('option', {
          name: 'Orgnr. 810007842 - ANSTENDIG PIGGSVIN BARNEHAGE',
          exact: true
        })
        .click();
      expect((await soeknadsRequest).postDataJSON()).toEqual({ fnr: '25087327879', orgnummer: '810007842' });
      await expect(page.getByRole('button', { name: 'Neste' })).toHaveCount(0);
      await expect(page.getByRole('radio')).toHaveCount(0);

      frigiSoeknader();
      await page.getByRole('button', { name: 'Neste' }).click();
      await expect(page).toHaveURL(/\/unntattAaRegisteret$/);
    } finally {
      frigiTilganger();
      frigiSoeknader();
    }
  });
});
