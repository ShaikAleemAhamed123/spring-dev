export const PROFILES = {
  smoke: {
    executor: 'constant-vus',
    vus: 2,
    duration: '15s',
  },
  load: {
    executor: 'constant-arrival-rate',
    rate: 15,
    timeUnit: '1s',
    duration: '45s',
    preAllocatedVUs: 10,
    maxVUs: 30,
  },
  stress: {
    executor: 'ramping-arrival-rate',
    startRate: 10,
    timeUnit: '1s',
    preAllocatedVUs: 20,
    maxVUs: 60,
    stages: [
      { target: 25, duration: '20s' },
      { target: 50, duration: '25s' },
      { target: 75, duration: '20s' },
      { target: 10, duration: '15s' },
    ],
  },
};

export const SERVICE_REGISTRY = {
  '01-junior-expense-tracker': {
    healthPath: '/actuator/health',
    urls: {
      local: 'http://127.0.0.1:8081',
      perf: 'https://fintech-expense-tracker-perf.onrender.com',
    },
  },
  '02-mid-sde2-fintech-wallet': {
    healthPath: '/api/health',
    urls: {
      local: 'http://127.0.0.1:8082',
      perf: 'https://fintech-wallet-engine-perf.onrender.com',
    },
  },
  'fintech-ui': {
    healthPath: '/',
    urls: {
      local: 'http://127.0.0.1:5173',
      perf: 'https://fintech-console-ui-perf.onrender.com',
    },
  },
};

/**
 * Resolves target base URL, auth token, and load profile from k6 `-e` flags.
 */
export function resolveTargetConfig(serviceKey) {
  const env = (__ENV.PERF_ENV || 'local').trim().toLowerCase();
  const profile = (__ENV.PERF_PROFILE || 'smoke').trim().toLowerCase();
  const serviceMeta = SERVICE_REGISTRY[serviceKey];

  if (!PROFILES[profile]) {
    throw new Error(`Unsupported PERF_PROFILE="${profile}". Expected one of: ${Object.keys(PROFILES).join(', ')}`);
  }

  const fallbackUrl = serviceMeta?.urls?.[env];
  const rawBaseUrl = (__ENV.BASE_URL || fallbackUrl || '').trim().replace(/\/+$/, '');
  if (!rawBaseUrl) {
    throw new Error(`No BASE_URL configured for service="${serviceKey}" env="${env}"`);
  }

  return {
    env,
    profile,
    serviceKey,
    baseUrl: rawBaseUrl,
    healthPath: serviceMeta?.healthPath || '/actuator/health',
    token: (__ENV.PERF_BEARER_TOKEN || 'test-perf-token').trim(),
    profileConfig: PROFILES[profile],
  };
}

/**
 * Builds uniform k6 `options` shared by all service perf scripts.
 */
export function buildScenarioOptions(serviceKey, thresholds) {
  const cfg = resolveTargetConfig(serviceKey);
  const scenario = { ...cfg.profileConfig };
  if (cfg.env === 'perf' && scenario.rate) {
    // Keep external Render free-tier load modest to avoid proxy/workspace throttling.
    scenario.rate = Math.min(scenario.rate, 8);
    scenario.maxVUs = Math.min(scenario.maxVUs || 15, 15);
  }

  return {
    scenarios: {
      default: scenario,
    },
    setupTimeout: cfg.env === 'perf' ? '150s' : '60s',
    tags: {
      service: serviceKey,
      environment: cfg.env,
      profile: cfg.profile,
    },
    thresholds,
  };
}
