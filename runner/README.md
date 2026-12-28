# Runner

The runner is the stable execution entry point for portal/backend runs and advanced manual runs.

Manual Playwright commands remain supported through `npm run test:*`. The runner adds a controlled parameter layer for systems that should not build raw Playwright commands directly.

## Manual Runner Examples

```bash
node runner/run-tests.cjs --grep=@reference --project=chromium
node runner/run-tests.cjs --portal --execution-id=local-dev --grep=@reference --project=chromium
```

Windows wrapper:

```powershell
.\runner\run-tests.ps1 --portal --execution-id local-dev --grep @reference --project chromium
```

Linux/macOS wrapper:

```bash
./runner/run-tests.sh --portal --execution-id local-dev --grep @reference --project chromium
```

## Backend Contract

A backend or control plane should call the runner with explicit parameters:

```bash
node runner/run-tests.cjs \
  --portal \
  --execution-id=run-123 \
  --env=qa \
  --grep=@smoke \
  --project=chromium \
  --workers=2 \
  --headless=true
```

The runner validates known framework options, sets environment variables, and launches Playwright without shell string interpolation.

## Supported Options

- `--portal`
- `--execution-id <id>`
- `--env <dev|qa|stage>`
- `--grep <tag-or-pattern>`
- `--project <name>`
- `--workers <number>`
- `--retries <number>`
- `--headless <true|false>`
- `--headed`
- `--base-url <url>`
- `--api-base-url <url>`
- `--username <value>`
- `--password <value>`
- `--portal-output <path>`
- `--config <path>`

Unknown arguments are passed through to Playwright so developers can still use normal Playwright flags while debugging.

## Queue agent

Use Node 24. Install the framework and browsers as described in the project README.

1. In Workspace admin → Projects → Runner setup, generate a credential for this checkout. Set TESTMATE_PROJECT_ID to the project key and TESTMATE_RUNNER_TOKEN to its credential in the private .env.runner file. The original project defaults to main and accepts its existing runner secret until rotated. Use separate checkouts for independent projects. Never share a credential across projects.
2. The default URL is https://testmate-portal.vercel.app. For a local portal add TESTMATE_URL=http://127.0.0.1:3000 to .env.runner.
3. Run npm run agent to poll for work, or npm run agent -- --once to check for one job. Stop with Ctrl+C. The agent checks for work every 20 seconds. After five idle minutes it follows the portal's advice, which is once a minute when hosted, so a new job can wait up to a minute. Polling stops after an idle hour to conserve free storage operations.
4. Sign in to the portal with your member account, open the project and select New execution. Choose @smoke, @reference, @negative, @web, @ui, @regression or @api. Run labels are descriptive and each job has a separate unique ID.

The agent runs one job at a time. It builds arguments locally and never evaluates a supplied command. The selected environment file can override the default URL. Configure test URLs and credentials locally before running. Only use a trusted checkout and test targets.

Tests never outlive the agent. Playwright, its workers and browsers are stopped when the agent is stopped, crashes or is closed, when the portal rejects the run's lease, and when the portal has been unreachable for two minutes. Stopping the agent with Ctrl+C reports the current job as failed without an Allure report. After a crash the portal marks the run interrupted within about two minutes. Manual runs through run-tests.cjs are unaffected.

Set TESTMATE_RUNNER_NAME to a unique, non-sensitive label for each runner. By default the machine name is used. The portal receives that name and OS when the agent polls or posts progress.

Each agent sends its TestMate project key with discovery, job requests, progress, heartbeat and Allure uploads. The browser project selected by Playwright (for example chromium) is independent of this key. For new projects start the agent before submitting work so the portal can discover supported suites. The repository URL and branch recorded in the portal are descriptive. Always check out the intended revision yourself. Finish active jobs before rotating credentials and restart agents with their new private values.

The agent also publishes its Playwright version, detected browser projects and a list-only inventory of tagged test names and projects on startup and when a sync is requested. Choose a stable runner name because pause/resume uses this name. A paused runner keeps polling and can finish its current job.

Leave portal URLs blank to keep the existing local profile. For overrides, approve exact base URLs on each eligible runner in .env.runner. The names follow TESTMATE_<PROFILE>_BASE_URL_ALLOWLIST for browser targets and TESTMATE_<PROFILE>_API_BASE_URL_ALLOWLIST for API targets, with an uppercase profile of QA, DEV or STAGE. Use comma-separated URLs without credentials, query strings or fragments. For example, TESTMATE_QA_BASE_URL_ALLOWLIST=https://qa.example.com/ permits only that QA base URL. Restart the agent after editing the file. Keep credentials local and use separate machines for targets with different trust requirements.

Results are under artifacts/runs/<job-id>/. With each failed test the agent sends the portal a cleaned error message and the failed step. After reporting the outcome the agent generates a single-file Allure report and sends it to the portal under the same run lease. Reports may include error messages, screenshots, logs and attachments. Use sanitized test data and keep secrets out of test names and evidence. Only use this agent with a trusted private portal. A report can have at most 32 MiB before compression and 4,000,000 characters after gzip and base64 encoding. When it is larger, the agent leaves out videos, then traces, then screenshots, then all other attachments, until it fits. Tests, steps and error messages always stay, the report's environment section names what was left out, and the complete results stay in the run's folder. A report that is still too large stays local. Reporting errors do not change the outcome.

The agent prunes generated run directories older than ten days at startup and hourly while running. A stopped agent cannot remove files until restarted. Manual reports are independent.
