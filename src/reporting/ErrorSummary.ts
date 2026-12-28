import { homedir } from 'node:os';
import type { TestResult, TestStep } from '@playwright/test/reporter';

export const errorLimit = 1000;
export const stepLimit = 200;
const lineLimit = 14;

// Values that must never leave this machine, longest first so that no part of one remains.
export function knownSecrets(extra: (string | undefined)[] = [], environment = process.env) {
  const named = Object.entries(environment)
    .filter(([key]) => /PASSWORD|SECRET|TOKEN|API_?KEY|CREDENTIAL|USERNAME|CANARY/i.test(key))
    .map(([, value]) => value);
  return [...new Set([...extra, ...named])]
    .filter((value): value is string => !!value && value.length >= 4)
    .sort((a, b) => b.length - a.length);
}

// Keeps the reason for a failure readable, without colors, sign-in details or personal data.
// It cannot recognize every private value, so tests should still use made-up data.
export function cleanText(text: string, secrets: string[], limit: number) {
  let clean = text.replace(/\u001b\[[0-9;]*[A-Za-z]/g, '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '');
  // Folder names can contain the name of a person.
  for (const folder of [process.cwd(), homedir()])
    if (folder.length > 3) clean = clean.replaceAll(folder, '…');
  for (const secret of secrets) clean = clean.replaceAll(secret, '[hidden]');
  // A page or file inside a message can be very long, and only its start is kept.
  clean = clean
    .slice(0, limit * 5)
    .replace(/\b(https?|wss?):\/\/[^\s"'`<>)]+/g, hideUrl)
    .replace(/\b(Bearer|Basic)\s+[\w.~+/=-]{6,}/gi, '$1 [hidden]')
    .replace(/\beyJ[\w-]+\.[\w-]+(\.[\w-]*)?/g, '[hidden]')
    .replace(
      /(["']?\b[\w-]*(?:password|passwd|secret|token|api[_-]?key|authorization|cookie|session)["']?\s*[:=]\s*)("[^"\n]*"|'[^'\n]*'|[^\s,;&}\])"']+)/gi,
      '$1[hidden]'
    )
    .replace(/[\w.%+-]+@[\w-]+(\.[\w-]+)+/g, '[email]')
    .replace(/(?<![\w-])\d(?:[ -]?\d){8,}(?![\w-])/g, '[number]')
    .trim();
  return clean.length > limit ? clean.slice(0, limit - 1).trimEnd() + '…' : clean;
}

function hideUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol + '//' + url.host + url.pathname + (url.search || url.hash ? '?[hidden]' : '');
  } catch {
    return '[address]';
  }
}

export function errorSummary(result: Pick<TestResult, 'errors'>, secrets: string[]) {
  const messages = result.errors.map((error) => error.message || error.value || '').filter(Boolean);
  if (!messages.length) return undefined;
  // A test that ran out of time reports what it was waiting for as a second error.
  const parts = /Test timeout of/.test(messages[0]) ? messages.slice(0, 2) : messages.slice(0, 1);
  const lines = parts.flatMap(withoutCallLog).filter((line) => line.trim() && !/^\s*[╔║╚]/.test(line));
  return cleanText(lines.slice(0, lineLimit).join('\n'), secrets, errorLimit) || undefined;
}

// The call log repeats every attempt. Only what the test was waiting for is useful.
function withoutCallLog(message: string) {
  const [reason, log] = message.split(/\n\s*Call log:/);
  const waiting = log?.match(/waiting for (?!element|navigation)[^\n]+/)?.[0];
  return [
    ...reason.split('\n'),
    ...(waiting && !/^\s*Locator:/m.test(reason) ? [cleanWaiting(waiting)] : [])
  ];
}
const cleanWaiting = (line: string) => line.replace(/\u001b\[[0-9;]*m/g, '').trim();

// Names the step that failed: the closest one written with test.step, otherwise the action itself.
export function failedStep(steps: TestStep[], secrets: string[]) {
  const path: TestStep[] = [];
  for (let list = steps; ;) {
    const step = [...list].reverse().find((s) => s.error);
    if (!step) break;
    path.push(step);
    list = step.steps;
  }
  const step = path.reverse().find((s) => s.category === 'test.step') ?? path[0];
  if (!step) return undefined;
  // Playwright puts typed text in the name of its own steps.
  const typed = step.category !== 'test.step' && /^(Fill|Type|Insert|Press sequentially)\b/i.test(step.title);
  const title = typed ? step.title.replace(/"[^]*"/, '[text]') : step.title;
  return cleanText(title.replace(/\s+/g, ' '), secrets, stepLimit) || undefined;
}
