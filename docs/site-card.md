# QualityCheck — карточка для eloshkarev.ru

**Заголовок:** QualityCheck — проверка релиза сайта

**Кратко:** Как обнаружить и воспроизвести ошибки сайта перед релизом, а затем проверить, что исправления не сломали рабочие сценарии.

**Описание:** На собственном учебном стенде проката оборудования я автоматизировал проверку бронирования, ссылок, демовхода, мобильной вёрстки и доступности. В интерактивном демо можно переключаться между версиями и самостоятельно повторить найденные ошибки. Баг-репорты содержат шаги, приоритет, ожидаемый результат и реальные скриншоты. Playwright повторяет те же проверки после исправлений.

**Технологии:** JavaScript, Node.js, Playwright, axe-core, GitHub Actions, HTML/CSS.

**Результат:** 6 намеренно внесённых дефектов воспроизведены и перепроверены после исправлений. Точные движки и количество проверок приведены в приложенном отчёте. Это собственный учебный проект, не клиентское внедрение и не аудит безопасности.

**CTA:** «Повторить проверку в демо», «Посмотреть QA-отчёт», «Открыть код».
**Изображения:** `artifacts/desktop-fixed.png` (главное) и `artifacts/QC-05-before.png` / `artifacts/QC-05-after.png` (контраст до/после).

**English title:** QualityCheck — Website Release QA
**English summary:** Reproduce six known defects in an equipment-rental fixture, switch builds, and see the same scenarios pass after the fixes. Includes scripted browser checks, screenshots and a client-format report.
