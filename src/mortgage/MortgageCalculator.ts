import { benefitRatePercent, investmentTax, progressiveTax } from './taxes.ts';
import type { Assumptions, Month, Projection, ScenarioCosts } from './types.ts';

const MONTHS_PER_YEAR = 12;
const MAX_MONTHS = 360;

function withdrawLowestYield(accounts: { balanceRub: number }[], amountRub: number) {
  for (const account of accounts) {
    const withdrawalRub = Math.min(amountRub, account.balanceRub);
    account.balanceRub -= withdrawalRub;
    amountRub -= withdrawalRub;
    if (amountRub === 0) break;
  }
  return amountRub;
}

function summarize(rows: readonly Month[]): ScenarioCosts {
  return rows.reduce((total, row) => ({
    mortgagePaymentRub: total.mortgagePaymentRub + row.mortgagePaymentRub,
    interestRub: total.interestRub + row.interestRub,
    investmentTaxRub: total.investmentTaxRub + row.investmentTaxRub,
    benefitTaxRub: total.benefitTaxRub + row.benefitTaxRub,
  }), { mortgagePaymentRub: 0, interestRub: 0, investmentTaxRub: 0, benefitTaxRub: 0 });
}

export class MortgageCalculator {
  /**
   * Сравнивает оба сценария при одинаковом месячном бюджете.
   * Ставки передаются в процентах годовых, суммы — в рублях.
   * Месяц 0 отражает состояние сразу после взноса. Прогноз не меняет входные данные.
   */
  static calculate(input: Assumptions): Projection {
    const horizonMonths = Math.max(1, Math.min(MAX_MONTHS, Math.trunc(input.horizonMonths)));
    const assetsRub = input.accounts.reduce((total, account) => total + account.balanceRub, 0);
    const spendableRub = Math.max(0, assetsRub - input.reserveRub);
    const maxPrepaymentRub = Math.min(spendableRub, input.debtRub);
    const prepaymentRub = Math.min(input.prepaymentRub ?? maxPrepaymentRub, maxPrepaymentRub);
    const benefitPercent = benefitRatePercent(input);
    const baseline = this.simulate(input, 0, benefitPercent, MAX_MONTHS);
    const prepayment = this.simulate(input, prepaymentRub, benefitPercent, horizonMonths);
    const baselineRows = baseline.rows.slice(0, horizonMonths + 1);
    const deltaRub = baselineRows[horizonMonths].netRub - prepayment.rows[horizonMonths].netRub;
    const annualSalaryRub = input.monthlySalaryRub * MONTHS_PER_YEAR;
    const salaryTaxRub = progressiveTax(annualSalaryRub);
    const annualOtherIncomeTaxRub = progressiveTax(annualSalaryRub + input.otherAnnualIncomeRub) - salaryTaxRub;
    const periodYears = horizonMonths / MONTHS_PER_YEAR;

    return {
      horizonMonths, assetsRub, prepaymentRub, maxPrepaymentRub, deltaRub,
      closingMonth: baseline.closingMonth,
      adjustedPaymentRub: prepayment.paymentRub,
      mortgageCostPercent: input.mortgageRatePercent + benefitPercent,
      salaryTaxRub,
      periodIncomeTaxes: {
        salaryTaxRub: salaryTaxRub * periodYears,
        otherIncomeTaxRub: annualOtherIncomeTaxRub * periodYears,
      },
      rows: baselineRows.map((scheduled, index) => ({ month: scheduled.month, scheduled, prepaid: prepayment.rows[index] })),
      costs: { scheduled: summarize(baselineRows), prepaid: summarize(prepayment.rows) },
    };
  }

  private static simulate(input: Assumptions, prepaymentRub: number, benefitPercent: number, horizonMonths: number) {
    const accounts = input.accounts.map(account => ({ ...account }));
    const destination = input.contributionAccountIndex === undefined ? undefined : accounts[input.contributionAccountIndex];
    accounts.sort((first, second) => first.annualRatePercent - second.annualRatePercent);
    if (!accounts.length) accounts.push({ name: '', balanceRub: 0, annualRatePercent: 0, bankDeposit: false });
    const contributionAccount = destination ?? accounts[accounts.length - 1];
    withdrawLowestYield(accounts, prepaymentRub);

    let debtRub = input.debtRub - prepaymentRub;
    const paymentScale = input.prepaymentMode === 'payment' && input.debtRub > 0 ? debtRub / input.debtRub : 1;
    const paymentRub = debtRub > 0 ? input.monthlyPaymentRub * paymentScale : 0;
    const annualIncomeRub = input.monthlySalaryRub * MONTHS_PER_YEAR + input.otherAnnualIncomeRub;
    let shortfallRub = 0;
    let bankIncomeRub = 0;
    let marketIncomeRub = 0;
    let yearTaxRub = 0;

    const snapshot = (month: number, costs: ScenarioCosts): Month => {
      const assetsRub = accounts.reduce((total, account) => total + account.balanceRub, -shortfallRub);
      return { month, assetsRub, debtRub, netRub: assetsRub - debtRub, ...costs };
    };
    const rows = [snapshot(0, { mortgagePaymentRub: 0, interestRub: 0, investmentTaxRub: 0, benefitTaxRub: 0 })];

    for (let month = 1; month <= horizonMonths; month += 1) {
      if ((month - 1) % MONTHS_PER_YEAR === 0) {
        bankIncomeRub = 0;
        marketIncomeRub = 0;
        yearTaxRub = 0;
      }
      for (const account of accounts) {
        const yieldRub = account.balanceRub * account.annualRatePercent / 100 / MONTHS_PER_YEAR;
        account.balanceRub += yieldRub;
        if (account.bankDeposit) bankIncomeRub += yieldRub;
        else marketIncomeRub += yieldRub;
      }

      const accruedTaxRub = investmentTax(input, annualIncomeRub, bankIncomeRub, marketIncomeRub);
      const investmentTaxRub = accruedTaxRub - yearTaxRub;
      yearTaxRub = accruedTaxRub;
      const interestRub = debtRub * input.mortgageRatePercent / 100 / MONTHS_PER_YEAR;
      const benefitTaxRub = debtRub * benefitPercent / 100 / MONTHS_PER_YEAR;
      const paidRub = Math.min(paymentRub, debtRub + interestRub);
      debtRub = Math.max(0, debtRub + interestRub - paidRub);

      const cashRub = input.monthlySavingsRub + input.monthlyPaymentRub - paidRub - benefitTaxRub - investmentTaxRub;
      if (cashRub < 0) {
        shortfallRub += withdrawLowestYield(accounts, -cashRub);
      } else {
        const recoveredRub = Math.min(cashRub, shortfallRub);
        shortfallRub -= recoveredRub;
        contributionAccount.balanceRub += cashRub - recoveredRub;
      }
      rows.push(snapshot(month, { mortgagePaymentRub: paidRub, interestRub, investmentTaxRub, benefitTaxRub }));
    }

    const closingMonth = rows.find(row => row.netRub >= input.reserveRub)?.month ?? null;
    return { rows, paymentRub, closingMonth };
  }
}
