import { check } from 'k6';
import { Trend } from 'k6/metrics';
import { buildScenarioOptions, resolveTargetConfig } from '../common/config.js';
import { authHeaders, requestJson, waitForHealthy } from '../common/http.js';
import { standardThresholds } from '../common/thresholds.js';

const SERVICE = '01-junior-expense-tracker';
const cfg = resolveTargetConfig(SERVICE);

const expenseListMs = new Trend('expense_list_ms', true);
const expenseRecordMs = new Trend('expense_record_ms', true);

export const options = buildScenarioOptions(
  SERVICE,
  standardThresholds(cfg.env, cfg.profile, {
    expense_record_ms: [cfg.env === 'perf' ? 'p(95)<2500' : 'p(95)<400'],
  })
);

export function setup() {
  const headers = authHeaders(cfg.token);
  waitForHealthy(`${cfg.baseUrl}${cfg.healthPath}`, {
    headers,
    timeoutSec: cfg.healthTimeoutSec,
  });

  const { res, json } = requestJson(
    'POST',
    `${cfg.baseUrl}/api/accounts`,
    {
      ownerName: `Perf Runner ${Date.now()}`,
      accountType: 'CHECKING',
      balance: 10000000.0,
    },
    { headers, expectedStatuses: [201], label: 'setup_create_account' }
  );

  if (res.status !== 201 || !json?.id) {
    throw new Error(`Failed to create perf test account: status=${res.status} body=${res.body}`);
  }
  return { baseUrl: cfg.baseUrl, token: cfg.token, accountId: json.id };
}

export default function (data) {
  const headers = authHeaders(data.token);

  requestJson('GET', `${data.baseUrl}/api/accounts`, null, {
    headers,
    expectedStatuses: [200],
    label: 'accounts_list',
  });

  const listResult = requestJson('GET', `${data.baseUrl}/api/expenses?category=PERF`, null, {
    headers,
    expectedStatuses: [200],
    label: 'expenses_list',
  });
  expenseListMs.add(listResult.res.timings.duration);

  const created = requestJson(
    'POST',
    `${data.baseUrl}/api/expenses`,
    {
      accountId: data.accountId,
      title: `k6-expense-${__VU}-${__ITER}`,
      category: 'PERF',
      amount: 0.01,
    },
    { headers, expectedStatuses: [201], label: 'expense_record' }
  );
  expenseRecordMs.add(created.res.timings.duration);

  check(created.json, {
    'expense created with id': (body) => Boolean(body && body.id),
  });

  if (created.json?.id) {
    requestJson('DELETE', `${data.baseUrl}/api/expenses/${created.json.id}`, null, {
      headers,
      expectedStatuses: [204],
      label: 'expense_delete',
    });
  }
}

export function teardown(data) {
  if (!data?.accountId) {
    return;
  }
  requestJson('DELETE', `${data.baseUrl}/api/accounts/${data.accountId}`, null, {
    headers: authHeaders(data.token),
    expectedStatuses: [200, 204],
    label: 'teardown_delete_account',
  });
}
