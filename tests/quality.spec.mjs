import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

async function setup(page, mode, narrow = false) {
  if (narrow) await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  if (mode === 'before') await page.getByRole('button', { name: 'До исправлений' }).click();
  await expect(page.locator('#bench')).toHaveAttribute('data-mode', mode);
}

async function evidence(page, info, label, fullPage = false) {
  const name = label + '.png';
  const file = info.outputPath(name);
  if (!fullPage) await page.locator('#bench').screenshot({ path: file, animations: 'disabled', caret: 'hide' });
  else await page.screenshot({ path: file, animations: 'disabled', caret: 'hide' });
  await info.attach(label, { path: file, contentType: 'image/png' });
}

const widthOverflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

for (const mode of ['before', 'after']) {
  test('QC-01 ' + mode + ' · ошибка пустой формы', async ({ page }, info) => {
    await setup(page, mode);
    await page.getByRole('button', { name: 'Забронировать комплект' }).click();
    const slot = page.getByLabel('День выдачи');
    const email = page.getByLabel('Тестовая почта');
    if (mode === 'before') {
      await expect(page.locator('#reservation-status')).toHaveText('Заявка не создана.');
      await expect(page.locator('#slot-error')).toBeHidden();
      await expect(page.locator('#email-error')).toBeHidden();
    } else {
      await expect(slot).toBeFocused();
      await expect(slot).toHaveAttribute('aria-invalid', 'true');
      await expect(email).toHaveAttribute('aria-invalid', 'true');
      await expect(page.locator('#slot-error')).toBeVisible();
      await expect(page.locator('#email-error')).toBeVisible();
    }
    await evidence(page, info, 'QC-01-' + mode);
  });

  test('QC-02 ' + mode + ' · ссылка на памятку и HTTP', async ({ page }, info) => {
    await setup(page, mode);
    const file = mode === 'before' ? '/missing-rehearsal-guide.html' : '/guide.html';
    const http = mode === 'before' ? 404 : 200;
    const [response] = await Promise.all([
      page.waitForResponse(r => r.url().endsWith(file) && r.request().method() === 'HEAD'),
      page.getByRole('button', { name: 'Проверить ссылку' }).click(),
    ]);
    expect(response.status()).toBe(http);
    await expect(page.locator('#guide-status')).toContainText('HTTP ' + http);
    const href = await page.getByRole('link', { name: 'Открыть памятку' }).getAttribute('href');
    expect('/' + href).toBe(file);
    if (mode === 'after') {
      const [popup] = await Promise.all([
        page.waitForEvent('popup'),
        page.getByRole('link', { name: 'Открыть памятку' }).click(),
      ]);
      await expect(popup).toHaveURL(new RegExp(file + '$'));
      await expect(popup.getByRole('heading', { name: 'Памятка по выдаче' })).toBeVisible();
      await popup.close();
    }
    await evidence(page, info, 'QC-02-' + mode);
  });

  test('QC-03 ' + mode + ' · ошибка JavaScript при расчёте', async ({ page }, info) => {
    const errors = [];
    page.on('pageerror', (error) => errors.push({ name: error.name, text: error.message }));
    await setup(page, mode);
    const quote = page.getByRole('button', { name: 'Посчитать на 2 дня' });
    if (mode === 'before') {
      const [error] = await Promise.all([page.waitForEvent('pageerror'), quote.click()]);
      expect(error.name).toBe('TypeError');
      await expect(page.locator('#quote-value')).toHaveText('1 день · 1 800 ₽');
      await info.attach('exception', { body: JSON.stringify(errors, null, 2), contentType: 'application/json' });
    } else {
      await quote.click();
      await expect(page.locator('#quote-value')).toHaveText('2 дня · 3 600 ₽');
      expect(errors).toEqual([]);
    }
    await evidence(page, info, 'QC-03-' + mode);
  });

  test('QC-04 ' + mode + ' · имя кнопки и клавиатура', async ({ page }, info) => {
    await setup(page, mode);
    const icon = page.locator('#help-toggle');
    if (mode === 'before') {
      await expect(icon).toHaveAccessibleName('');
      await expect(page.getByRole('button', { name: 'Показать подсказку' })).toHaveCount(0);
    } else {
      await expect(icon).toHaveAccessibleName('Показать подсказку');
      await icon.focus();
      await page.keyboard.press('Enter');
      await expect(icon).toHaveAttribute('aria-expanded', 'true');
      await expect(icon).toHaveAccessibleName('Скрыть подсказку');
      await expect(page.locator('#help-details')).toBeVisible();
      await page.keyboard.press('Space');
      await expect(page.locator('#help-details')).toBeHidden();
    }
    await icon.focus();
    await evidence(page, info, 'QC-04-' + mode);
  });

  test('QC-05 ' + mode + ' · ширина 390 px', async ({ page }, info) => {
    await setup(page, mode, true);
    const overflow = await widthOverflow(page);
    if (mode === 'before') expect(overflow).toBeGreaterThan(30);
    else expect(overflow).toBe(0);
    if (mode === "after") {
      await page.setViewportSize({ width: 320, height: 844 });
      expect(await widthOverflow(page)).toBe(0);
      await page.setViewportSize({ width: 390, height: 844 });
    }
    await info.attach('layout', { body: JSON.stringify({ widthPx: 390, overflowPx: overflow }), contentType: 'application/json' });
    await evidence(page, info, 'QC-05-' + mode, true);
  });

  test('QC-06 ' + mode + ' · состояние демовхода при навигации', async ({ page }, info) => {
    await setup(page, mode);
    const account = page.getByRole('button', { name: 'Кабинет', exact: true });
    const catalog = page.getByRole('button', { name: 'Прокат', exact: true });
    await account.click();
    await page.getByLabel('Код доступа к стенду').fill('DEMO');
    await page.getByRole('button', { name: 'Войти в кабинет' }).click();
    await expect(page.getByText('Демо-арендатор', { exact: true })).toBeVisible();
    await catalog.click();
    await account.click();
    if (mode === 'before') {
      await expect(page.getByLabel('Код доступа к стенду')).toBeVisible();
      await expect(page.locator('#account-status')).toContainText('Состояние входа потеряно');
    } else {
      await expect(page.getByText('Демо-арендатор', { exact: true })).toBeVisible();
      await evidence(page, info, 'QC-06-' + mode);
      await page.getByRole('button', { name: 'Выйти' }).click();
      await expect(page.getByLabel('Код доступа к стенду')).toBeFocused();
      await expect(page.getByText('Демо-арендатор', { exact: true })).toBeHidden();
      return;
    }
    await evidence(page, info, 'QC-06-' + mode);
  });
}

test('FLOW-01 after · весь путь бронирования и сброс', async ({ page, browser }, info) => {
  await setup(page, 'after');
  await info.attach('engine', { body: JSON.stringify({ version: browser.version(), node: process.version }), contentType: 'application/json' });
  const external = [];
  const pageErrors = [];
  const failedHttp = [];
  const requests = [];
  page.on('request', (request) => {
    requests.push(request);
    if (new URL(request.url()).origin !== 'http://127.0.0.1:4314') external.push(request.url());
  });
  page.on('pageerror', e => pageErrors.push(e));
  page.on('response', r => { if (r.status() >= 400) failedHttp.push(r.status()); });
  await page.getByLabel('День выдачи').selectOption('sat');
  await page.getByLabel('Тестовая почта').fill('user@invalid.test');
  await page.getByRole('button', { name: 'Забронировать комплект' }).click();
  await expect(page.getByLabel('Тестовая почта')).toBeFocused();
  await expect(page.locator('#email-error')).toBeVisible();
  await page.getByRole('button', { name: 'Вставить тестовый адрес' }).click();
  await page.getByRole('button', { name: 'Забронировать комплект' }).click();
  await expect(page.locator('#reservation-status')).toHaveText('Демо-бронь создана: Суббота, 12:00.');
  await evidence(page, info, 'desktop-fixed', true);
  expect(requests).toEqual([]);
  expect(external).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(failedHttp).toEqual([]);
  await page.getByRole('button', { name: 'Сбросить состояние' }).click();
  await expect(page.getByLabel('День выдачи')).toHaveValue('');
  await expect(page.getByLabel('Тестовая почта')).toHaveValue('');
  await expect(page.locator('#reservation-status')).toBeEmpty();
});

test('FLOW-02 after · неправильный код, смена версии и перезагрузка', async ({ page }, info) => {
  await setup(page, 'after');
  const account = page.getByRole('button', { name: 'Кабинет', exact: true });
  const signIn = page.getByRole('button', { name: 'Войти в кабинет' });
  await account.click();
  const code = page.getByLabel('Код доступа к стенду');
  await code.fill('WRONG');
  await signIn.click();
  await expect(page.locator('#account-status')).toHaveText('Код не подошёл. Для стенда используйте DEMO.');
  await expect(code).toBeFocused();
  await code.fill('DEMO');
  await signIn.click();
  await expect(page.getByText('Демо-арендатор', { exact: true })).toBeVisible();
  await page.reload();
  await account.click();
  await expect(code).toBeVisible();
  await code.fill('DEMO');
  await signIn.click();
  await page.getByRole('button', { name: 'До исправлений' }).click();
  await account.click();
  await expect(code).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'После исправлений' }).click();
  await evidence(page, info, 'mobile-fixed', true);
});

test('A11Y after · axe WCAG 2.2 A/AA и клавиатурный переход', async ({ page }, info) => {
  await setup(page, 'after');
  const scan = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'])
    .analyze();
  await info.attach('axe-summary', {
    body: JSON.stringify({ passes: scan.passes.length, violations: scan.violations.map(({ id, nodes }) => ({ id, targets: nodes.map(n => n.target) })), incomplete: scan.incomplete.map(({ id }) => id) }, null, 2),
    contentType: 'application/json',
  });
  expect(scan.violations.map(v => v.id)).toEqual([]);
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'К основному содержимому' });
  await expect(skip).toBeFocused();
});
