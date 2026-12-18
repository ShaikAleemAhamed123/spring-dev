import http from 'k6/http';
import { check, sleep } from 'k6';

export function authHeaders(token, extra = {}) {
  const headers = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    ...extra,
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

/**
 * Polls the service health endpoint in `setup()` so Render cold starts or startup jitter
 * settle before latency/error thresholds begin recording. Per-request timeout defaults to
 * 95s so Render Free Tier cold boots are not aborted prematurely.
 */
export function waitForHealthy(url, { timeoutSec = 180, intervalSec = 3, requestTimeoutSec = 95, headers = {} } = {}) {
  const deadline = Date.now() + timeoutSec * 1000;
  let lastStatus = 0;
  let lastError = '';
  let attempts = 0;

  while (Date.now() < deadline) {
    attempts += 1;
    const remainingSec = Math.max(5, Math.ceil((deadline - Date.now()) / 1000));
    const perAttemptTimeoutSec = Math.min(requestTimeoutSec, remainingSec);
    const res = http.get(url, {
      headers,
      timeout: `${perAttemptTimeoutSec}s`,
      tags: { endpoint: 'warmup_health' },
    });
    lastStatus = res.status;
    if (res.error) {
      lastError = res.error;
    }
    if (res.status >= 200 && res.status < 300) {
      return;
    }
    if (Date.now() < deadline) {
      sleep(intervalSec);
    }
  }

  const errDetail = lastError ? `, error=${lastError}` : '';
  throw new Error(
    `Service health check timed out after ${timeoutSec}s at ${url} (attempts=${attempts}, last status=${lastStatus}${errDetail})`
  );
}

/**
 * Executes an HTTP request with explicit expected statuses (so domain statuses like 409 Conflict
 * are counted properly without polluting `http_req_failed` when intentional under contention).
 */
export function requestJson(method, url, payload, { headers = {}, expectedStatuses = [200], label = url } = {}) {
  const body = payload == null ? null : typeof payload === 'string' ? payload : JSON.stringify(payload);
  const res = http.request(method, url, body, {
    headers,
    responseCallback: http.expectedStatuses(...expectedStatuses),
    tags: { endpoint: label },
  });

  check(res, {
    [`${label}: status in [${expectedStatuses.join(',')}]`]: (r) => expectedStatuses.includes(r.status),
  });

  let json = null;
  if (res.body) {
    try {
      json = res.json();
    } catch {
      json = null;
    }
  }
  return { res, json };
}
