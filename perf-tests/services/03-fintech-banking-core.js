import { check } from 'k6';
import { Trend } from 'k6/metrics';
import { buildScenarioOptions, resolveTargetConfig } from '../common/config.js';
import { authHeaders, requestJson, waitForHealthy } from '../common/http.js';
import { standardThresholds } from '../common/thresholds.js';

const SERVICE = '03-fintech-banking-core';
const cfg = resolveTargetConfig(SERVICE);

const transferMs = new Trend('banking_transfer_ms', true);
const accountsMs = new Trend('banking_accounts_ms', true);
const ledgerMs = new Trend('banking_ledger_ms', true);

export const options = buildScenarioOptions(
  SERVICE,
  standardThresholds(cfg.env, cfg.profile, {
    banking_transfer_ms: [cfg.env === 'perf' ? 'p(95)<2500' : 'p(95)<450'],
    banking_accounts_ms: [cfg.env === 'perf' ? 'p(95)<1500' : 'p(95)<250'],
    banking_ledger_ms: [cfg.env === 'perf' ? 'p(95)<1500' : 'p(95)<250'],
  })
);

export function setup() {
  const headers = authHeaders(cfg.token);
  waitForHealthy(`${cfg.baseUrl}${cfg.healthPath}`, {
    headers,
    timeoutSec: cfg.healthTimeoutSec,
  });

  // Idempotent test-auth session; first run provisions the default checking account.
  const session = requestJson('POST', `${cfg.baseUrl}/api/auth/session`, {}, {
    headers,
    expectedStatuses: [200],
    label: 'setup_banking_session',
  });
  if (session.res.status !== 200) {
    throw new Error(`Banking session setup failed against ${cfg.baseUrl}: HTTP ${session.res.status}`);
  }

  const list = requestJson('GET', `${cfg.baseUrl}/api/accounts`, null, {
    headers,
    expectedStatuses: [200],
    label: 'setup_list_accounts',
  });
  const accounts = Array.isArray(list.json) ? [...list.json] : [];
  if (accounts.length === 0 && session.json?.defaultAccount) {
    accounts.push(session.json.defaultAccount);
  }

  const openAccount = (type, nickname) => {
    const opened = requestJson(
      'POST',
      `${cfg.baseUrl}/api/accounts`,
      { type, currency: 'USD', initialDeposit: 0, nickname },
      { headers, expectedStatuses: [201], label: 'setup_open_account' }
    );
    if (opened.res.status !== 201 || !opened.json?.account) {
      throw new Error(`Failed to open ${type} account during setup: HTTP ${opened.res.status}`);
    }
    accounts.push(opened.json.account);
  };

  if (accounts.length === 0) {
    openAccount('CHECKING', 'k6 checking');
  }
  if (accounts.length === 1) {
    openAccount('SAVINGS', 'k6 savings');
  }

  const [source, target] = accounts;
  const seedTag = Date.now();
  for (const account of [source, target]) {
    const seeded = requestJson(
      'POST',
      `${cfg.baseUrl}/api/accounts/${account.id}/deposits`,
      {
        amount: 100000,
        referenceId: `k6-setup-${seedTag}-${account.id}`,
        description: 'k6 perf seed',
      },
      { headers, expectedStatuses: [201], label: 'setup_seed_deposit' }
    );
    if (seeded.res.status !== 201) {
      throw new Error(`Failed to seed account ${account.id}: HTTP ${seeded.res.status}`);
    }
  }

  return {
    baseUrl: cfg.baseUrl,
    token: cfg.token,
    sourceId: source.id,
    sourceNumber: source.accountNumber,
    targetId: target.id,
    targetNumber: target.accountNumber,
  };
}

export default function (data) {
  const headers = authHeaders(data.token);
  const evenIter = __ITER % 2 === 0;
  const fromId = evenIter ? data.sourceId : data.targetId;
  const toNumber = evenIter ? data.targetNumber : data.sourceNumber;

  // Alternate transfer direction so repeated ping-pong keeps both accounts funded while
  // exercising ascending-ID PESSIMISTIC_WRITE locking under concurrency.
  const transferRes = requestJson(
    'POST',
    `${data.baseUrl}/api/transfers`,
    {
      fromAccountId: fromId,
      toAccountNumber: toNumber,
      amount: 0.01,
      referenceId: `k6-${__VU}-${__ITER}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      description: 'k6 ping-pong transfer',
    },
    { headers, expectedStatuses: [201], label: 'banking_transfer' }
  );
  transferMs.add(transferRes.res.timings.duration);
  check(transferRes.json, {
    'transfer receipt reference present': (body) => Boolean(body?.receipt?.referenceId),
    'transfer notificationQueued flag is boolean': (body) =>
      typeof body?.notificationQueued === 'boolean',
  });

  if (__ITER % 3 === 0) {
    const accountsRes = requestJson('GET', `${data.baseUrl}/api/accounts`, null, {
      headers,
      expectedStatuses: [200],
      label: 'banking_accounts',
    });
    accountsMs.add(accountsRes.res.timings.duration);
    check(accountsRes.json, {
      'accounts list returns at least 2 accounts': (body) => Array.isArray(body) && body.length >= 2,
    });

    const ledgerRes = requestJson(
      'GET',
      `${data.baseUrl}/api/accounts/${fromId}/transactions`,
      null,
      { headers, expectedStatuses: [200], label: 'banking_ledger' }
    );
    ledgerMs.add(ledgerRes.res.timings.duration);
    check(ledgerRes.json, {
      'ledger list returns entries': (body) => Array.isArray(body) && body.length > 0,
    });
  }

  if (__ITER % 5 === 0) {
    const diagRes = requestJson('GET', `${data.baseUrl}/api/diagnostics/pools`, null, {
      headers,
      expectedStatuses: [200],
      label: 'diagnostics_pools',
    });
    check(diagRes.json, {
      'hikari pool stats present': (body) => Boolean(body?.hikariCP?.maximumPoolSize),
      'async notification pool stats present': (body) =>
        Boolean(body?.asyncNotificationPool?.maxPoolSize),
    });
  }
}
