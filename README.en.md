# QualityCheck · website release QA

[Русский](README.md) · [Interactive lab](https://s1lmn.github.io/qualitycheck/) · [Example client report](https://s1lmn.github.io/qualitycheck/evidence/)

QualityCheck demonstrates **how to reproduce an issue and how to prove a fix**. It ships a self-contained fictional kit-rental app called Prichal with two working builds: a baseline containing six deliberate functional defects and a fixed build for repeatable regression testing.

![QualityCheck fixed fixture and a successful demo reservation](docs/artifacts/desktop-fixed.png)

## Try the lab

1. Select **«До исправлений»** (Before) and submit an empty booking form: there is no actionable field feedback.
2. Select **«После исправлений»** (After) and repeat: inline errors identify both fields and keyboard focus moves to the first invalid field. Choose a day and click the sample-email button to finish the local booking.
3. Calculate a two-day quote, check the rental guide and log in using `DEMO`. Navigate from Account to Rentals and back to reproduce the original state-loss problem.
4. The **«Отчёт»** (Report) link shows steps, priorities, browser evidence and before/after screenshots.

No accounts, payments, real email addresses or uploads are needed. The sign-in and reservation are local UI fixtures. State is cleared on reload, build switch or reset; nothing is sent to a third party.

## Test coverage

| ID | What is tested |
| --- | --- |
| QC-01 | Empty form, inline error feedback and focus management |
| QC-02 | Broken guide link and real same-origin HTTP 404 → 200 |
| QC-03 | JavaScript TypeError in quote calculation → correct quote without an exception |
| QC-04 | Accessible name and keyboard operation of the help toggle |
| QC-05 | Horizontal overflow at 390 px; fixed layout also checked at 320 px |
| QC-06 | Demo login state, navigation and logout |
| FLOW + A11Y | Valid reservation, invalid code, reload/reset and an axe scan |

**Verified CI run:** 45/45 checks, 15 each in Chromium, Firefox and WebKit, with no skipped checks or retries. All six seeded defects were reproduced and rechecked in every engine. [Full HTML matrix](https://s1lmn.github.io/qualitycheck/evidence/) · [JSON](https://s1lmn.github.io/qualitycheck/evidence/results.json) · [GitHub Actions #50149296379](https://github.com/s1lmn/qualitycheck/actions/runs/50149296379). The screenshots come from Chromium in that same run. Passing a baseline assertion means the defect was reproduced, not that the baseline is healthy.

Responsive tests emulate viewport widths, not physical phones. Automated axe tests are not a full accessibility evaluation. This is a sample project, not a production deployment, a security test, or a claim about a client's business results.

## Run locally

Requires Node.js 22+ and npm. The runner is restricted to the checked-in fixture at its fixed loopback origin.

```bash
npm ci
npm start
# http://127.0.0.1:4314
```

Stop the preview before testing: Playwright starts its own fixture instance.

```bash
npx playwright install chromium firefox webkit
# On a clean Linux host, use --with-deps when browser libraries are missing.
npm test
npm run report
npm run evidence
```

For a verified Chromium-only fallback, use `QC_SYSTEM_CHROMIUM=/absolute/path/to/chromium npm test` (set the variable in PowerShell on Windows). This does not claim coverage of Firefox or WebKit.

- `playwright-report/index.html`: automatically generated browser-test report and attachments.
- `test-results/results.json`: Playwright outcomes and references to evidence.
- `docs/evidence/`: client-format HTML/JSON; `npm run evidence` requires a real passing matrix and exports relevant screenshots.
- `docs/site-card.md`: copy and image references for the personal portfolio.
- `docs/`: dependency-free static demo; the baseline guide points at a deliberately missing same-origin fixture.

The architecture is deliberately small: standards-based HTML/CSS/JS for the fixture; a loopback-only Node server; Playwright and axe checks with observed screenshot/network/browser evidence; and an HTML/JSON evidence builder.
