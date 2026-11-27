import { Table, Text } from '@mantine/core';
import { roundRubles, rubles } from './format';
import type { Projection } from './mortgage/types';

export function PaymentSummary({ projection }: { projection: Projection }) {
  const { scheduled, prepaid } = projection.costs;
  const salaryTax = roundRubles(projection.periodIncomeTaxes.salaryTaxRub);
  const otherIncomeTax = roundRubles(projection.periodIncomeTaxes.otherIncomeTaxRub);
  const scheduledTax = salaryTax + otherIncomeTax + roundRubles(scheduled.investmentTaxRub) + roundRubles(scheduled.benefitTaxRub);
  const prepaidTax = salaryTax + otherIncomeTax + roundRubles(prepaid.investmentTaxRub) + roundRubles(prepaid.benefitTaxRub);
  const scheduledPayments = roundRubles(scheduled.mortgagePaymentRub);
  const prepaidPayments = roundRubles(prepaid.mortgagePaymentRub);
  const initialPrepayment = roundRubles(projection.prepaymentRub);

  const items = [
    { label: 'НДФЛ с зарплаты', scheduled: salaryTax, prepaid: salaryTax },
    { label: 'НДФЛ с других доходов', scheduled: otherIncomeTax, prepaid: otherIncomeTax },
    { label: 'НДФЛ с дохода по счетам и вкладам', scheduled: scheduled.investmentTaxRub, prepaid: prepaid.investmentTaxRub },
    { label: 'НДФЛ на материальную выгоду', scheduled: scheduled.benefitTaxRub, prepaid: prepaid.benefitTaxRub },
    { label: 'Всего налогов', scheduled: scheduledTax, prepaid: prepaidTax, total: true },
    { label: 'Ежемесячные платежи по ипотеке', scheduled: scheduledPayments, prepaid: prepaidPayments },
    { label: 'Досрочный взнос', scheduled: 0, prepaid: initialPrepayment },
  ];

  return <section className="panel report" aria-labelledby="payments-title">
    <div className="report-heading">
      <h2 id="payments-title">Налоги и выплаты</h2>
      <Text size="sm" c="dimmed">За {projection.horizonMonths} мес.</Text>
    </div>
    <Table.ScrollContainer minWidth={460}>
      <Table horizontalSpacing="md" verticalSpacing="xs" aria-labelledby="payments-title">
        <Table.Thead><Table.Tr>
          <Table.Th scope="col">Вид выплаты</Table.Th>
          <Table.Th scope="col" ta="right">По графику</Table.Th>
          <Table.Th scope="col" ta="right">Досрочно</Table.Th>
        </Table.Tr></Table.Thead>
        <Table.Tbody>{items.map(item => <Table.Tr key={item.label} fw={item.total ? 700 : undefined}>
          <Table.Th scope="row" fw={item.total ? 700 : 400}>{item.label}</Table.Th>
          <Table.Td ta="right">{rubles(item.scheduled)}</Table.Td>
          <Table.Td ta="right">{rubles(item.prepaid)}</Table.Td>
        </Table.Tr>)}</Table.Tbody>
        <Table.Tfoot><Table.Tr>
          <Table.Th scope="row">Всего выплат</Table.Th>
          <Table.Td ta="right" fw={700}>{rubles(scheduledTax + scheduledPayments)}</Table.Td>
          <Table.Td ta="right" fw={700}>{rubles(prepaidTax + prepaidPayments + initialPrepayment)}</Table.Td>
        </Table.Tr></Table.Tfoot>
      </Table>
    </Table.ScrollContainer>
    <div className="report-heading">
      <Text size="sm" c="dimmed">НДФЛ с зарплаты и других доходов распределён равномерно по месяцам. Ипотечные платежи включают проценты и погашение долга.</Text>
    </div>
  </section>;
}
