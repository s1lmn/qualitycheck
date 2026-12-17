const el = (id) => document.getElementById(id);
const demoAddress = 'renter@example.test';
const links = Object.freeze({ before: 'missing-rehearsal-guide.html', after: 'guide.html' });
let mode = 'after';
let lastView = 'catalog';
let signedIn = false;
let guideRequest = 0;

function showHelp(isOpen) {
  el('help-toggle').setAttribute('aria-expanded', String(isOpen));
  if (mode === 'after') el('help-toggle').setAttribute('aria-label', isOpen ? 'Скрыть подсказку' : 'Показать подсказку');
  else el('help-toggle').removeAttribute('aria-label');
  el('help-details').hidden = !isOpen;
}

function updateAccount() {
  el('account-info').hidden = !signedIn;
  el('account-form').hidden = signedIn;
}

function setView(view) {
  if (mode === 'before' && lastView === 'account' && view === 'catalog' && signedIn) {
    signedIn = false;
    el('account-status').textContent = 'Состояние входа потеряно при переходе в каталог.';
    updateAccount();
  }
  for (const name of ['account', 'catalog']) {
    el(name + '-panel').hidden = (name !== view);
    el(name + '-tab').setAttribute('aria-pressed', String(name === view));
  }
  lastView = view;
}

function showError(name, invalid) {
  el(name + '-error').hidden = !invalid;
  if (invalid) el(name).setAttribute('aria-invalid', 'true');
  else el(name).removeAttribute('aria-invalid');
}

function reset() {
  guideRequest++;
  el('reservation').reset();
  el('account-form').reset();
  signedIn = false;
  updateAccount();
  setView('catalog');
  showError('slot', false);
  showError('email', false);
  showHelp(false);
  el('quote-value').textContent = '1 день · 1 800 ₽';
  for (const id of ['account-status', 'reservation-status', 'guide-status']) el(id).textContent = '';
}

function setMode(next) {
  mode = next;
  el('bench').dataset.mode = mode;
  el('use-before').setAttribute('aria-pressed', String(mode === 'before'));
  el('use-after').setAttribute('aria-pressed', String(mode === 'after'));
  el('version-text').textContent = mode === 'after' ? 'Версия после правок' : 'Версия с дефектами';
  el('guide-link').href = links[mode];
  reset();
}

el('use-before').addEventListener('click', () => setMode('before'));
el('use-after').addEventListener('click', () => setMode('after'));
el('reset').addEventListener('click', reset);
el('catalog-tab').addEventListener('click', () => setView('catalog'));
el('account-tab').addEventListener('click', () => setView('account'));
el('fill-email').addEventListener('click', () => {
  el('email').value = demoAddress;
  showError('email', false);
  el('email').focus();
});
el('slot').addEventListener('change', () => showError('slot', false));
el('email').addEventListener('input', () => showError('email', false));
el('help-toggle').addEventListener('click', () => showHelp(el('help-toggle').getAttribute('aria-expanded') !== 'true'));

el('reservation').addEventListener('submit', (event) => {
  event.preventDefault();
  const slot = el('slot');
  const noSlot = !slot.value;
  const noEmail = el('email').value.trim().toLowerCase() !== demoAddress;
  const status = el('reservation-status');
  status.textContent = '';
  if (noSlot || noEmail) {
    if (mode === 'before') {
      status.textContent = 'Заявка не создана.';
      return;
    }
    showError('slot', noSlot);
    showError('email', noEmail);
    (noSlot ? slot : el('email')).focus();
    status.textContent = 'Исправьте отмеченные поля.';
    return;
  }
  showError('slot', false);
  showError('email', false);
  status.textContent = 'Демо-бронь создана: ' + slot.selectedOptions[0].textContent + '.';
});

el('quote-two').addEventListener('click', () => {
  // Seeded *functional* fixture regression: a missing number on the old tariff table.
  const table = mode === 'after' ? { 1: 1800, 2: 3600 } : { 1: 1800 };
  const formatted = table[2].toLocaleString('ru-RU');
  el('quote-value').textContent = '2 дня · ' + formatted.replace(/\s/gu, ' ') + ' ₽';
});

el('check-guide').addEventListener('click', async () => {
  const request = ++guideRequest;
  el('guide-status').textContent = 'Проверяем…';
  try {
    const response = await fetch(links[mode], { method: 'HEAD', credentials: 'omit', redirect: 'error' });
    if (request === guideRequest) el('guide-status').textContent = response.ok
      ? 'HTTP ' + response.status + ': памятка доступна.'
      : 'HTTP ' + response.status + ': памятка недоступна.';
  } catch {
    if (request === guideRequest) el('guide-status').textContent = 'Не удалось получить ответ от стенда.';
  }
});

el('account-form').addEventListener('submit', (event) => {
  event.preventDefault();
  if (el('code').value.trim() !== 'DEMO') {
    el('account-status').textContent = 'Код не подошёл. Для стенда используйте DEMO.';
    el('code').focus();
    return;
  }
  el('account-form').reset();
  signedIn = true;
  el('account-status').textContent = 'Демо-вход выполнен.';
  updateAccount();
  el('logout').focus();
});

el('logout').addEventListener('click', () => {
  signedIn = false;
  updateAccount();
  el('account-status').textContent = 'Вы вышли из демо-кабинета.';
  el('code').focus();
});

setMode('after');
