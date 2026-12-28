# Report Contract

This document defines the artifact-first contract between the Playwright framework and the TestMate portal.

Local runs generate reports/playwright-html/, reports/json/results.json, reports/junit/results.xml and reports/allure-results/. Use npm run allure:generate for reports/allure-report/. The agent writes the files below in artifacts/runs/<job-id>/ and sends only test summaries to the portal.

## Current Artifact Outputs

| Artifact | Producer | Portal Use |
| --- | --- | --- |
| `artifacts/runs/<job-id>/realtime/events.jsonl` | `src/reporters/portal-reporter.ts` | Live execution timeline, status, failure category, retry, duration |
| `artifacts/runs/<job-id>/results/results.json` | Playwright JSON reporter | Completed execution summary, browser matrix, suites, test counts |
| `artifacts/runs/<job-id>/playwright-report/` | Playwright HTML reporter | Full rich Playwright report link |
| `artifacts/runs/<job-id>/test-results/` | Playwright test output | Traces, screenshots, videos, error context, attachments |
| `artifacts/runs/<job-id>/allure-results/` | Allure Playwright | Local sanitized HTTP evidence |
| `artifacts/runs/<job-id>/junit/results.xml` | JUnit reporter | Machine-readable test outcomes |

## Realtime Event Shape

Events are newline-delimited JSON. Each line should conform to `PortalReporterEvent` in `src/types/execution.ts`.

Required fields:

- `executionId`
- `sequence`
- `timestamp`
- `type`

Common optional fields:

- `projectName`
- `testId`
- `title`
- `file`
- `status`
- `durationMs`
- `retry`
- `failureCategory`
- `errorMessage`: why the test failed, at most 1,000 characters
- `failedStep`: the step that failed, at most 200 characters

`src/reporting/ErrorSummary.ts` cleans both before they are written. It removes the configured sign-in details, values of secret settings, passwords and tokens, email addresses, long numbers, address parameters and local folder names. Other private values can remain, such as a name in an expected text, so use made-up test data. The agent sends both to the portal as `error` and `step`.

## Event Types

- `EXECUTION_STARTED`
- `TEST_STARTED`
- `TEST_FINISHED`
- `EXECUTION_FINISHED`
- `LOG`
- `ARTIFACT_CREATED`

## Failure Categories

- `TEST_FAILURE`
- `APPLICATION_FAILURE`
- `ENVIRONMENT_FAILURE`
- `INFRASTRUCTURE_FAILURE`
- `CONFIGURATION_FAILURE`
- `UNKNOWN_FAILURE`

## Portal MVP Mapping

Dashboard:

- Execution runs from `events.jsonl`
- Failed executions from `TEST_FINISHED` events with failing status
- Failure categories from `failureCategory`
- Browser matrix from `projectName`

Reports:

- Pass rate from `results.json`
- Duration summaries from `durationMs` and Playwright JSON result timing
- Failure trends after multiple runs are retained

Artifacts:

- HTML report link from `artifacts/runs/<job-id>/playwright-report/`
- JSON result link from `artifacts/runs/<job-id>/results/results.json`
- Event stream link from `artifacts/runs/<job-id>/realtime/events.jsonl`
- Trace/screenshot/video links from `artifacts/runs/<job-id>/test-results/`

## Later Phases

Phase 2 should persist parsed execution records in a database.

Phase 3 should stream reporter events over HTTP, SSE, or WebSocket.

Phase 4 should support execution cancellation, retry, and historical trend analysis.
