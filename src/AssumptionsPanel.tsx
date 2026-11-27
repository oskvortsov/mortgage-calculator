import { useId, useState } from 'react';
import { Accordion, ActionIcon, Button, Checkbox, Group, NumberInput, Select, SimpleGrid, Stack, Switch, TextInput, Tooltip } from '@mantine/core';
import { Banknote, Building2, CircleHelp, Plus, SlidersHorizontal, Trash2, Wallet } from 'lucide-react';
import { percentage, rubles } from './format';
import { incomeTaxBands } from './mortgage/taxes';
import type { Account, Assumptions } from './mortgage/types';

type AccountEntry = Account & { readonly id: number };
export type FormValues = Omit<Assumptions, 'accounts' | 'contributionAccountIndex'> & {
  readonly accounts: readonly AccountEntry[];
  readonly contributionAccountId?: number;
};

type Props = {
  values: FormValues;
  onChange: (values: FormValues) => void;
};

type AmountProps = {
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
  placeholder?: string;
  description?: string;
  suffix?: string;
  max?: number;
  min?: number;
};

function FieldHelp({ label, text }: { label: string; text: string }) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [pinned, setPinned] = useState(false);
  return <Tooltip label={text} opened={hovered || focused || pinned}
    multiline w="min(280px, calc(100vw - 32px))" position="top" withArrow withinPortal>
    <ActionIcon type="button" variant="subtle" color="pine" size={24}
      aria-label={'Подсказка: ' + label} aria-expanded={hovered || focused || pinned}
      onPointerEnter={event => { if (event.pointerType === 'mouse') setHovered(true); }}
      onPointerLeave={() => setHovered(false)}
      onFocus={event => setFocused(event.currentTarget.matches(':focus-visible'))}
      onBlur={() => { setFocused(false); setPinned(false); }}
      onClick={() => setPinned(previous => !previous)}
      onKeyDown={event => {
        if (event.key === 'Escape') {
          setHovered(false);
          setFocused(false);
          setPinned(false);
        }
      }}><CircleHelp size={15} /></ActionIcon>
  </Tooltip>;
}

function FieldCaption({ id, label, help }: { id: string; label: string; help: string }) {
  return <Group gap={4} wrap="nowrap" align="center">
    <label htmlFor={id} className="mantine-InputWrapper-label">{label}</label>
    <FieldHelp label={label} text={help} />
  </Group>;
}

function Amount({ label, value, onChange, placeholder, description, suffix = ' ₽', max, min = 0 }: AmountProps) {
  const id = useId();
  return <div>
    {description && <FieldCaption id={id} label={label} help={description} />}
    <NumberInput
    id={id} label={description ? undefined : label} value={value ?? ''} placeholder={placeholder ?? '0'} suffix={suffix}
    min={min} max={max} decimalScale={2} decimalSeparator="," thousandSeparator=" "
    hideControls clampBehavior="strict"
    onChange={next => onChange(next === '' ? null : Number(next))}
    />
  </div>;
}

type NumericField = {
  [Key in keyof FormValues]-?: FormValues[Key] extends number | null ? Key : never
}[keyof FormValues];

export function AssumptionsPanel({ values, onChange }: Props) {
  const update = <Key extends keyof FormValues>(key: Key, value: FormValues[Key]) =>
    onChange({ ...values, [key]: value });
  const amount = (key: NumericField, label: string, options: Partial<Pick<AmountProps, 'suffix' | 'max' | 'min' | 'placeholder' | 'description'>> = {}) =>
    <Amount label={label} value={values[key]} onChange={value => update(key, value ?? 0)} {...options} />;
  const changeAccount = (id: number, patch: Partial<Account>) =>
    update('accounts', values.accounts.map(account => account.id === id ? { ...account, ...patch } : account));
  const changeBenefit = (patch: Partial<FormValues['benefit']>) =>
    update('benefit', { ...values.benefit, ...patch });
  const addAccount = () => {
    const id = Math.max(0, ...values.accounts.map(account => account.id)) + 1;
    update('accounts', [...values.accounts, { id, name: '', balanceRub: 0, annualRatePercent: 0, bankDeposit: false }]);
  };

  const contributionAccount = values.accounts.find(account => account.id === values.contributionAccountId);
  const contributionOptions = [
    { value: 'highest', label: 'Автоматически · самый доходный' },
    ...values.accounts.map((account, index) => ({
      value: String(account.id),
      label: account.name.trim() || `Счёт ${index + 1}`,
    })),
  ];
  const removeAccount = (id: number) => onChange({
    ...values,
    accounts: values.accounts.filter(account => account.id !== id),
    contributionAccountId: id === values.contributionAccountId ? undefined : values.contributionAccountId,
  });

  return <aside className="panel assumptions" aria-labelledby="assumptions-title">
    <Group gap={9} className="panel-heading"><SlidersHorizontal size={17} /><h2 id="assumptions-title">Параметры</h2></Group>
    <Accordion multiple defaultValue={['portfolio', 'mortgage', 'taxes']} classNames={{ control: 'accordion-control', content: 'accordion-content' }}>
      <Accordion.Item value="portfolio">
        <Accordion.Control icon={<Wallet size={17} />}>Счета и вклады</Accordion.Control>
        <Accordion.Panel>
          <Stack gap="sm">
            {values.accounts.map(account => <div className="account-box" key={account.id}>
              <FieldCaption id={`account-name-${account.id}`} label="Название счёта"
                help="Любое удобное название, например Денежный рынок или Вклад." />
              <Group className="account-name-row" gap={6} wrap="nowrap" mb={8}>
                <TextInput id={`account-name-${account.id}`} placeholder="Название счёта" value={account.name}
                  onChange={event => changeAccount(account.id, { name: event.currentTarget.value })} />
                <ActionIcon variant="subtle" color="gray" size="lg" aria-label={`Удалить счёт ${account.name}`}
                  onClick={() => removeAccount(account.id)}><Trash2 size={16} /></ActionIcon>
              </Group>
              <SimpleGrid className="account-amounts" cols={2} spacing={8}>
                <Amount label="Сумма" description="Деньги на этом счёте, которые можно использовать для досрочного погашения." value={account.balanceRub} onChange={balanceRub => changeAccount(account.id, { balanceRub: balanceRub ?? 0 })} />
                <Amount label="Доходность" description="Ожидаемая годовая доходность счёта до НДФЛ. Для денежного рынка используйте прогнозную ставку." suffix=" %" min={-100} max={1000} value={account.annualRatePercent}
                  onChange={annualRatePercent => changeAccount(account.id, { annualRatePercent: annualRatePercent ?? 0 })} />
              </SimpleGrid>
              <Group mt={8} gap={4} wrap="nowrap"><Checkbox size="xs" label="Банковский вклад или счёт" checked={account.bankDeposit}
                onChange={event => changeAccount(account.id, { bankDeposit: event.currentTarget.checked })} /><FieldHelp label="Банковский вклад или счёт" text="Отметьте банковский вклад или накопительный счёт. Для фонда денежного рынка оставьте выключенным." /></Group>
            </div>)}
            <Button variant="light" leftSection={<Plus size={16} />} onClick={addAccount}>Добавить счёт</Button>
          </Stack>
        </Accordion.Panel>
      </Accordion.Item>

      <Accordion.Item value="mortgage">
        <Accordion.Control icon={<Building2 size={17} />}>Ипотека</Accordion.Control>
        <Accordion.Panel>
          <Stack gap="sm">
            <SimpleGrid cols={2} spacing={8}>
              {amount('debtRub', 'Остаток долга', { description: 'Сколько вы должны банку сейчас. Посмотрите остаток основного долга в приложении банка.' })}
              {amount('mortgageRatePercent', 'Ставка в год', { suffix: ' %', max: 100, description: 'Процентная ставка по договору ипотеки. Налог на матвыгоду учитывается отдельно.' })}
              {amount('monthlyPaymentRub', 'Платёж в месяц', { description: 'Обязательный платёж по графику банка, включая проценты и погашение долга.' })}
              <Amount label="Досрочка сейчас" description="Сумма разового взноса сейчас. 0 ₽ означает отсутствие досрочки. Оставьте поле пустым, чтобы сравнить с максимальным взносом за вычетом резерва." placeholder="Максимум" value={values.prepaymentRub} onChange={value => update('prepaymentRub', value)} />
            </SimpleGrid>
            <div><FieldCaption id="prepayment-mode" label="После досрочки" help="Выберите, что пересчитать после взноса: снизить платёж при прежнем сроке или сохранить платёж и закончить раньше." /><Select id="prepayment-mode" allowDeselect={false} value={values.prepaymentMode}
              data={[{ value: 'payment', label: 'Уменьшить платёж' }, { value: 'term', label: 'Сократить срок' }]}
              onChange={value => update('prepaymentMode', value === 'term' ? 'term' : 'payment')} /></div>
            <Group gap={4} wrap="nowrap"><Switch label="Налог на материальную выгоду" checked={values.benefit.enabled}
              onChange={event => changeBenefit({ enabled: event.currentTarget.checked })} /><FieldHelp label="Налог на материальную выгоду" text="Включите, если с экономии на процентах по вашей ипотеке начисляется НДФЛ." /></Group>
            {values.benefit.enabled && <SimpleGrid cols={2} spacing={8}>
              <Amount label="Ключевая при договоре" description="Ключевая ставка ЦБ на дату заключения договора или последнего изменения ипотечной ставки." suffix=" %" max={100} value={values.benefit.contractKeyRatePercent}
                onChange={value => changeBenefit({ contractKeyRatePercent: value ?? 0 })} />
              <Amount label="Ключевая в прогнозе" description="Ключевая ставка ЦБ, которую вы ожидаете на период расчёта. Модель берёт меньшую из двух ключевых ставок." suffix=" %" max={100} value={values.benefit.projectedKeyRatePercent}
                onChange={value => changeBenefit({ projectedKeyRatePercent: value ?? 0 })} />
              <Amount label="НДФЛ на матвыгоду" description="Ставка налога на экономию на процентах по ипотеке, если она облагается. В модели по умолчанию 35%." suffix=" %" max={100} value={values.benefit.taxRatePercent}
                onChange={value => changeBenefit({ taxRatePercent: value ?? 0 })} />
              <Amount label="Факт. налог в месяц" description="Если знаете начисленный налог на материальную выгоду за месяц, введите эту сумму вместо расчёта по формуле." placeholder="По формуле" value={values.benefit.monthlyOverrideRub}
                onChange={value => changeBenefit({ monthlyOverrideRub: value })} />
            </SimpleGrid>}
          </Stack>
        </Accordion.Panel>
      </Accordion.Item>

      <Accordion.Item value="taxes">
        <Accordion.Control icon={<Banknote size={17} />}>Доход и НДФЛ</Accordion.Control>
        <Accordion.Panel>
          <Stack gap="sm">
            {amount('monthlySalaryRub', 'Зарплата до налога за месяц', {
              description: 'Сумма до удержания НДФЛ, как в расчётном листке. Определяет ступень налога.',
            })}
            {amount('monthlySavingsRub', 'Сколько откладываете каждый месяц', {
              description: 'Сумма после расходов и платежа по ипотеке, до налога на матвыгоду. Введите 0, если пока ничего не откладываете.',
            })}
            <div>
              <FieldCaption id="contribution-account" label="Куда пополнять каждый месяц"
                help="Выберите счёт для ежемесячных накоплений и денег, высвободившихся после досрочки. Доход каждого счёта остаётся на нём и начисляется на увеличенный остаток." />
              <Select id="contribution-account" allowDeselect={false}
                value={contributionAccount ? String(contributionAccount.id) : 'highest'}
                data={contributionOptions}
                onChange={value => update('contributionAccountId', value && value !== 'highest' ? Number(value) : undefined)} />
            </div>
            {amount('otherAnnualIncomeRub', 'Другие облагаемые доходы за год', {
              description: 'Например, годовые премии сверх указанной зарплаты. Доход по счетам калькулятор уже учитывает.',
            })}
            {amount('reserveRub', 'Сколько денег оставить на счетах', {
              description: 'Запас, который должен остаться после взноса. Например, при 1 млн ₽ на счетах и резерве 300 000 ₽ на досрочку доступно до 700 000 ₽. Если запас не нужен, укажите 0.',
            })}
            {amount('horizonMonths', 'Через сколько месяцев сравнить стратегии', {
              suffix: ' мес.', min: 1, max: 360,
              description: 'Например, через 12 месяцев. Срок до полного погашения рассчитывается отдельно.',
            })}
            <div><FieldCaption id="investment-tax-mode" label="Налог на доход по счетам" help="Выберите, как считать НДФЛ с процентов и дохода по счетам: вместе с зарплатой, по отдельной шкале или по заданной ставке." /><Select id="investment-tax-mode" allowDeselect={false} value={values.taxMode}
              data={[
                { value: 'joint', label: 'Вместе с зарплатой · сценарий 2027' },
                { value: 'separate', label: 'Отдельная шкала 13–15% · 2026' },
                { value: 'fixed', label: 'Фиксированная ставка' },
              ]} onChange={value => update('taxMode', value === 'separate' || value === 'fixed' ? value : 'joint')} /></div>
            {values.taxMode === 'fixed' && amount('fixedTaxPercent', 'Ставка НДФЛ', { suffix: ' %', max: 100, description: 'Одна ставка для облагаемого дохода по счетам в этом сценарии.' })}
            {amount('depositAllowanceRub', 'Необлагаемые проценты по вкладам / год', { description: 'Годовой лимит процентов, освобождённых от НДФЛ. Применяется только к счетам, отмеченным как банковские.' })}
            <details className="tax-details"><summary>Прогрессивная шкала НДФЛ</summary>
              {incomeTaxBands.map(({ upperRub, ratePercent }, index) => <div className="tax-band" key={ratePercent}>
                <span>{index === 0 ? `До ${rubles(upperRub)}` : Number.isFinite(upperRub)
                  ? `${rubles(incomeTaxBands[index - 1].upperRub)} – ${rubles(upperRub)}`
                  : `Свыше ${rubles(incomeTaxBands[index - 1].upperRub)}`}</span><strong>{percentage(ratePercent)}</strong>
              </div>)}
            </details>
          </Stack>
        </Accordion.Panel>
      </Accordion.Item>
    </Accordion>
  </aside>;
}
