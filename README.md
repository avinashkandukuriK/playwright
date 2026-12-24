# TestMate Playwright framework

Run local UI, API and end-to-end scenarios with Playwright and TypeScript. A separate [TestMate portal](https://github.com/avinashkandukuriK/TestMate-Enterprise) can queue jobs for the [runner agent](runner/README.md).

## First run

Use Node 24 and npm. Run these commands from the framework directory.

    npm ci
    npx playwright install chromium
    npm run test:local
    npm run report:allure

The local command uses an ephemeral HTTP server on 127.0.0.1, two API cases and one Chromium case. No application or portal account is needed. Global setup starts the server and returns the teardown callback. The callback closes the server and checks that no test records remain.

For the full matrix install the remaining browsers with `npx playwright install` and run `npm test`. This includes the public SauceDemo reference site. API tests use the local server, which follows the TestMate portal's command preview contract. Set API_BASE_URL to run them against a real API. The framework does not connect to a database.

## Commands

| Command | Scope |
| --- | --- |
| npm run test:dev / test:qa / test:stage | Full run for a named environment |
| npm run test:ui | Browser tests under tests/ui |
| npm run test:api | API tests once with no browser |
| npm run test:e2e | Checkout workflow |
| npm run test:reference | SauceDemo login and checkout |
| npm run test:smoke / test:regression | Tag filters |
| npm run test:framework | Configuration, cleanup and redaction checks |
| npm run test:failed | Rerun last failures |
| npm run test:headed / test:debug | Interactive browser and Chromium debugger |
| npm run check | TypeScript and runner unit tests |
| npm run lint / format:check | ESLint and Prettier validation |
| npm run report:playwright | Serve the Playwright report |
| npm run allure:generate / allure:open | Generate or open Allure HTML |
| npm run report:allure | Generate and open Allure HTML |

Examples for individual modules

    npx playwright test tests/ui/login --project=chromium
    npx playwright test tests/api/catalog
    npm run test:stage -- --project=api --grep=@local

## Configuration

QA is the existing default. The selected configuration loads from environments/.env.dev, .env.qa or .env.stage. Copy [the example](environments/.env.example) for local overrides. Process settings override the environment file, then the legacy .env file, then public demo defaults. An environment name alone does not provision an app or change its URL.

Set BASE_URL and API_BASE_URL separately. An empty API_BASE_URL uses the local server and never contacts a live portal. Provide TEST_USERNAME and TEST_PASSWORD privately for a custom UI target. The public demo login, locked-user case, selectors and API schema are examples. Adapt them for your own system before pointing the tests at it. Keep credentials out of source code and command arguments. Generated reports, sessions and environment files are ignored.

## Design

- [Page objects](src/pages) own module selectors. [Workflows](src/workflows) combine page actions.
- [Fixtures](src/fixtures) provide isolated browser sessions, API clients, role selection, HTTP evidence and reverse-order cleanup.
- [API services](src/api/services) use [BaseApiClient](src/core/BaseApiClient.ts). [Schemas](src/api/schemas) validate payloads.
- [Evidence helpers](src/reporting) filter browser traffic to first-party XHR and fetch. They retain selected JSON fields, redact query values and omit large and binary bodies. Inspect the [report contract](docs/report-contract.md).
- [Data factories](src/data/factories) generate unique values. Shared checkout inputs are in test-data/common.

Test IDs are sample identifiers until a manual test case catalog is supplied. No driver factory or external browser controller is required.

## Reports and privacy

Local output goes to reports/. Allure HTML is generated separately from the raw results. The project is pinned to Node 24 in .nvmrc and package.json. On older Node versions the Allure wrapper can fetch Node 24 through npm. Use a dedicated TESTMATE_REPORT_DIR for concurrent CLI sessions. Queued runs have an independent artifacts/runs/<job-id> directory. Run `npm run allure:generate -- <job-id>` to build a queued report locally.

The evidence sanitizer applies to custom HTTP attachments. Playwright traces, screenshots, video, native assertion messages and test titles can still include sensitive information. Use synthetic accounts and set TRACE_MODE, VIDEO_MODE and SCREENSHOT_MODE to off for sensitive environments. Never publish raw reports without reviewing them.

Two opt-in failure probes exercise retention of failure artifacts. Set TESTMATE_FAILURE_PROBE=1, TESTMATE_REPORT_DIR=reports/probe and RETRIES=0 for a separate process, then run `npx playwright test failure-probe --project=api --project=chromium`. Both cases deliberately fail and are absent from ordinary runs.
