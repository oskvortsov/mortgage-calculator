import { unparse } from 'papaparse';
import { reportBalance, roundRubles } from './format';
import type { Projection } from './mortgage/types';

export function downloadProjection(projection: Projection) {
  const fields = [
    'Месяц', 'По графику · счета, ₽', 'По графику · долг, ₽', 'По графику · капитал, ₽',
    'Досрочка · счета, ₽', 'Досрочка · долг, ₽', 'Досрочка · капитал, ₽',
    'По графику · проценты, ₽', 'Досрочка · проценты, ₽',
    'По графику · НДФЛ по счетам, ₽', 'Досрочка · НДФЛ по счетам, ₽',
    'По графику · НДФЛ на матвыгоду, ₽', 'Досрочка · НДФЛ на матвыгоду, ₽',
  ];
  const data = projection.rows.map(({ month, scheduled, prepaid }) => {
    const scheduledBalance = reportBalance(scheduled);
    const prepaidBalance = reportBalance(prepaid);
    return [
    month, scheduledBalance.assetsRub, scheduledBalance.debtRub, scheduledBalance.netRub,
    prepaidBalance.assetsRub, prepaidBalance.debtRub, prepaidBalance.netRub,
    scheduled.interestRub, prepaid.interestRub, scheduled.investmentTaxRub, prepaid.investmentTaxRub,
    scheduled.benefitTaxRub, prepaid.benefitTaxRub,
    ].map(roundRubles);
  });
  const contents = unparse({ fields, data }, { delimiter: ';' });
  const url = URL.createObjectURL(new Blob(['\uFEFF', contents], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'mortgage-projection.csv';
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
