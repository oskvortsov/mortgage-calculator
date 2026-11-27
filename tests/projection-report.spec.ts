import { readFile } from "node:fs/promises";

import { expect, test, type Page } from '@playwright/test';

const oneMonthCase = {
  accounts: [{ id: 1, name: 'Контрольный счёт', balanceRub: 1_200_000, annualRatePercent: 12, bankDeposit: false }],
  debtRub: 1_000_000,
  mortgageRatePercent: 6,
  monthlyPaymentRub: 10_000,
  monthlySavingsRub: 2_000,
  reserveRub: 0,
  prepaymentRub: 400_000,
  prepaymentMode: 'payment',
  horizonMonths: 1,
  monthlySalaryRub: 0,
  otherAnnualIncomeRub: 0,
  taxMode: 'fixed',
  fixedTaxPercent: 25,
  depositAllowanceRub: 0,
  benefit: {
    enabled: true,
    contractKeyRatePercent: 0,
    projectedKeyRatePercent: 0,
    taxRatePercent: 35,
    monthlyOverrideRub: 1_000,
  },
};

async function openProjection(page: Page, fixture = oneMonthCase) {
  await page.addInitScript(values => {
    const key = 'mortgage-calculator.form.v1';
    if (localStorage.getItem(key) === null) {
      localStorage.setItem(key, JSON.stringify({ showExample: false, values }));
    }
  }, fixture);
  await page.goto('/');
}

test('график капитала, таблица и карточки сходятся на одном месяце', async ({ page }) => {
  await openProjection(page);

  // По графику: (1 200 000 + 12 000 + 2 000 − 3 000 − 1 000) − 995 000 = 215 000.
  // Досрочно: (800 000 + 8 000 + 2 000 + 4 000 − 2 000 − 600) − 597 000 = 214 400.
  const chart = page.getByRole('tabpanel', { name: 'Капитал' }).getByRole('application');
  await chart.focus();
  await chart.press('ArrowRight');
  const tooltip = page.getByRole('tabpanel', { name: 'Капитал' }).locator('.recharts-tooltip-wrapper');
  await expect(tooltip).toBeVisible();
  await expect(tooltip).toContainText('Месяц 1');
  await expect(tooltip).toContainText(/215\s000\s₽/);
  await expect(tooltip).toContainText(/214\s400\s₽/);
  await expect(page.locator('.strategy-comparison')).toContainText('600 ₽ больше');

  await page.getByRole('radio', { name: 'Погасить досрочно' }).press('Space');
  await expect(page.locator('.strategy-results')).toContainText(/214\s400\s₽/);
  await expect(page.locator('.strategy-comparison')).toContainText('600 ₽ меньше');

  await page.getByRole('tab', { name: 'По месяцам' }).click();
  const finalRow = page.getByRole('row').filter({ has: page.getByRole('cell', { name: '1', exact: true }) });
  await expect(finalRow.getByRole('cell')).toHaveText([
    '1', /1\s210\s000\s₽/, /811\s400\s₽/, /995\s000\s₽/, /597\s000\s₽/, /215\s000\s₽/, /214\s400\s₽/,
  ]);
});

test('график расходов показывает проценты, НДФЛ по счетам и налог на матвыгоду', async ({ page }) => {
  await openProjection(page);
  await page.getByRole('tab', { name: 'Расходы' }).click();
  const panel = page.getByRole('tabpanel', { name: 'Расходы' });
  const chart = panel.getByRole('application');
  const tooltip = panel.locator('.recharts-tooltip-wrapper');
  const expected = [
    { label: 'Проценты по ипотеке', scheduled: /5\s000\s₽/, prepaid: /3\s000\s₽/ },
    { label: 'Налог по счетам', scheduled: /3\s000\s₽/, prepaid: /2\s000\s₽/ },
    { label: 'Налог на матвыгоду', scheduled: /1\s000\s₽/, prepaid: /600\s₽/ },
  ];

  await chart.focus();
  for (const [index, { label, scheduled, prepaid }] of expected.entries()) {
    if (index > 0) await chart.press('ArrowRight');
    await expect(tooltip).toBeVisible();
    await expect(tooltip).toContainText(label);
    await expect(tooltip).toContainText(scheduled);
    await expect(tooltip).toContainText(prepaid);
    const row = panel.getByRole('row').filter({ hasText: label });
    await expect(row.getByRole('cell')).toHaveText([scheduled, prepaid]);
  }

  await expect(page.locator('.strategy-results')).toContainText(/6\s000\s₽/);
});

test('итог равен разнице сумм на графике при округлении до рубля', async ({ page }) => {
  await openProjection(page, { ...oneMonthCase, monthlySavingsRub: 2_000.4, prepaymentRub: 400_400 });

  // Точные суммы 215 000,40 ₽ и 214 399,80 ₽. На экране они отличаются на 600 ₽.
  const panel = page.getByRole('tabpanel', { name: 'Капитал' });
  const chart = panel.getByRole('application');
  await chart.focus();
  await chart.press('ArrowRight');
  const tooltip = panel.locator('.recharts-tooltip-wrapper');
  await expect(tooltip).toContainText(/215\s000\s₽/);
  await expect(tooltip).toContainText(/214\s400\s₽/);
  await expect(page.locator('.strategy-comparison')).toContainText('600 ₽ больше');
});

test('вид графика меняется, а столбцы показывают счета, долг и разницу для обоих сценариев', async ({ page }) => {
  await openProjection(page);
  const panel = page.getByRole('tabpanel', { name: 'Капитал' });
  const chart = panel.getByRole('application');
  const tooltip = panel.locator('.recharts-tooltip-wrapper');
  async function hoverFinalMonth() {
    const xTick = await panel.getByText('1 мес.', { exact: true }).boundingBox();
    const plot = await chart.boundingBox();
    if (!xTick || !plot) throw new Error('График или отметка последнего месяца отсутствует');
    // Stay inside the plot even when the last line point sits on its right edge.
    await page.mouse.move(xTick.x + xTick.width / 2 - 2, plot.y + plot.height / 2);
    await expect(tooltip).toContainText('Месяц 1');
  }
  const chartType = panel.getByRole('textbox', { name: 'Вид графика' });

  for (const type of ['Линии', 'Столбцы капитала']) {
    await chartType.click();
    await page.getByRole('option', { name: type }).click();
    await hoverFinalMonth();
    await expect(tooltip).toContainText(/215\s000\s₽/);
    await expect(tooltip).toContainText(/214\s400\s₽/);
  }

  await chartType.click();
  await page.getByRole('option', { name: 'Накопления и долг' }).click();
  await hoverFinalMonth();
  await expect(tooltip).toContainText(/1\s210\s000\s₽/);
  await expect(tooltip).toContainText(/995\s000\s₽/);
  await expect(tooltip).toContainText(/215\s000\s₽/);

  await panel.getByRole('textbox', { name: 'Сценарий для графика' }).click();
  await page.getByRole('option', { name: 'Досрочно' }).click();
  await hoverFinalMonth();
  await expect(tooltip).toContainText(/811\s400\s₽/);
  await expect(tooltip).toContainText(/597\s000\s₽/);
  await expect(tooltip).toContainText(/214\s400\s₽/);
});

test('нулевой взнос объяснён, а доступный взнос запускает сравнение', async ({ page }) => {
  await openProjection(page, { ...oneMonthCase, prepaymentRub: 0 });
  await expect(page.getByText('При нулевом взносе оба сценария идут по одному графику.')).toBeVisible();
  await expect(page.locator('.hero strong')).toHaveText(/215\s000\s₽/);

  await page.getByRole('button', { name: /Сравнить со взносом 1\s000\s000/ }).click();
  await expect(page.locator('.strategy-panel')).toContainText(/Сравнение со взносом 1\s000\s000\s₽/);
  await expect(page.locator('.strategy-comparison')).toContainText(/1\s500\s₽ меньше/);
});

test('капитал в карточке и CSV равен видимой сумме на счетах минус видимый долг', async ({ page }) => {
  await openProjection(page, {
    ...oneMonthCase,
    accounts: [{ ...oneMonthCase.accounts[0], balanceRub: 200_000.6, annualRatePercent: 0 }],
    debtRub: 100_000.4,
    mortgageRatePercent: 0,
    monthlyPaymentRub: 0,
    monthlySavingsRub: 0,
    prepaymentRub: 0,
    benefit: { ...oneMonthCase.benefit, enabled: false },
  });
  const summary = page.locator('.strategy-results');
  await expect(summary).toContainText(/200\s001\s₽/);
  await expect(summary).toContainText(/100\s000\s₽/);
  await expect(summary).toContainText(/100\s001\s₽/);

  const downloadEvent = page.waitForEvent('download');
  await page.getByRole('button', { name: 'CSV' }).click();
  const download = await downloadEvent;
  const path = await download.path();
  const contents = await readFile(path, 'utf8');
  const lastRow = contents.trim().split(/\r?\n/).at(-1);
  expect(lastRow?.split(';').slice(0, 7)).toEqual(['1','200001','100000','100001','200001','100000','100001']);
});

test('ввод 0 ₽ отключает досрочку, а ввод 1 ₽ показывает даже долю копейки', async ({ page }) => {
  await openProjection(page);
  const amount = page.getByRole('textbox', { name: 'Досрочка сейчас', exact: true });

  await amount.fill('0');
  await amount.press('Tab');
  await expect(page.getByText('При нулевом взносе оба сценария идут по одному графику.')).toBeVisible();

  await amount.fill('1');
  await amount.press('Tab');
  await expect(page.locator('.strategy-comparison')).toContainText('< 0,01 ₽ меньше');
  await expect(page.locator('.strategy-panel')).toContainText('Сравнение со взносом 1 ₽');

  await page.getByRole('textbox', { name: 'Через сколько месяцев сравнить стратегии' }).fill('12');
  await expect(page.locator('.strategy-comparison')).toContainText('0,02 ₽ меньше');

  await amount.fill('');
  await amount.press('Tab');
  await expect(page.locator('.strategy-panel')).toContainText(/Сравнение со взносом 1\s000\s000\s₽/);
});

test('таблица выплат суммирует налоги, ипотечные платежи и досрочный взнос', async ({ page }) => {
  await openProjection(page, { ...oneMonthCase, monthlySalaryRub: 100_000, otherAnnualIncomeRub: 120_000 });
  const summary = page.getByRole('table', { name: 'Налоги и выплаты' });
  const amounts = (label: string) =>
    summary.getByRole('row').filter({ has: page.getByRole('rowheader', { name: label, exact: true }) }).getByRole('cell');

  await expect(amounts('НДФЛ с зарплаты')).toHaveText([/13\s000\s₽/, /13\s000\s₽/]);
  await expect(amounts('НДФЛ с других доходов')).toHaveText([/1\s300\s₽/, /1\s300\s₽/]);
  await expect(amounts('Всего налогов')).toHaveText([/18\s300\s₽/, /16\s900\s₽/]);
  await expect(amounts('Ежемесячные платежи по ипотеке')).toHaveText([/10\s000\s₽/, /6\s000\s₽/]);
  await expect(amounts('Досрочный взнос')).toHaveText([/0\s₽/, /400\s000\s₽/]);
  await expect(amounts('Всего выплат')).toHaveText([/28\s300\s₽/, /422\s900\s₽/]);
});

test('можно выбрать счёт для пополнений и восстановить выбор после перезагрузки', async ({ page }) => {
  await openProjection(page, {
    ...oneMonthCase,
    accounts: [
      { id: 1, name: 'Денежный рынок', balanceRub: 100_000, annualRatePercent: 12, bankDeposit: false },
      { id: 2, name: 'Накопительный', balanceRub: 100_000, annualRatePercent: 0, bankDeposit: true },
    ],
    debtRub: 0, monthlyPaymentRub: 0, monthlySavingsRub: 10_000, horizonMonths: 2, fixedTaxPercent: 0,
  });
  const destination = page.getByRole('textbox', { name: 'Куда пополнять каждый месяц' });
  const summary = page.locator('.strategy-results');
  await expect(summary).toContainText(/222\s110\s₽/);
  await destination.click();
  await page.getByRole('option', { name: 'Накопительный', exact: true }).click();
  await expect(summary).toContainText(/222\s010\s₽/);
  await page.reload();
  await expect(destination).toHaveValue('Накопительный');
  await expect(summary).toContainText(/222\s010\s₽/);
});

test('главная карточка показывает отрицательный капитал выбранной стратегии', async ({ page }) => {
  await openProjection(page, {
    ...oneMonthCase,
    accounts: [{ ...oneMonthCase.accounts[0], balanceRub: 100_000 }],
    prepaymentRub: 20_000,
  });
  const headlineBalance = page.locator('.hero strong');
  await expect(headlineBalance).toHaveText(/[-−]893\s250\s₽/);
  await expect(page.locator('.hero')).toContainText(/На счетах 101\s750\s₽ − остаток долга 995\s000\s₽/);
  await expect(page.getByRole('heading', { name: 'Капитал без досрочного взноса через 1 мес.' })).toBeVisible();

  await page.getByRole('radio', { name: 'Погасить досрочно' }).press('Space');
  await expect(page.getByRole('heading', { name: 'Капитал после досрочного взноса через 1 мес.' })).toBeVisible();
  await expect(headlineBalance).toHaveText(/[-−]893\s280\s₽/);
  await expect(page.locator('.hero')).toContainText(/На счетах 81\s820\s₽ − остаток долга 975\s100\s₽/);

  await page.getByRole('radio', { name: 'Платить по графику' }).press('Space');
  await expect(headlineBalance).toHaveText(/[-−]893\s250\s₽/);
});

test('крупный досрочный взнос открывает свой сценарий и показывает оба остатка долга', async ({ page }) => {
  await openProjection(page, {
    ...oneMonthCase,
    accounts: [{ ...oneMonthCase.accounts[0], balanceRub: 7_100_000 }],
    debtRub: 8_000_000, mortgageRatePercent: 3, monthlyPaymentRub: 80_000, prepaymentRub: 0, horizonMonths: 12,
  });

  const amount = page.getByRole('textbox', { name: 'Досрочка сейчас', exact: true });
  await amount.fill('7000000');
  await amount.press('Tab');
  await expect(page.getByRole('radio', { name: 'Погасить досрочно' })).toBeChecked();
  const balances = page.locator('.strategy-results');
  await expect(balances.getByText('Долг через 12 мес. без досрочки').locator('..')).toContainText(/7\s270\s017\s₽/);
  await expect(balances.getByText('Долг через 12 мес. после досрочки').locator('..')).toContainText(/908\s752\s₽/);
  await expect(balances.getByText('Начальный платёж в месяц').locator('..')).toContainText(/10\s000\s₽/);

  await page.getByRole('radio', { name: 'Платить по графику' }).press('Space');
  await expect(balances).toContainText(/908\s752\s₽/);
  await expect(balances.getByText('Начальный платёж в месяц').locator('..')).toContainText(/80\s000\s₽/);
});

test('ссылка передаёт исходные параметры и стратегию без перезаписи локального сценария', async ({ page }) => {
  await openProjection(page);
  await page.getByRole('radio', { name: 'Погасить досрочно' }).press('Space');
  await page.getByRole('button', { name: 'Поделиться', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Поделиться стратегией' });
  const link = new URL(await dialog.getByRole('textbox', { name: 'Ссылка на стратегию' }).inputValue());
  expect(link.searchParams.get('strategy')).toBe('prepaid');
  expect(JSON.parse(link.searchParams.get('params') ?? '')).toEqual(oneMonthCase);

  const storedBaseline = { ...oneMonthCase, prepaymentRub: 0 };
  await page.evaluate(values => localStorage.setItem('mortgage-calculator.form.v1', JSON.stringify({
    values, showExample: false, strategy: 'scheduled',
  })), storedBaseline);

  await page.goto(link.href);
  await expect(page.getByRole('radio', { name: 'Погасить досрочно' })).toBeChecked();
  await expect(page.locator('.hero strong')).toHaveText(/214\s400\s₽/);
  await expect(page.getByText('Стратегия открыта по ссылке. Изменения действуют в этой вкладке.')).toBeVisible();

  const invalidLink = new URL(link);
  invalidLink.searchParams.set('params', '{bad-json');
  await page.goto(invalidLink.href);
  await expect(page.getByRole('radio', { name: 'Платить по графику' })).toBeChecked();
  await expect(page.getByRole('textbox', { name: 'Досрочка сейчас' })).toHaveValue(/0\s₽/);
  await expect(page.locator('.hero strong')).toHaveText(/215\s000\s₽/);
});
