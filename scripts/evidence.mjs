import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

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
const snapshot = {
  source: 'Local Playwright test results; fixture only',
  executedAt: raw.stats.startTime,
  elapsedMs: raw.stats.duration,
  primaryBrowser: primary,
  browsers: summaries,
  screenshots: screens,
  defects,
};
await writeFile(new URL('results.json', dest), JSON.stringify(snapshot, null, 2) + '\n');

const esc = (x) => String(x).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const palette = (tag) => tag === 'before' ? 'До' : 'После';
const score = Object.values(summaries).reduce((sum, b) => sum + b.checks.length, 0);
const missing = ['Chromium', 'Firefox', 'WebKit'].filter(n => n === 'Chromium' ? !Object.keys(summaries).some(b => b.startsWith(n)) : !summaries[n]);
const platformNotes = missing.length ? 'Не запускались в этом срезе: ' + missing.join(', ') + '. Готовая конфигурация CI запускает их отдельно от локального Chromium.' : 'В этом срезе проверены три браузерных движка.';
const report = `<!doctype html><html lang="ru"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; connect-src 'none'; form-action 'none'; base-uri 'none'">
<title>Отчёт QualityCheck — Причал</title><link rel="icon" href="../icon.svg" type="image/svg+xml"><link rel="stylesheet" href="../style.css">
</head><body class="report"><header class="masthead"><div class="wrap mastline"><a class="brand" href="../">QualityCheck</a><nav aria-label="Разделы отчёта"><a href="../">Интерактивный стенд</a><a href="#defects">Дефекты</a></nav></div></header>
<main class="wrap"><div class="introduction"><div><p class="eyebrow">QC / пример клиентского отчёта</p><h1>Проверка релиза<br>«Причал»</h1><p class="intro-text">Сравнение двух версий собственного учебного стенда аренды техники.</p></div><aside class="run-note" aria-label="Сводка"><p class="eyebrow">Run / UTC</p><p><strong>Матрица</strong> ${score}/${score}</p><p><strong>Дефекты</strong> ${defects.length}</p><p><strong>Движки</strong> ${browsers.size}</p></aside></div>
<section aria-labelledby="outcome"><h2 id="outcome">Результат</h2><p class="report-status">В этой тестовой среде воспроизведено 6 из 6 заданных дефектов. Те же проверки на исправленной версии подтвердили исправления; дополнительные сценарии также прошли.</p>
<p class="report-copy">Дата запуска: <time datetime="${esc(raw.stats.startTime)}">${esc(raw.stats.startTime)}</time>. <a href="results.json">Машиночитаемые результаты JSON</a>. Прошедший baseline-тест подтверждает наличие дефекта, а не исправность исходной версии.</p>
<div class="table-wrap"><table><caption class="sr-only">Проверенные браузеры</caption><thead><tr><th scope="col">Браузер</th><th scope="col">Версия</th><th scope="col">Проверки</th><th scope="col">Переполнение, 390 px</th></tr></thead><tbody>${Object.entries(summaries).map(([name,s]) => '<tr><th scope="row">' + esc(name) + '</th><td>' + esc(s.engine.version) + '</td><td>' + s.checks.length + '/' + s.checks.length + '</td><td>' + s.mobileBefore.overflowPx + ' → ' + s.mobileAfter.overflowPx + ' px</td></tr>').join('')}</tbody></table></div>
<p class="report-copy report-note">${esc(platformNotes)} Мобильность проверена эмуляцией ширины, не на физическом телефоне. Автоматический axe не сертифицирует полное соответствие WCAG. Аутентификация тестовая, без сервера и персональных данных.</p>
</section>
<section class="findings" id="defects" aria-labelledby="issue-title"><div class="findings-head"><div><p class="eyebrow">Журнал / Приоритеты</p><h2 id="issue-title">Воспроизведение и перепроверка</h2></div></div>
<p class="report-note">P1 — мешает завершению ключевого сценария; P2 — отдельный видимый сбой без блокировки всей воронки. Ниже скриншоты из ${esc(primary)}.</p>
${defects.map(d => `<details id="${d.id}"><summary>${d.id} · ${d.rank} · ${esc(d.title)}</summary><ol><li>Открыть <a href="../#demo">стенд</a>, выбрать «До исправлений».</li><li>${esc(d.action)}</li><li>Выбрать «После исправлений» и повторить сценарий.</li></ol><p><strong>До:</strong> ${esc(d.before)}</p><p><strong>После:</strong> ${esc(d.after)}</p><div class="report-artifacts">${['before','after'].map(state => `<figure><a href="${screens[d.id + '-' + state]}"><img loading="lazy" src="${screens[d.id + '-' + state]}" alt="${d.id} — ${palette(state)} исправлений"></a><figcaption>${palette(state)} · открыть в полном размере</figcaption></figure>`).join('')}</div></details>`).join('')}
<h3>Дополнительная регрессия</h3><ul><li>Бронь с неверным адресом, затем рабочий сценарий с тестовой почтой и сброс.</li><li>Неверный код, выход, повторный вход, сброс при смене версии и перезагрузке.</li><li>Автоматический аудит axe (WCAG A/AA rule set) и клавиатурный переход.</li></ul>
<div class="report-artifacts"><figure><a href="${screens['desktop-fixed']}"><img loading="lazy" src="${screens['desktop-fixed']}" alt="Исправленный стенд на десктопе"></a><figcaption>Десктоп · оформленная демобронь</figcaption></figure><figure><a href="${screens['mobile-fixed']}"><img loading="lazy" src="${screens['mobile-fixed']}" alt="Исправленный стенд на 390 пикселях"></a><figcaption>Мобильный экран · 390 px</figcaption></figure></div></section>
</main><footer class="wrap footer"><a href="../">Вернуться на стенд</a><span>Портфолио · вымышленная компания</span></footer></body></html>\n`;
await writeFile(new URL('index.html', dest), report);
console.log('Generated ' + fileURLToPath(new URL('index.html', dest)) + ' using ' + score + ' passing browser checks.');
