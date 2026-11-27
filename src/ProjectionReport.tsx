import { Button, Group, ScrollArea, Select, Table, Tabs, Text } from '@mantine/core';
import { ChartNoAxesCombined, Download, List, ReceiptText } from 'lucide-react';
import { Area, Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useState } from 'react';
import { compactRubles, reportBalance, roundRubles, rubles } from './format';
import type { Projection } from './mortgage/types';
import { downloadProjection } from './report';

const scheduledColor = '#305e59';
const prepaidColor = '#a97324';

export default function ProjectionReport({ projection }: { projection: Projection }) {
  const [chartType, setChartType] = useState('area');
  const [balanceStrategy, setBalanceStrategy] = useState<'scheduled' | 'prepaid'>('scheduled');
  const capital = projection.rows.map(({ month, scheduled, prepaid }) => ({
    month, scheduled: reportBalance(scheduled).netRub, prepaid: reportBalance(prepaid).netRub,
  }));
  const balances = projection.rows.map(row => {
    return { month: row.month, ...reportBalance(row[balanceStrategy]) };
  });
  const selectedBalance = balances[balances.length - 1];
  const { scheduled, prepaid } = projection.costs;
  const costs = [
    { name: 'Проценты по ипотеке', scheduled: roundRubles(scheduled.interestRub), prepaid: roundRubles(prepaid.interestRub) },
    { name: 'Налог по счетам', scheduled: roundRubles(scheduled.investmentTaxRub), prepaid: roundRubles(prepaid.investmentTaxRub) },
    { name: 'Налог на матвыгоду', scheduled: roundRubles(scheduled.benefitTaxRub), prepaid: roundRubles(prepaid.benefitTaxRub) },
  ];
  const labels = { scheduled: 'По графику', prepaid: 'Досрочно' };
  const tooltip = (value: unknown) => typeof value === 'number' ? rubles(value) : '';
  return <section className="panel report" aria-labelledby="report-title">
    <Group justify="space-between" gap="sm" align="flex-start" className="report-heading">
      <div><h2 id="report-title">Отчёт по сценариям</h2><Text size="sm" c="dimmed">Горизонт {projection.horizonMonths} мес.</Text></div>
      <Button variant="default" size="compact-sm" leftSection={<Download size={15} />}
        onClick={() => downloadProjection(projection)}>CSV</Button>
    </Group>
    <Tabs defaultValue="capital" keepMounted={false}>
      <Tabs.List>
        <Tabs.Tab value="capital" leftSection={<ChartNoAxesCombined size={15} />}>Капитал</Tabs.Tab>
        <Tabs.Tab value="costs" leftSection={<ReceiptText size={15} />}>Расходы</Tabs.Tab>
        <Tabs.Tab value="table" leftSection={<List size={15} />}>По месяцам</Tabs.Tab>
      </Tabs.List>
      <Tabs.Panel value="capital">
        <div className="chart-wrap">
          <Group align="flex-end" gap="sm" mb="xs">
            <Select label="Вид графика" size="xs" allowDeselect={false} value={chartType}
              data={[
                { value: 'area', label: 'С областями' },
                { value: 'line', label: 'Линии' },
                { value: 'bar', label: 'Столбцы капитала' },
                { value: 'balance', label: 'Накопления и долг' },
              ]} onChange={value => setChartType(value ?? 'area')} />
            {chartType === 'balance' && <Select label="Сценарий для графика" size="xs" allowDeselect={false} value={balanceStrategy}
              data={[{ value: 'scheduled', label: 'По графику' }, { value: 'prepaid', label: 'Досрочно' }]}
              onChange={value => setBalanceStrategy(value === 'prepaid' ? 'prepaid' : 'scheduled')} />}
          </Group>
          {chartType === 'balance' ? <>
            <Text size="sm" c="dimmed">Капитал = деньги на счетах − остаток долга</Text>
            <ResponsiveContainer width="100%" height={260} minWidth={0}>
              <ComposedChart data={balances} margin={{ top: 14, right: 10, left: 0, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="#e5e9e3" />
                <XAxis dataKey="month" tickFormatter={month => `${month} мес.`} tickLine={false} axisLine={false} minTickGap={16} />
                <YAxis tickFormatter={compactRubles} tickLine={false} axisLine={false} width={82} />
                <Tooltip formatter={tooltip} labelFormatter={month => `Месяц ${month}`} />
                <Bar dataKey="assetsRub" name="На счетах" fill={scheduledColor} maxBarSize={28} isAnimationActive={false} />
                <Bar dataKey="debtRub" name="Остаток долга" fill={prepaidColor} maxBarSize={28} isAnimationActive={false} />
                <Bar dataKey="netRub" name="Разница · капитал" fill="#657487" maxBarSize={28} isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
            <Group gap="lg" className="legend" justify="center">
              <span><i style={{ background: scheduledColor }} />На счетах</span>
              <span><i style={{ background: prepaidColor }} />Остаток долга</span>
              <span><i style={{ background: '#657487' }} />Разница · капитал</span>
            </Group>
            <Text size="sm" mt="xs" ta="center">Капитал через {projection.horizonMonths} мес. — <strong>{rubles(selectedBalance.netRub)}</strong></Text>
          </> : <>
            <Text size="sm" c="dimmed">Деньги на счетах за вычетом остатка долга</Text>
            <ResponsiveContainer width="100%" height={260} minWidth={0}>
              <ComposedChart data={capital} baseValue={0} margin={{ top: 14, right: 10, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="scheduled-fill" x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stopColor={scheduledColor} stopOpacity={0.25} />
                    <stop offset="100%" stopColor={scheduledColor} stopOpacity={0.025} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="#e5e9e3" strokeDasharray="4 4" />
                <XAxis dataKey="month" tickFormatter={month => `${month} мес.`} tickLine={false} axisLine={false} minTickGap={16} />
                <YAxis domain={['auto', 'auto']} tickFormatter={compactRubles} tickLine={false} axisLine={false} width={82} />
                <Tooltip formatter={tooltip} labelFormatter={month => `Месяц ${month}`} />
                {([['scheduled', scheduledColor], ['prepaid', prepaidColor]] as const).map(([key, color]) => {
                  const series = { dataKey: key, name: labels[key], isAnimationActive: false };
                  const dash = key === 'prepaid' ? '5 4' : undefined;
                  if (chartType === 'bar') return <Bar key={key} {...series} fill={color} maxBarSize={28} />;
                  if (chartType === 'line') return <Line key={key} {...series} stroke={color} strokeWidth={2.5} strokeDasharray={dash} dot={false} />;
                  return <Area key={key} {...series} stroke={color} strokeWidth={2.5} strokeDasharray={dash}
                    fill={key === 'scheduled' ? 'url(#scheduled-fill)' : 'none'} />;
                })}
              </ComposedChart>
            </ResponsiveContainer>
            <ChartLegend />
          </>}
        </div>
      </Tabs.Panel>
      <Tabs.Panel value="costs">
        <div className="chart-wrap">
          <Text size="sm" c="dimmed">Проценты и налоги за весь горизонт</Text>
          <ResponsiveContainer width="100%" height={260} minWidth={0}>
            <ComposedChart data={costs} margin={{ top: 14, right: 10, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="#e5e9e3" />
              <XAxis dataKey="name" tickLine={false} axisLine={false} tickFormatter={name => name.replace(' по ипотеке', '').replace('Налог на матвыгоду', 'Матвыгода')} />
              <YAxis tickFormatter={compactRubles} tickLine={false} axisLine={false} width={82} />
              <Tooltip formatter={tooltip} />
              <Bar dataKey="scheduled" name={labels.scheduled} fill={scheduledColor} radius={[5, 5, 0, 0]} maxBarSize={36} isAnimationActive={false} />
              <Bar dataKey="prepaid" name={labels.prepaid} fill={prepaidColor} radius={[5, 5, 0, 0]} maxBarSize={36} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
          <ChartLegend />
          <Table mt="md" aria-label="Точные суммы расходов" horizontalSpacing="xs" verticalSpacing="xs">
            <Table.Thead><Table.Tr><Table.Th>Расходы</Table.Th><Table.Th>По графику</Table.Th><Table.Th>Досрочно</Table.Th></Table.Tr></Table.Thead>
            <Table.Tbody>{costs.map(cost => <Table.Tr key={cost.name}>
              <Table.Th scope="row">{cost.name}</Table.Th><Table.Td>{rubles(cost.scheduled)}</Table.Td><Table.Td>{rubles(cost.prepaid)}</Table.Td>
            </Table.Tr>)}</Table.Tbody>
          </Table>
        </div>
      </Tabs.Panel>
      <Tabs.Panel value="table">
        <ScrollArea h={330} className="schedule-scroll">
          <Table striped highlightOnHover stickyHeader horizontalSpacing="sm" verticalSpacing="xs" miw={650}>
            <Table.Thead><Table.Tr>
              <Table.Th>Месяц</Table.Th><Table.Th>Счета по графику</Table.Th><Table.Th>Счета после досрочки</Table.Th><Table.Th>Долг по графику</Table.Th><Table.Th>Долг после досрочки</Table.Th>
              <Table.Th>Капитал по графику</Table.Th><Table.Th>Капитал после досрочки</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>{projection.rows.map(({ month, scheduled, prepaid }) => <Table.Tr key={month}>
              <Table.Td>{month}</Table.Td><Table.Td>{rubles(scheduled.assetsRub)}</Table.Td><Table.Td>{rubles(prepaid.assetsRub)}</Table.Td><Table.Td>{rubles(scheduled.debtRub)}</Table.Td><Table.Td>{rubles(prepaid.debtRub)}</Table.Td>
              <Table.Td>{rubles(reportBalance(scheduled).netRub)}</Table.Td><Table.Td>{rubles(reportBalance(prepaid).netRub)}</Table.Td>
            </Table.Tr>)}</Table.Tbody>
          </Table>
        </ScrollArea>
      </Tabs.Panel>
    </Tabs>
  </section>;
}

function ChartLegend() {
  return <Group gap="lg" className="legend" justify="center">
    <span><i style={{ background: scheduledColor }} />По графику</span>
    <span><i style={{ background: prepaidColor }} />Досрочно</span>
  </Group>;
}
