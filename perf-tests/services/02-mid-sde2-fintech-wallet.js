import { check } from 'k6';
import { Counter, Trend } from 'k6/metrics';
import { buildScenarioOptions, resolveTargetConfig } from '../common/config.js';
import { authHeaders, requestJson, waitForHealthy } from '../common/http.js';
import { standardThresholds } from '../common/thresholds.js';

const SERVICE = '02-mid-sde2-fintech-wallet';
const cfg = resolveTargetConfig(SERVICE);

const transferMs = new Trend('wallet_transfer_ms', true);
const joinFetchMs = new Trend('wallet_join_fetch_ms', true);
const entityGraphMs = new Trend('wallet_entity_graph_ms', true);
const nPlusOneMs = new Trend('wallet_n_plus_one_ms', true);
const optimisticConflicts = new Counter('wallet_optimistic_lock_conflicts');

export const options = buildScenarioOptions(
  SERVICE,
  standardThresholds(cfg.env, cfg.profile, {
    wallet_transfer_ms: [cfg.env === 'perf' ? 'p(95)<2500' : 'p(95)<450'],
    wallet_join_fetch_ms: [cfg.env === 'perf' ? 'p(95)<1500' : 'p(95)<250'],
  })
);

export function setup() {
  const headers = authHeaders(cfg.token);
  waitForHealthy(`${cfg.baseUrl}${cfg.healthPath}`, {
    headers,
    timeoutSec: cfg.healthTimeoutSec,
  });

  const { res, json } = requestJson('GET', `${cfg.baseUrl}/api/wallets`, null, {
    headers,
    expectedStatuses: [200],
    label: 'setup_verify_wallets',
  });
  const ids = (json?.wallets || []).map((w) => w.id);
  if (res.status !== 200 || ids.length < 3) {
    throw new Error(`Expected >=3 seeded wallets from ${cfg.baseUrl}/api/wallets (got status=${res.status}, count=${ids.length})`);
  }
  return { baseUrl: cfg.baseUrl, token: cfg.token, walletIds: ids };
}

export default function (data) {
  const headers = authHeaders(data.token);
  const [w1, w2, w3] = data.walletIds;

  // Alternate transfer direction across iterations so net balances never drain to zero,
  // while still exercising PESSIMISTIC_WRITE ascending lock ordering under concurrency.
  const evenIter = __ITER % 2 === 0;
  const transferRes = requestJson(
    'POST',
    `${data.baseUrl}/api/transfers`,
    {
      fromWalletId: evenIter ? w1 : w2,
      toWalletId: evenIter ? w2 : w1,
      amount: 0.01,
      referenceId: `k6-${__VU}-${__ITER}-${Date.now()}`,
    },
    { headers, expectedStatuses: [201], label: 'wallet_transfer' }
  );
  transferMs.add(transferRes.res.timings.duration);

  const joinRes = requestJson('GET', `${data.baseUrl}/api/wallets`, null, {
    headers,
    expectedStatuses: [200],
    label: 'wallets_join_fetch',
  });
  joinFetchMs.add(joinRes.res.timings.duration);
  check(joinRes.json, {
    'join fetch executes 1 SQL statement': (body) => body?.preparedStatementsExecuted === 1,
  });

  if (__ITER % 3 === 0) {
    const graphRes = requestJson('GET', `${data.baseUrl}/api/wallets/entity-graph-demo`, null, {
      headers,
      expectedStatuses: [200],
      label: 'wallets_entity_graph',
    });
    entityGraphMs.add(graphRes.res.timings.duration);

    const nPlusOneRes = requestJson('GET', `${data.baseUrl}/api/wallets/n-plus-one-demo`, null, {
      headers,
      expectedStatuses: [200],
      label: 'wallets_n_plus_one',
    });
    nPlusOneMs.add(nPlusOneRes.res.timings.duration);
  }

  // Exercise @Version optimistic locking on wallet 3; 409 Conflict is expected under contention.
  if (evenIter) {
    const patchRes = requestJson(
      'PATCH',
      `${data.baseUrl}/api/wallets/${w3}/limit`,
      { dailyLimit: 5000 + ((__VU + __ITER) % 100) },
      { headers, expectedStatuses: [200, 409], label: 'wallet_limit_optimistic' }
    );
    if (patchRes.res.status === 409) {
      optimisticConflicts.add(1);
    }
  }

  if (__ITER % 5 === 0) {
    const diagRes = requestJson('GET', `${data.baseUrl}/api/diagnostics/pools`, null, {
      headers,
      expectedStatuses: [200],
      label: 'diagnostics_pools',
    });
    check(diagRes.json, {
      'hikari pool stats present': (body) => Boolean(body?.hikariCP?.maximumPoolSize),
    });
  }
}
