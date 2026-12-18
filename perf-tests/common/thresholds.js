const LOCAL_LIMITS_MS = {
  smoke: { p95: 300, p99: 600 },
  load: { p95: 400, p99: 800 },
  stress: { p95: 1200, p99: 2500 },
};

const REMOTE_FREE_LIMITS_MS = {
  smoke: { p95: 1500, p99: 3000 },
  load: { p95: 2500, p99: 4500 },
  stress: { p95: 4500, p99: 8000 },
};

/**
 * Builds standardized SLO thresholds scoped to `{scenario:default}` so `setup()`/`teardown()`
 * warmup jitter never falsifies load/stress SLO results.
 */
export function standardThresholds(env, profile, extra = {}) {
  const table = env === 'perf' ? REMOTE_FREE_LIMITS_MS : LOCAL_LIMITS_MS;
  const budget = table[profile] || table.smoke;

  return {
    'http_req_failed{scenario:default}': ['rate<0.01'],
    'http_req_duration{scenario:default}': [`p(95)<${budget.p95}`, `p(99)<${budget.p99}`],
    'checks{scenario:default}': ['rate>0.99'],
    ...extra,
  };
}
