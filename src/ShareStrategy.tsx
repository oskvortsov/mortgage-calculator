import { Button, Group, Modal, Stack, Text, TextInput } from '@mantine/core';
import { useState } from 'react';
import type { FormValues } from './AssumptionsPanel';
import type { Strategy } from './formStorage';
import { createStrategyLink } from './strategyLink';

export function ShareStrategy({ values, strategy }: { values: FormValues; strategy: Strategy }) {
  const [link, setLink] = useState('');
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
  }

  return <>
    <Button variant="default" size="compact-sm" onClick={() => {
      setCopyState('idle');
      setLink(createStrategyLink(window.location.href, values, strategy));
    }}>Поделиться</Button>
    <Modal opened={Boolean(link)} onClose={() => setLink('')} title="Поделиться стратегией">
      <Stack gap="sm">
        <Text size="sm">В ссылке будут все введённые суммы, включая зарплату и остатки по счетам. Эти данные увидит любой, кому вы отправите ссылку.</Text>
        <TextInput label="Ссылка на стратегию" value={link} readOnly
          onFocus={event => event.currentTarget.select()} />
        <Group>
          <Button onClick={() => void copyLink()}>Скопировать ссылку</Button>
          {copyState === 'copied' && <Text size="sm" role="status">Ссылка скопирована.</Text>}
          {copyState === 'failed' && <Text size="sm" role="status">Выделите поле ссылки и скопируйте её вручную.</Text>}
        </Group>
      </Stack>
    </Modal>
  </>;
}
