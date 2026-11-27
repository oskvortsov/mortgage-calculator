import assert from 'node:assert/strict';
import test from 'node:test';
import { MortgageCalculator } from '../../src/mortgage/MortgageCalculator.ts';

const assumptions = {
  accounts: [{ name: 'Денежный рынок', balanceRub: 1_200_000, annualRatePercent: 12, bankDeposit: false }],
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
    contractKeyRatePercent: 14,
    projectedKeyRatePercent: 12,
    taxRatePercent: 35,
    monthlyOverrideRub: 1_000,
  },
};

function closeTo(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-7, `Ожидали ${expected}, получили ${actual}`);
}

test('сверяет остатки, капитал и расходы двух сценариев за первый месяц', () => {
  const result = MortgageCalculator.calculate(assumptions);
  const [opening, month] = result.rows;

  assert.deepEqual(
    [opening.scheduled.assetsRub, opening.scheduled.debtRub, opening.prepaid.assetsRub, opening.prepaid.debtRub],
    [1_200_000, 1_000_000, 800_000, 600_000],
  );
  assert.deepEqual(month.scheduled, {
    month: 1, assetsRub: 1_210_000, debtRub: 995_000, netRub: 215_000,
    mortgagePaymentRub: 10_000, interestRub: 5_000, investmentTaxRub: 3_000, benefitTaxRub: 1_000,
  });
  assert.deepEqual(month.prepaid, {
    month: 1, assetsRub: 811_400, debtRub: 597_000, netRub: 214_400,
    mortgagePaymentRub: 6_000, interestRub: 3_000, investmentTaxRub: 2_000, benefitTaxRub: 600,
  });
  assert.deepEqual(result.costs, {
    scheduled: { mortgagePaymentRub: 10_000, interestRub: 5_000, investmentTaxRub: 3_000, benefitTaxRub: 1_000 },
    prepaid: { mortgagePaymentRub: 6_000, interestRub: 3_000, investmentTaxRub: 2_000, benefitTaxRub: 600 },
  });
  assert.equal(result.deltaRub, 600);
  assert.equal(result.adjustedPaymentRub, 6_000);
});

test('нулевой взнос совпадает с графиком, а взнос в 1 ₽ даёт ненулевую разницу', () => {
  const zero = MortgageCalculator.calculate({ ...assumptions, prepaymentRub: 0 });
  assert.equal(zero.deltaRub, 0);
  assert.deepEqual(zero.rows[1].scheduled, zero.rows[1].prepaid);

  const one = MortgageCalculator.calculate({ ...assumptions, prepaymentRub: 1 });
  closeTo(one.deltaRub, 0.0015);
  assert.equal(one.rows[0].prepaid.debtRub, 999_999);
});

test('ограничивает взнос резервом и остатком долга', () => {
  const capped = MortgageCalculator.calculate({ ...assumptions, reserveRub: 500_000, prepaymentRub: 900_000 });
  assert.equal(capped.maxPrepaymentRub, 700_000);
  assert.equal(capped.prepaymentRub, 700_000);
  assert.equal(capped.rows[0].prepaid.assetsRub, 500_000);

  const paidOff = MortgageCalculator.calculate({ ...assumptions, prepaymentRub: null });
  assert.equal(paidOff.prepaymentRub, 1_000_000);
  assert.equal(paidOff.adjustedPaymentRub, 0);
  assert.equal(paidOff.costs.prepaid.benefitTaxRub, 0);
  // 200 000 ₽ + 2 000 ₽ дохода + 12 000 ₽ пополнения − 500 ₽ налога.
  assert.equal(paidOff.rows[1].prepaid.assetsRub, 213_500);

  const unavailable = MortgageCalculator.calculate({ ...assumptions, reserveRub: 1_300_000, prepaymentRub: null });
  assert.equal(unavailable.prepaymentRub, 0);
});

test('уменьшение срока сохраняет платёж и быстрее снижает остаток долга', () => {
  const result = MortgageCalculator.calculate({ ...assumptions, prepaymentMode: 'term' });
  assert.equal(result.adjustedPaymentRub, 10_000);
  assert.equal(result.rows[1].prepaid.debtRub, 593_000);
  assert.equal(result.rows[1].prepaid.assetsRub, 807_400);
});

test('начисляет матвыгоду по меньшей ключевой ставке и учитывает выключатель', () => {
  const noOverride = { ...assumptions.benefit, monthlyOverrideRub: null };
  const taxable = MortgageCalculator.calculate({ ...assumptions, benefit: noOverride });
  closeTo(taxable.mortgageCostPercent, 6.7);
  closeTo(taxable.rows[1].scheduled.benefitTaxRub, 7_000 / 12);
  closeTo(taxable.rows[1].prepaid.benefitTaxRub, 350);

  const disabled = MortgageCalculator.calculate({ ...assumptions, benefit: { ...noOverride, enabled: false } });
  assert.equal(disabled.mortgageCostPercent, 6);
  assert.equal(disabled.costs.scheduled.benefitTaxRub, 0);

  const belowMortgage = MortgageCalculator.calculate({
    ...assumptions, benefit: { ...noOverride, projectedKeyRatePercent: 6 },
  });
  assert.equal(belowMortgage.costs.scheduled.benefitTaxRub, 0);
});

test('применяет прогрессивный НДФЛ к зарплате и только к нужной части дохода по счетам', () => {
  const salary = MortgageCalculator.calculate({ ...assumptions, monthlySalaryRub: 500_000 });
  assert.equal(salary.salaryTaxRub, 882_000);

  const joint = MortgageCalculator.calculate({ ...assumptions, taxMode: 'joint', otherAnnualIncomeRub: 4_990_000 });
  // Из 12 000 ₽ дохода первые 10 000 ₽ облагаются по 15%, оставшиеся 2 000 ₽ — по 18%.
  assert.equal(joint.rows[1].scheduled.investmentTaxRub, 1_860);

  const separate = MortgageCalculator.calculate({ ...assumptions, taxMode: 'separate', otherAnnualIncomeRub: 4_990_000 });
  assert.equal(separate.rows[1].scheduled.investmentTaxRub, 1_560);
});

test('вклад использует необлагаемый лимит заново после 12 месяцев', () => {
  const deposit = MortgageCalculator.calculate({
    ...assumptions,
    accounts: [{ name: 'Вклад', balanceRub: 100_000, annualRatePercent: 12, bankDeposit: true }],
    horizonMonths: 13, debtRub: 0, monthlyPaymentRub: 0, monthlySavingsRub: 0, depositAllowanceRub: 1_000,
  });
  assert.equal(deposit.rows[1].scheduled.investmentTaxRub, 0);
  closeTo(deposit.rows[2].scheduled.investmentTaxRub, 252.5);
  const thirteenthMonthYield = deposit.rows[12].scheduled.assetsRub * 0.01;
  closeTo(deposit.rows[13].scheduled.investmentTaxRub, (thirteenthMonthYield - 1_000) * 0.25);
});

test('списывает средства с меньшей доходностью и пополняет счёт с большей доходностью', () => {
  const result = MortgageCalculator.calculate({
    ...assumptions, fixedTaxPercent: 0,
    accounts: [
      { name: 'Быстрый', balanceRub: 500_000, annualRatePercent: 12, bankDeposit: false },
      { name: 'Медленный', balanceRub: 500_000, annualRatePercent: 0, bankDeposit: false },
    ],
    horizonMonths: 2,
  });
  assert.equal(result.rows[0].prepaid.assetsRub, 600_000);
  // Доход первого месяца 5 000 ₽, пополнение 5 400 ₽, быстрый счёт теперь 510 400 ₽.
  assert.equal(result.rows[1].prepaid.assetsRub, 610_400);
  closeTo(result.rows[2].prepaid.assetsRub, 620_907);
});

test('срок до полного погашения учитывает резерв и может выходить за горизонт отчёта', () => {
  const result = MortgageCalculator.calculate({
    ...assumptions, accounts: [], debtRub: 100_000, mortgageRatePercent: 0,
    monthlyPaymentRub: 10_000, monthlySavingsRub: 20_000, reserveRub: 20_000,
    benefit: { ...assumptions.benefit, enabled: false },
  });
  assert.equal(result.rows.length, 2);
  assert.equal(result.closingMonth, 4);
  assert.equal(result.rows[1].scheduled.assetsRub, 20_000);
});

test('повторный прогноз детерминирован и сохраняет входной порядок и суммы счетов', () => {
  const snapshot = structuredClone(assumptions);
  const initial = MortgageCalculator.calculate(assumptions);
  assert.deepEqual(MortgageCalculator.calculate(assumptions), initial);
  assert.deepEqual(assumptions, snapshot);
});

test('пополняет выбранный счёт и начисляет доход с учётом пополнений', () => {
  const input = {
    ...assumptions,
    accounts: [
      { name: 'Денежный рынок', balanceRub: 100_000, annualRatePercent: 12, bankDeposit: false },
      { name: 'Накопительный', balanceRub: 100_000, annualRatePercent: 0, bankDeposit: true },
    ],
    debtRub: 0, monthlyPaymentRub: 0, monthlySavingsRub: 10_000, fixedTaxPercent: 0, horizonMonths: 2,
  };
  const automatic = MortgageCalculator.calculate(input);
  const selected = MortgageCalculator.calculate({ ...input, contributionAccountIndex: 1 });
  assert.equal(selected.rows[1].scheduled.assetsRub, 211_000);
  assert.equal(selected.rows[2].scheduled.assetsRub, 222_010);
  assert.equal(automatic.rows[2].scheduled.assetsRub, 222_110);
  assert.deepEqual(MortgageCalculator.calculate({ ...input, contributionAccountIndex: 20 }), automatic);
});
