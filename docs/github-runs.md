# TestMate runs on GitHub

The TestMate portal can start a run on a GitHub machine instead of a local runner. The workflow is `.github/workflows/testmate.yml`. The separate `playwright.yml` checks still run on every code change.

GitHub cannot reach a portal on a private PC, so the portal does all the asking. It starts the workflow, checks its status, downloads the results file and deletes it.

## Try it by hand

1. Open **Actions → TestMate run → Run workflow** on GitHub.
2. Enter any UUID as the run ID. Create one with `node -p "crypto.randomUUID()"`.
3. Choose the suite, environment and browser, then start it.
4. Download `testmate-<run ID>` from the finished run. The workflow must be on the default branch before GitHub offers it.

## Results file

| File | Content |
| --- | --- |
| `result.json` | `version` (1), `id`, `revision` (commit), `request`, `status` (`PASSED` or `FAILED`), `durationMs`, `tests`, `report` (whether a report was made) and `inventory` (discovered tests, or `null`) |
| `report.html.gz` | The single-file Allure report, compressed with gzip. Missing when no report could be made |

`tests` has the same shape as the runner agent's updates. GitHub marks the run as failed when a test fails, and the results file is still saved. If the file is missing, the run stopped before the tests finished.

## Limits and privacy

- A run stops after 30 minutes. The results file is kept for three days at most.
- GitHub keeps logs for 90 days unless **Settings → Actions → General → Artifact and log retention** is changed. Set it to 10 days.
- A report that is too large for TestMate leaves out videos, then traces, then screenshots, then all other attachments. The report's environment section names what was left out. The complete files are not kept after a GitHub run.
- While this repository is public, anyone signed in to GitHub can open the input values, logs and reports. Make it private before testing a real application.
- The browser is always hidden. Use a local runner to watch it, or to test an application on a private network.

## Targets and logins

- A target address sent by the portal must match a repository variable such as `TESTMATE_QA_BASE_URL_ALLOWLIST` or `TESTMATE_QA_API_BASE_URL_ALLOWLIST`. The rules match the local runner's.
- With no address, the run uses the `BASE_URL` and `API_BASE_URL` repository variables, or the framework defaults.
- Save test logins as the `TEST_USERNAME` and `TEST_PASSWORD` repository secrets. The portal never sends them.
