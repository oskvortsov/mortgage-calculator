import type { Assumptions } from './types.ts';

const MONTHS_PER_YEAR = 12;

export const incomeTaxBands = [
  { upperRub: 2_400_000, ratePercent: 13 },
  { upperRub: 5_000_000, ratePercent: 15 },
  { upperRub: 20_000_000, ratePercent: 18 },
  { upperRub: 50_000_000, ratePercent: 20 },
  { upperRub: Infinity, ratePercent: 22 },
] as const;

const separateTaxBands = [
  incomeTaxBands[0],
  { upperRub: Infinity, ratePercent: 15 },
];

export function progressiveTax(incomeRub: number, bands: readonly (typeof separateTaxBands)[number][] = incomeTaxBands) {
  let lowerRub = 0;
  let taxRub = 0;
  for (const { upperRub, ratePercent } of bands) {
    taxRub += Math.max(0, Math.min(incomeRub, upperRub) - lowerRub) * ratePercent / 100;
    lowerRub = upperRub;
  }
  return taxRub;
}

export function investmentTax(input: Assumptions, salaryBaseRub: number, bankRub: number, marketRub: number) {
  const taxableRub = Math.max(0, bankRub - input.depositAllowanceRub) + Math.max(0, marketRub);
  switch (input.taxMode) {
    case 'fixed': return taxableRub * input.fixedTaxPercent / 100;
    case 'separate': return progressiveTax(taxableRub, separateTaxBands);
    case 'joint': return progressiveTax(salaryBaseRub + taxableRub) - progressiveTax(salaryBaseRub);
  }
}

export function benefitRatePercent(input: Assumptions) {
  const { benefit, debtRub, mortgageRatePercent } = input;
  if (!benefit.enabled || debtRub === 0) return 0;
  if (benefit.monthlyOverrideRub !== null) {
    return benefit.monthlyOverrideRub * MONTHS_PER_YEAR * 100 / debtRub;
  }

  const benchmarkPercent = Math.min(benefit.contractKeyRatePercent, benefit.projectedKeyRatePercent) * 2 / 3;
  return Math.max(0, benchmarkPercent - mortgageRatePercent) * benefit.taxRatePercent / 100;
}
