import type { FormValues } from './AssumptionsPanel';

const storageKey = 'mortgage-calculator.form.v1';

export type Strategy = 'scheduled' | 'prepaid';

export type SavedForm = {
  readonly values: FormValues;
  readonly showExample: boolean;
  readonly strategy?: Strategy;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonNegativeAmount(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function isAccount(value: unknown): value is FormValues['accounts'][number] {
  if (!isRecord(value)) return false;
  const { id, name, balanceRub, annualRatePercent, bankDeposit } = value;
  const validRate = typeof annualRatePercent === 'number' && Number.isFinite(annualRatePercent) && annualRatePercent >= -100;
  return isNonNegativeAmount(id) && typeof name === 'string' &&
    isNonNegativeAmount(balanceRub) && validRate && typeof bankDeposit === 'boolean';
}

export function isSavedForm(value: unknown): value is SavedForm {
  if (!isRecord(value) || typeof value.showExample !== 'boolean' || !isRecord(value.values)) return false;
  const { strategy } = value;
  if (strategy !== undefined && strategy !== 'scheduled' && strategy !== 'prepaid') return false;
  const form = value.values;
  const fields = [
    form.debtRub, form.mortgageRatePercent, form.monthlyPaymentRub, form.monthlySavingsRub,
    form.reserveRub, form.horizonMonths, form.monthlySalaryRub, form.otherAnnualIncomeRub,
    form.fixedTaxPercent, form.depositAllowanceRub,
  ];
  const benefit = form.benefit;
  if (!isRecord(benefit)) return false;
  const benefitRates = [benefit.contractKeyRatePercent, benefit.projectedKeyRatePercent, benefit.taxRatePercent];
  const validModes = (form.prepaymentMode === 'payment' || form.prepaymentMode === 'term') &&
    (form.taxMode === 'joint' || form.taxMode === 'separate' || form.taxMode === 'fixed');
  const validAmounts = fields.every(isNonNegativeAmount) && benefitRates.every(isNonNegativeAmount) &&
    (form.prepaymentRub === null || isNonNegativeAmount(form.prepaymentRub)) &&
    (benefit.monthlyOverrideRub === null || isNonNegativeAmount(benefit.monthlyOverrideRub));

  const validDestination = form.contributionAccountId === undefined || isNonNegativeAmount(form.contributionAccountId);
  return validModes && validAmounts && validDestination && typeof benefit.enabled === 'boolean' &&
    Array.isArray(form.accounts) && form.accounts.every(isAccount);
}

export function readSavedForm(getStorage: () => Storage): SavedForm | null {
  try {
    const raw = getStorage().getItem(storageKey);
    if (raw === null) return null;
    const saved: unknown = JSON.parse(raw);
    return isSavedForm(saved) ? saved : null;
  } catch {
    return null;
  }
}

export function writeSavedForm(getStorage: () => Storage, form: SavedForm): boolean {
  try {
    getStorage().setItem(storageKey, JSON.stringify(form));
    return true;
  } catch {
    return false;
  }
}
