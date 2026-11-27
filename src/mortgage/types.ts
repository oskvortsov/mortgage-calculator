export type Account = {
  readonly name: string;
  readonly balanceRub: number;
  readonly annualRatePercent: number;
  readonly bankDeposit: boolean;
};

export type TaxMode = 'joint' | 'separate' | 'fixed';

export type Assumptions = {
  readonly accounts: readonly Account[];
  readonly debtRub: number;
  readonly mortgageRatePercent: number;
  readonly monthlyPaymentRub: number;
  readonly monthlySavingsRub: number;
  readonly contributionAccountIndex?: number;
  readonly reserveRub: number;
  readonly prepaymentRub: number | null;
  readonly prepaymentMode: 'payment' | 'term';
  readonly horizonMonths: number;
  readonly monthlySalaryRub: number;
  readonly otherAnnualIncomeRub: number;
  readonly taxMode: TaxMode;
  readonly fixedTaxPercent: number;
  readonly depositAllowanceRub: number;
  readonly benefit: {
    readonly enabled: boolean;
    readonly contractKeyRatePercent: number;
    readonly projectedKeyRatePercent: number;
    readonly taxRatePercent: number;
    readonly monthlyOverrideRub: number | null;
  };
};

export type Month = {
  readonly month: number;
  readonly assetsRub: number;
  readonly debtRub: number;
  readonly netRub: number;
  readonly mortgagePaymentRub: number;
  readonly interestRub: number;
  readonly investmentTaxRub: number;
  readonly benefitTaxRub: number;
};

export type ScenarioCosts = Pick<Month, 'mortgagePaymentRub' | 'interestRub' | 'investmentTaxRub' | 'benefitTaxRub'>;

export type Projection = {
  readonly horizonMonths: number;
  readonly assetsRub: number;
  readonly prepaymentRub: number;
  readonly maxPrepaymentRub: number;
  readonly deltaRub: number;
  readonly closingMonth: number | null;
  readonly adjustedPaymentRub: number;
  readonly mortgageCostPercent: number;
  readonly salaryTaxRub: number;
  readonly periodIncomeTaxes: {
    readonly salaryTaxRub: number;
    readonly otherIncomeTaxRub: number;
  };
  readonly rows: readonly { readonly month: number; readonly scheduled: Month; readonly prepaid: Month }[];
  readonly costs: { readonly scheduled: ScenarioCosts; readonly prepaid: ScenarioCosts };
};
