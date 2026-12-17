import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { githubProvenance, renderReport } from './render-evidence.mjs';

const base = new URL('../', import.meta.url);
const resultFile = process.argv[2] ? pathToFileURL(resolve(process.argv[2])) : new URL('test-results/results.json', base);
const raw = JSON.parse(await readFile(resultFile, 'utf8'));
const dest = new URL('docs/evidence/', base);
const media = new URL('docs/artifacts/', base);
await mkdir(dest, { recursive: true });
await mkdir(media, { recursive: true });

const defects = [
  { id: 'QC-01', rank: 'P1', title: 'Нет объяснений под полями', action: 'В «Прокате» нажать «Забронировать комплект», оставив поля пустыми.', before: 'Видно «Заявка не создана», но причины не показаны.', after: 'Сообщения под обоими полями; фокус на выборе дня.' },
  { id: 'QC-02', rank: 'P2', title: 'Памятка недоступна', action: 'В блоке «Справка по выдаче» нажать «Проверить ссылку». После правки открыть саму памятку.', before: 'HEAD к локальной странице ответил 404.', after: 'HEAD ответил 200, ссылка открыла страницу «Памятка по выдаче».' },
  { id: 'QC-03', rank: 'P1', title: 'Не рассчитывается цена за два дня', action: 'В блоке стоимости нажать «Посчитать на 2 дня».', before: 'Playwright зафиксировал TypeError; интерфейс оставил прежнюю цену.', after: 'Показано «2 дня · 3 600 ₽»; новых исключений нет.' },
  { id: 'QC-04', rank: 'P2', title: 'У кнопки помощи нет доступного имени', action: 'Найти кнопку со знаком вопроса в «Нужна помощь?». Проверить семантику и нажать Enter/Пробел после исправления.', before: 'Кнопка видна, но её доступное имя пустое.', after: 'Имя соответствует действию, Enter раскрывает, Пробел закрывает.' },
  { id: 'QC-05', rank: 'P1', title: 'Форма шире мобильного экрана', action: 'Выставить ширину 390 px и открыть «Прокат».', before: 'Правая часть стенда выходит за экран.', after: 'При ширине 390 и 320 px горизонтального переполнения нет.' },
  { id: 'QC-06', rank: 'P2', title: 'Вход пропадает после навигации', action: 'В «Кабинете» ввести DEMO и нажать «Войти в кабинет». Перейти в «Прокат», вернуться в «Кабинет».', before: 'Стенд потерял состояние входа.', after: 'Демо-вход сохранён. Кнопка «Выйти» возвращает форму.' },
];
const specs = [];
function visit(suite) {
  specs.push(...(suite.specs ?? []));
  (suite.suites ?? []).forEach(visit);
}
raw.suites.forEach(visit);
const browsers = new Map();
for (const spec of specs) {
  for (const test of spec.tests) {
    const result = test.results.at(-1);
    const list = browsers.get(test.projectName) ?? [];
    list.push({ name: spec.title, status: result?.status ?? 'not-run', durationMs: result?.duration ?? 0, attachments: result?.attachments ?? [] });
    browsers.set(test.projectName, list);
  }
}
if (!browsers.size) throw new Error('No observed browser tests');
const expected = new Set([
  ...defects.flatMap(d => [d.id + ' before', d.id + ' after']), 'FLOW-01 after', 'FLOW-02 after', 'A11Y after',
]);
for (const [browser, rows] of browsers) {
  const keys = new Set(rows.filter(r => r.status === 'passed').map(r => r.name.split(' · ')[0]));
  if (rows.length !== expected.size || keys.size !== expected.size || [...expected].some(key => !keys.has(key))) {
    throw new Error('The evidence input did not pass the full matrix in ' + browser);
  }
}

const primary = [...browsers.keys()].find(n => n.startsWith('Chromium')) ?? [...browsers.keys()][0];
const screens = {};
const summaries = {};
async function attachmentValue(row, name) {
  const found = row.attachments.find(a => a.name === name);
  if (!found) throw new Error('Missing ' + name + ' on ' + row.name);
  return JSON.parse(found.body ? Buffer.from(found.body, 'base64').toString() : await readFile(found.path, 'utf8'));
}
for (const [browser, rows] of browsers) {
  async function get(prefix, name) { return attachmentValue(rows.find(r => r.name.startsWith(prefix)), name); }
  summaries[browser] = {
    engine: await get('FLOW-01 after', 'engine'),
    checks: rows.map(({ name, status, durationMs }) => ({ name, status, durationMs })),
    consoleErrorBefore: await get('QC-03 before', 'exception'),
    mobileBefore: await get('QC-05 before', 'layout'),
    mobileAfter: await get('QC-05 after', 'layout'),
    accessibility: await get('A11Y after', 'axe-summary'),
  };
  if (browser !== primary) continue;
  for (const row of rows) {
    for (const attachment of row.attachments) {
      if (attachment.contentType !== 'image/png' || !attachment.path || !/^(?:QC-0[1-6]-(?:before|after)|desktop-fixed|mobile-fixed)$/.test(attachment.name)) continue;
      const filename = attachment.name + '.png';
      await copyFile(attachment.path, new URL(filename, media));
      screens[attachment.name] = '../artifacts/' + filename;
    }
  }
}

if (Object.keys(screens).length !== 14) throw new Error('Missing comparison screenshots');
const provenance = process.env.GITHUB_ACTIONS === 'true' ? githubProvenance({
  repository: process.env.GITHUB_REPOSITORY,
  runId: process.env.GITHUB_RUN_ID,
  headSha: process.env.GITHUB_SHA,
  runAttempt: process.env.GITHUB_RUN_ATTEMPT,
}) : null;
const snapshot = {
  source: provenance ? 'GitHub Actions Playwright test results; fixture only' : 'Local Playwright test results; fixture only',
  ...(provenance ? { provenance } : {}),
  executedAt: raw.stats.startTime,
  elapsedMs: raw.stats.duration,
  primaryBrowser: primary,
  browsers: summaries,
  screenshots: screens,
  defects,
};
await writeFile(new URL('results.json', dest), JSON.stringify(snapshot, null, 2) + '\n');
await writeFile(new URL('index.html', dest), renderReport(snapshot));
console.log('Generated ' + fileURLToPath(new URL('index.html', dest)) + ' using ' + [...browsers.values()].reduce((sum, rows) => sum + rows.length, 0) + ' passing browser checks.');
