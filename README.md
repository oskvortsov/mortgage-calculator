# Баланс — ипотека и накопления

React, TypeScript и Vite. Mantine оформляет форму и таблицу, Recharts строит графики, Papa Parse формирует CSV. Пример в интерфейсе использует вымышленные суммы. Расчёты выполняются в браузере.

```sh
npm ci
npm run dev
npm run build
```

`src/mortgage/MortgageCalculator.ts` принимает параметры обоих сценариев через `MortgageCalculator.calculate` и возвращает помесячный прогноз, итоги по налогам и процентам, а также доступную дату погашения. Форма, графики и выгрузка используют этот результат. Правила НДФЛ и материальной выгоды находятся в `src/mortgage/taxes.ts`.

Для Vercel укажите корень этого проекта. Команда сборки и каталог `dist` заданы в `vercel.json`. Для ручного деплоя из корня запустите `npx vercel` или `npx vercel --prod`.

## Юнит-тесты расчёта

Запустите `npm run test:unit` в Node.js 22.18+ или 24. Браузер и дополнительные зависимости для этих тестов не нужны.

## Проверка графиков

```sh
npx playwright install chromium
npm test
```

Если уже установлен Google Chrome, можно запустить `PLAYWRIGHT_CHROME_CHANNEL=chrome npm test`.
Тесты используют контрольные значения и сверяют подсказки графиков с карточками и таблицами.
# mortgage-calculator
# mortgage-calculator
