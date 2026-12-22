# Playwright automation framework

Run the SauceDemo reference suite independently or use a command prepared by the [TestMate portal](https://github.com/avinashkandukuriK/TestMate-Enterprise). The runner and all paths below use this repository as their working directory.

## Getting started

Use Node.js 22 or 24 and npm. Run these commands from the repository root.

    npm ci
    npx playwright install
    npm run check
    npm run test:reference

The reference tests use public SauceDemo credentials. For local overrides, copy .env.example to .env. Environment variables take precedence. Keep credentials and browser state out of Git.

## Running selected tests

    npm run test:smoke
    npm run test:runner -- --project=chromium --grep=@reference --retries=0
    npm run test:portal -- --execution-id=demo-01 --project=firefox --grep=@reference
    npm run report

The suite covers login, locked users and checkout across Chromium, Firefox, WebKit and mobile Chrome. API and regression tag filters are reserved for future coverage.

## Project guide

- [Reference tests](tests/e2e/reference) use a fresh application fixture per test.
- [Page objects](src/pages/saucedemo) encapsulate browser interactions and assertions.
- [Runtime configuration](src/config/env.ts) reads URLs, credentials, timeouts and artifact settings.
- [Runner options](runner/README.md) describe CLI and portal parameters.
- [Report contract](docs/report-contract.md) defines the JSON, JSONL, HTML and debugging artifacts under artifacts/.

GitHub Actions runs type checks, runner tests and browser tests. Review reports before sharing them because screenshots and traces may include test data.


## Portal integration

Start the [local agent](runner/README.md#queue-agent) with npm run agent to pick up authenticated portal jobs. The test:portal command still runs a selected suite directly.
