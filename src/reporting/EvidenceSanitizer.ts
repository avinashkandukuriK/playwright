const safeFields = new Set([
  'status',
  'workers',
  'project',
  'environment',
  'headless',
  'request',
  'items',
  'count',
  'success',
  'result',
  'available',
  'quantity'
]);
export const bodyLimit = 8192;

function clean(value: unknown, depth = 0): unknown {
  if (depth > 6) return '[depth limit]';
  if (Array.isArray(value)) return value.slice(0, 25).map((v) => clean(v, depth + 1));
  if (value && typeof value === 'object') {
    const entries = Object.entries(value);
    const allowed = entries.filter(([key]) => safeFields.has(key));
    return {
      ...Object.fromEntries(allowed.map(([key, v]) => [key, clean(v, depth + 1)])),
      ...(allowed.length < entries.length ? { otherFields: '[redacted]' } : {})
    };
  }
  if (
    typeof value === 'string' &&
    !/^(STAGED|PASSED|FAILED|ok|ready|dev|qa|stage|chromium|firefox|webkit|mobile-chrome|api|all)$/.test(
      value
    )
  )
    return '[redacted]';
  return value;
}

export function safeUrl(value: string) {
  const url = new URL(value);
  const path = url.pathname
    .split('/')
    .map((part) => (/^(api|executions|catalog|products|items|login|v\d+|)$/.test(part) ? part : '[redacted]'))
    .join('/');
  return url.origin + path + (url.search ? '?[redacted]' : '');
}
export function safeHeaders(headers: Record<string, string>) {
  const type = Object.entries(headers)
    .find(([key]) => key.toLowerCase() === 'content-type')?.[1]
    .split(';')[0]
    .trim()
    .toLowerCase();
  return type
    ? {
        'content-type': /^(application\/json|text\/plain|application\/problem\+json)$/.test(type)
          ? type
          : 'other'
      }
    : {};
}
export function safeBody(value: unknown, type: string): unknown {
  if (value === undefined || value === null) return null;
  if (!/^application\/(?:json|[\w.-]+\+json)(?:;|$)/i.test(type)) return '[non-JSON payload omitted]';
  try {
    const text = Buffer.isBuffer(value)
      ? value.toString('utf8')
      : typeof value === 'string'
        ? value
        : JSON.stringify(value);
    if (Buffer.byteLength(text) > bodyLimit) return '[payload exceeds 8 KiB]';
    return clean(JSON.parse(text));
  } catch {
    return '[unreadable payload]';
  }
}
