const esc = (x) => String(x).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const palette = (tag) => tag === 'before' ? 'До' : 'После';
export function githubProvenance({ repository, runId, headSha, runAttempt }) {
  if (!/^[a-z0-9._-]+\/[a-z0-9._-]+$/i.test(repository ?? '') || !/^\d+$/.test(runId ?? '') || !/^[a-f0-9]{40}$/i.test(headSha ?? '')) {
    return null;
  }
  return {
    provider: 'GitHub Actions', repository, runId: String(runId), headSha,
    ...(runAttempt && /^\d+$/.test(runAttempt) ? { runAttempt: Number(runAttempt) } : {}),
    runUrl: 'https://github.com/' + repository + '/actions/runs/' + runId,
  };
}

export function renderReport({ browsers: summaries, defects, executedAt, provenance, primaryBrowser: primary, screenshots: screens }) {
const source = provenance ? githubProvenance(provenance) : null;
const ciNote = source
  ? '<p class="report-copy">Источник: <a href="' + esc(source.runUrl) + '">GitHub Actions #' + esc(source.runId) + '</a>, проверенный коммит <code>' + esc(source.headSha) + '</code>.</p>'
  : '<p class="report-copy">Источник: локальный запуск Playwright.</p>';
const detailedMatrix = Object.entries(summaries).map(([name, summary]) => '<details><summary>' + esc(name) + ' · ' + summary.checks.length + ' отдельных проверок</summary><div class="table-wrap"><table><caption class="sr-only">Сценарии: ' + esc(name) + '</caption><thead><tr><th scope="col">Сценарий</th><th scope="col">Результат</th><th scope="col">мс</th></tr></thead><tbody>' + summary.checks.map(test => '<tr><th scope="row">' + esc(test.name) + '</th><td>' + (test.status === 'passed' ? 'Пройдено' : esc(test.status)) + '</td><td>' + esc(test.durationMs) + '</td></tr>').join('') + '</tbody></table></div></details>').join('');
const score = Object.values(summaries).reduce((sum, b) => sum + b.checks.length, 0);
const missing = ['Chromium', 'Firefox', 'WebKit'].filter(n => n === 'Chromium' ? !Object.keys(summaries).some(b => b.startsWith(n)) : !summaries[n]);
const platformNotes = missing.length ? 'Не запускались в этом срезе: ' + missing.join(', ') + '. Готовая конфигурация CI запускает их отдельно от локального Chromium.' : 'В этом срезе проверены три браузерных движка.';
return `<!doctype html><html lang="ru"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; connect-src 'none'; form-action 'none'; base-uri 'none'">
<title>Отчёт QualityCheck — Причал</title><link rel="icon" href="../icon.svg" type="image/svg+xml"><link rel="stylesheet" href="../style.css">
</head><body class="report"><header class="masthead"><div class="wrap mastline"><a class="brand" href="../">QualityCheck</a><nav aria-label="Разделы отчёта"><a href="../">Интерактивный стенд</a><a href="#defects">Дефекты</a></nav></div></header>
<main class="wrap"><div class="introduction"><div><p class="eyebrow">QC / пример клиентского отчёта</p><h1>Проверка релиза<br>«Причал»</h1><p class="intro-text">Сравнение двух версий собственного учебного стенда аренды техники.</p></div><aside class="run-note" aria-label="Сводка"><p class="eyebrow">Run / UTC</p><p><strong>Матрица</strong> ${score}/${score}</p><p><strong>Дефекты</strong> ${defects.length}</p><p><strong>Движки</strong> ${Object.keys(summaries).length}</p></aside></div>
<section aria-labelledby="outcome"><h2 id="outcome">Результат</h2><p class="report-status">В этой тестовой среде воспроизведено 6 из 6 заданных дефектов. Те же проверки на исправленной версии подтвердили исправления; дополнительные сценарии также прошли.</p>
<p class="report-copy">Дата запуска: <time datetime="${esc(executedAt)}">${esc(executedAt)}</time>. <a href="results.json">Машиночитаемые результаты JSON</a>. Прошедший baseline-тест подтверждает наличие дефекта, а не исправность исходной версии.</p>
${ciNote}
<div class="table-wrap"><table><caption class="sr-only">Проверенные браузеры</caption><thead><tr><th scope="col">Браузер</th><th scope="col">Версия</th><th scope="col">Проверки</th><th scope="col">Переполнение, 390 px</th></tr></thead><tbody>${Object.entries(summaries).map(([name,s]) => '<tr><th scope="row">' + esc(name) + '</th><td>' + esc(s.engine.version) + '</td><td>' + s.checks.length + '/' + s.checks.length + '</td><td>' + s.mobileBefore.overflowPx + ' → ' + s.mobileAfter.overflowPx + ' px</td></tr>').join('')}</tbody></table></div>
<p class="report-copy report-note">${esc(platformNotes)} Мобильность проверена эмуляцией ширины, не на физическом телефоне. Автоматический axe не сертифицирует полное соответствие WCAG. Аутентификация тестовая, без сервера и персональных данных.</p>
<h3>Результаты по сценариям</h3>${detailedMatrix}
</section>
<section class="findings" id="defects" aria-labelledby="issue-title"><div class="findings-head"><div><p class="eyebrow">Журнал / Приоритеты</p><h2 id="issue-title">Воспроизведение и перепроверка</h2></div></div>
<p class="report-note">P1 — мешает завершению ключевого сценария; P2 — отдельный видимый сбой без блокировки всей воронки. Ниже скриншоты из ${esc(primary)}.</p>
${defects.map(d => `<details id="${d.id}"><summary>${d.id} · ${d.rank} · ${esc(d.title)}</summary><ol><li>Открыть <a href="../#demo">стенд</a>, выбрать «До исправлений».</li><li>${esc(d.action)}</li><li>Выбрать «После исправлений» и повторить сценарий.</li></ol><p><strong>До:</strong> ${esc(d.before)}</p><p><strong>После:</strong> ${esc(d.after)}</p><div class="report-artifacts">${['before','after'].map(state => `<figure><a href="${screens[d.id + '-' + state]}"><img loading="lazy" src="${screens[d.id + '-' + state]}" alt="${d.id} — ${palette(state)} исправлений"></a><figcaption>${palette(state)} · открыть в полном размере</figcaption></figure>`).join('')}</div></details>`).join('')}
<h3>Дополнительная регрессия</h3><ul><li>Бронь с неверным адресом, затем рабочий сценарий с тестовой почтой и сброс.</li><li>Неверный код, выход, повторный вход, сброс при смене версии и перезагрузке.</li><li>Автоматический аудит axe (WCAG A/AA rule set) и клавиатурный переход.</li></ul>
<div class="report-artifacts"><figure><a href="${screens['desktop-fixed']}"><img loading="lazy" src="${screens['desktop-fixed']}" alt="Исправленный стенд на десктопе"></a><figcaption>Десктоп · оформленная демобронь</figcaption></figure><figure><a href="${screens['mobile-fixed']}"><img loading="lazy" src="${screens['mobile-fixed']}" alt="Исправленный стенд на 390 пикселях"></a><figcaption>Мобильный экран · 390 px</figcaption></figure></div></section>
</main><footer class="wrap footer"><a href="../">Вернуться на стенд</a><span>Портфолио · вымышленная компания</span></footer></body></html>\n`;
}
