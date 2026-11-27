import '@mantine/core/styles.css';
import './styles.css';
import { Button, createTheme, Group, MantineProvider, SegmentedControl, Text } from '@mantine/core';
import { ArrowDownRight, Calculator, CircleHelp, Clock3, Percent, Wallet } from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { AssumptionsPanel } from './AssumptionsPanel';
import type { FormValues } from './AssumptionsPanel';
import { advantageRubles, percentage, reportBalance, roundRubles, rubles } from './format';
import { readSavedForm, writeSavedForm } from './formStorage';
import { ShareStrategy } from './ShareStrategy';
import { readStrategyLink } from './strategyLink';
import { PaymentSummary } from './PaymentSummary';
import { MortgageCalculator } from './mortgage/MortgageCalculator';

const ProjectionReport = lazy(() => import('./ProjectionReport'));

const emptyValues: FormValues = {
  accounts: [{ id: 1, name: 'Денежный рынок', balanceRub: 0, annualRatePercent: 0, bankDeposit: false }],
  debtRub: 0, mortgageRatePercent: 0, monthlyPaymentRub: 0, monthlySavingsRub: 0,
  reserveRub: 0, prepaymentRub: null, prepaymentMode: 'payment', horizonMonths: 12,
  monthlySalaryRub: 0, otherAnnualIncomeRub: 0, taxMode: 'joint', fixedTaxPercent: 13,
  depositAllowanceRub: 0,
  benefit: { enabled: true, contractKeyRatePercent: 14, projectedKeyRatePercent: 14, taxRatePercent: 35, monthlyOverrideRub: null },
};

const example: FormValues = {
  ...emptyValues,
  accounts: [
    { id: 1, name: 'Денежный рынок', balanceRub: 4_500_000, annualRatePercent: 10.5, bankDeposit: false },
    { id: 2, name: 'Накопительный счёт', balanceRub: 900_000, annualRatePercent: 7.5, bankDeposit: true },
  ],
  debtRub: 6_300_000, mortgageRatePercent: 4, monthlyPaymentRub: 67_000,
  monthlySavingsRub: 95_000, monthlySalaryRub: 275_000, reserveRub: 350_000,
  prepaymentRub: 2_000_000, depositAllowanceRub: 140_000,
};

const theme = createTheme({
  primaryColor: 'pine',
  defaultRadius: 'md',
  fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, system-ui, sans-serif',
  colors: {
    pine: ['#e9f3ee', '#d4e7dd', '#aed1bf', '#87b9a1', '#619e84', '#488871', '#347560', '#295e4f', '#224d42', '#173d35'],
  },
});

function App() {
  const [sharedForm] = useState(() => readStrategyLink(window.location.search));
  const [form, setForm] = useState(() => sharedForm ?? readSavedForm(() => window.localStorage) ?? {
    values: example,
    showExample: true,
  });
  const [storageAvailable, setStorageAvailable] = useState(true);
  const { values, showExample, strategy = 'scheduled' } = form;

  useEffect(() => {
    if (!sharedForm) setStorageAvailable(writeSavedForm(() => window.localStorage, form));
  }, [form, sharedForm]);
  const projection = useMemo(() => {
    const contributionAccountIndex = values.accounts.findIndex(account => account.id === values.contributionAccountId);
    return MortgageCalculator.calculate({
      ...values,
      contributionAccountIndex: contributionAccountIndex >= 0 ? contributionAccountIndex : undefined,
    });
  }, [values]);
  const { closingMonth, mortgageCostPercent, adjustedPaymentRub } = projection;
  const isReady = values.debtRub > 0 || projection.assetsRub > 0;
  const finalMonth = projection.rows[projection.horizonMonths];
  const scheduledBalance = reportBalance(finalMonth.scheduled);
  const prepaidBalance = reportBalance(finalMonth.prepaid);
  const visibleDeltaRub = scheduledBalance.netRub - prepaidBalance.netRub;
  // Ignore floating-point noise while preserving genuine gains below one ruble.
  const exactDeltaRub = Math.abs(projection.deltaRub) < 0.000001 ? 0 : projection.deltaRub;
  const isSubRubleDifference = exactDeltaRub !== 0 && Math.abs(exactDeltaRub) < 1;
  const deltaRub = isSubRubleDifference ? exactDeltaRub : visibleDeltaRub;
  const selectedMonth = strategy === 'scheduled' ? scheduledBalance : prepaidBalance;
  const selectedCosts = projection.costs[strategy];
  const isScheduled = strategy === 'scheduled';
  const selectedPaymentRub = isScheduled && values.debtRub > 0 ? values.monthlyPaymentRub : adjustedPaymentRub;
  const selectedAdvantageRub = isScheduled ? deltaRub : -deltaRub;
  const hasPrepayment = projection.prepaymentRub > 0;
  const isTie = deltaRub === 0;
  const updateAssumptions = (next: FormValues) => {
    setForm(previous => {
      const changedPrepayment = next.prepaymentRub !== previous.values.prepaymentRub;
      return {
        ...previous,
        values: next,
        showExample: false,
        strategy: changedPrepayment ? (next.prepaymentRub === 0 ? 'scheduled' : 'prepaid') : previous.strategy,
      };
    });
  };

  return <MantineProvider theme={theme}>
    <header className="topbar"><div className="topbar-inner">
      <div className="wordmark"><span><Calculator size={20} /></span>Баланс</div>
      <Group gap={8}>
        <ShareStrategy values={values} strategy={strategy} />
        {showExample
          ? <Button variant="default" size="compact-sm" onClick={() => setForm({ values: emptyValues, showExample: false })}>Ввести свои данные</Button>
          : <Button variant="default" size="compact-sm" onClick={() => setForm({ values: example, showExample: true })}>Загрузить пример</Button>}
      </Group>
    </div></header>
    <main className="page">
      <div className="page-title">
        <div><h1>Ипотека и накопления</h1><p>Сравните досрочное погашение с доходом по счетам после налогов.</p></div>
        {showExample && <span className="example-label">Пример расчёта</span>}
      </div>
      <Text size="xs" c="dimmed" mb="sm" role="status">{sharedForm ? 'Стратегия открыта по ссылке. Изменения действуют в этой вкладке.' : storageAvailable
        ? 'Параметры сохраняются в этом браузере.' : 'Хранилище браузера недоступно. Параметры могут потеряться после перезагрузки.'}</Text>
      <div className="layout">
        <AssumptionsPanel values={values} onChange={updateAssumptions} />
        <div className="dashboard">
          <section className="hero">
            <div className="hero-top">
              <span><Wallet size={16} /> Прогноз по выбранной стратегии</span>
              <SegmentedControl size="xs" aria-label="Горизонт сравнения"
                data={[{ value: '3', label: '3 мес.' }, { value: '12', label: '1 год' }, { value: '36', label: '3 года' }, { value: '60', label: '5 лет' }]}
                value={String(values.horizonMonths)}
                onChange={value => setForm(previous => ({ ...previous, values: { ...previous.values, horizonMonths: Number(value) } }))} />
            </div>
            <h2>Капитал {isScheduled ? 'без досрочного взноса' : 'после досрочного взноса'} через {projection.horizonMonths} мес.</h2>
            <strong>{isReady ? rubles(selectedMonth.netRub) : '—'}</strong>
            {isReady && <p>На счетах {rubles(selectedMonth.assetsRub)} − остаток долга {rubles(selectedMonth.debtRub)}</p>}
          </section>

          <section className="panel strategy-panel" aria-labelledby="strategy-title">
            <Group justify="space-between" gap="sm">
              <h2 id="strategy-title">Выберите стратегию</h2>
              <SegmentedControl size="sm" aria-label="Стратегия ипотеки" value={strategy}
                data={[{ value: 'scheduled', label: 'Платить по графику' }, { value: 'prepaid', label: 'Погасить досрочно' }]}
                onChange={value => setForm(previous => ({ ...previous, strategy: value === 'prepaid' ? 'prepaid' : 'scheduled' }))} />
            </Group>
            <p className="strategy-note">{isScheduled
              ? 'Взнос сейчас — 0 ₽. Деньги остаются на счетах и приносят доход.'
              : !hasPrepayment ? 'Взнос сейчас — 0 ₽. Платёж и срок остаются прежними.'
                : `Взнос сейчас — ${rubles(projection.prepaymentRub)}. ${values.prepaymentMode === 'payment' ? 'Уменьшается ежемесячный платёж.' : 'Сокращается срок кредита.'}`}</p>
            {isReady && !hasPrepayment && <Group gap="xs" mt="sm">
              <Text size="sm">{projection.maxPrepaymentRub > 0
                ? 'При нулевом взносе оба сценария идут по одному графику.'
                : 'Доступного взноса нет. Проверьте остаток долга, счета и резерв.'}</Text>
              {projection.maxPrepaymentRub > 0 && <Button size="compact-sm" variant="light"
                onClick={() => setForm(previous => ({
                  ...previous, showExample: false, strategy: 'prepaid', values: { ...previous.values, prepaymentRub: null },
                }))}>Сравнить со взносом {rubles(projection.maxPrepaymentRub)}</Button>}
            </Group>}
            <dl className="strategy-results">
              <div><dt>На счетах через {projection.horizonMonths} мес.</dt><dd>{rubles(selectedMonth.assetsRub)}</dd></div>
              <div><dt>Чистый капитал через {projection.horizonMonths} мес.</dt><dd>{rubles(selectedMonth.netRub)}</dd></div>
              <div><dt>Долг через {projection.horizonMonths} мес. без досрочки</dt><dd>{rubles(scheduledBalance.debtRub)}</dd></div>
              <div><dt>Долг через {projection.horizonMonths} мес. после досрочки</dt><dd>{rubles(prepaidBalance.debtRub)}</dd></div>
              <div><dt>Начальный платёж в месяц</dt><dd>{rubles(selectedPaymentRub)}</dd></div>
              <div><dt>Проценты и налог на матвыгоду за период</dt><dd>{rubles(roundRubles(selectedCosts.interestRub) + roundRubles(selectedCosts.benefitTaxRub))}</dd></div>
            </dl>
            {isReady && hasPrepayment && <>
              <p className="strategy-comparison" aria-live="polite">
                {isTie ? 'Оба варианта дают одинаковый капитал.'
                  : `У выбранного варианта капитал на ${advantageRubles(selectedAdvantageRub)} ${selectedAdvantageRub > 0 ? 'больше' : 'меньше'}.`}
              </p>
              <Text size="sm" c="dimmed">Сравнение со взносом {rubles(projection.prepaymentRub)}.</Text>
              {isSubRubleDifference && <Text size="sm" c="dimmed">Разница меньше рубля. Графики и таблица показывают суммы в целых рублях.</Text>}
            </>}
          </section>

          <div className="metrics">
            <Metric icon={<Clock3 size={17} />} title="Когда хватит на полное погашение"
              value={!values.debtRub ? '—' : closingMonth === null ? 'Более 30 лет' : closingMonth === 0 ? 'Уже можно' : `${closingMonth} мес.`}
              hint="Без досрочного взноса, с учётом резерва" />
            <Metric icon={<Percent size={17} />} title="Стоимость ипотеки"
              value={values.debtRub ? percentage(mortgageCostPercent) : '—'} hint={`Матвыгода за первый месяц: ${rubles(projection.rows[1].scheduled.benefitTaxRub)}`} />
            <Metric icon={<ArrowDownRight size={17} />} title="Налог на доход по счетам"
              value={rubles(selectedCosts.investmentTaxRub)} hint={`За ${projection.horizonMonths} мес. по выбранной стратегии`} />
          </div>

          <Suspense fallback={<section className="panel methodology">Загружаем отчёт…</section>}>
            <ProjectionReport projection={projection} />
          </Suspense>
          <details className="panel methodology">
            <summary><CircleHelp size={16} /> Как устроен расчёт</summary>
            <p>Модель начисляет доход ежемесячно и заранее резервирует НДФЛ. Лимиты обновляются каждые 12 месяцев прогноза. Для дохода от ценных бумаг дата фактической продажи может изменить налог.</p>
            <p>Досрочка списывается со счетов с меньшей ставкой. Пополнения и высвободившийся платёж идут на выбранный счёт, а в автоматическом режиме — на счёт с максимальной ставкой. Доход капитализируется на каждом счёте ежемесячно. Комиссии, страхование и точный банковский график в модель не входят.</p>
            <p><a href="https://www.nalog.gov.ru/rn77/news/activities_fts/16676971/">Шкала ФНС</a> · <a href="https://sozd.duma.gov.ru/bill/617-9">Сценарий налогообложения 2027</a></p>
          </details>
          <PaymentSummary projection={projection} />
        </div>
      </div>
    </main>
  </MantineProvider>;
}

function Metric({ icon, title, value, hint }: { icon: React.ReactNode; title: string; value: string; hint: string }) {
  return <section className="panel metric">
    <Group gap={7} wrap="nowrap" className="metric-title">{icon}<span>{title}</span></Group>
    <strong>{value}</strong><Text size="xs" c="dimmed">{hint}</Text>
  </section>;
}

const root = document.getElementById('root');
if (root) createRoot(root).render(<App />);
