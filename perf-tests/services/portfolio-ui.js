import http from 'k6/http';
import { check } from 'k6';
import { buildScenarioOptions, resolveTargetConfig } from '../common/config.js';
import { waitForHealthy } from '../common/http.js';
import { standardThresholds } from '../common/thresholds.js';

/**
 * Lightweight Render Static Site / Vite preview availability & runtime config baseline for portfolio-ui.
 * Frontend JS/CSS payload budgets are gated via `npm run perf:budget`, and Core Web Vitals
 * (TTFB, FCP, LCP, CLS, INP) are reported via Grafana Faro telemetry when configured.
 */
const SERVICE = 'portfolio-ui';
const cfg = resolveTargetConfig(SERVICE);

export const options = buildScenarioOptions(SERVICE, standardThresholds(cfg.env, cfg.profile));

export function setup() {
  waitForHealthy(`${cfg.baseUrl}${cfg.healthPath}`, {
    timeoutSec: cfg.healthTimeoutSec,
  });
  return { baseUrl: cfg.baseUrl, env: cfg.env };
}

export default function (data) {
  const htmlRes = http.get(`${data.baseUrl}/`, { tags: { endpoint: 'ui_index_html' } });
  check(htmlRes, {
    'ui index status 200': (r) => r.status === 200,
    'ui root mount present': (r) => typeof r.body === 'string' && r.body.includes('id="root"'),
    'seo json-ld present': (r) =>
      typeof r.body === 'string' && r.body.includes('application/ld+json'),
  });

  const cfgRes = http.get(`${data.baseUrl}/env-config.js`, { tags: { endpoint: 'ui_env_config' } });
  check(cfgRes, {
    'env-config.js status 200': (r) => r.status === 200,
    'env-config defines __APP_CONFIG__': (r) =>
      typeof r.body === 'string' && r.body.includes('window.__APP_CONFIG__'),
    'no-store cache control on perf cdn': (r) =>
      data.env !== 'perf' || String(r.headers['Cache-Control'] || '').includes('no-store'),
  });
}
