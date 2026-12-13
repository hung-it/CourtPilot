import http from 'k6/http';
import { scenario } from 'k6/execution';
import { Counter } from 'k6/metrics';

const fixture = JSON.parse(open('/fixture.json'));
const counts = Object.fromEntries(
  ['accepted', 'conflicts', 'replayed', 'unexpected', 'completed'].map(name => [name, new Counter(name)]),
);
const base = 'http://backend:8080/api';

export const options = {
  scenarios: {
    workload: {
      executor: 'shared-iterations',
      vus: fixture.clients,
      iterations: fixture.requests.length,
      maxDuration: '90s',
    },
  },
  summaryTrendStats: ['med', 'p(95)', 'p(99)'],
  thresholds: { unexpected: ['count==0'], completed: [`count==${fixture.requests.length}`] },
};

export default function () {
  const request = fixture.requests[scenario.iterationInTest];
  const headers = { 'Content-Type': 'application/json' };
  if (fixture.token) headers.Authorization = `Bearer ${fixture.token}`;
  const response = http.request(request.method, base + request.path,
    request.body ? JSON.stringify(request.body) : null, { headers, redirects: 0, timeout: '35s' });

  let outcome = 'unexpected';
  if (fixture.kind === 'ipn') {
    const code = response.status === 200 && response.json('RspCode');
    if (code === '00') outcome = 'accepted';
    if (code === '02') outcome = 'replayed';
  } else if (fixture.kind === 'stock' && response.status === 400
      && response.json('message') === 'Kho không đủ số lượng') {
    outcome = 'conflicts';
  } else if (fixture.kind === 'booking' && response.status === 409) {
    outcome = 'conflicts';
  } else if (response.status === request.expected && response.json('success') === true) {
    outcome = 'accepted';
  }
  if (outcome === 'unexpected') console.warn(`${fixture.kind}: unexpected HTTP ${response.status}`);
  for (const name of Object.keys(counts)) counts[name].add(name === outcome || name === 'completed' ? 1 : 0);
}

export function handleSummary({ metrics }) {
  return {
    stdout: JSON.stringify({
      p50_ms: metrics.http_req_duration.values.med,
      p95_ms: metrics.http_req_duration.values['p(95)'],
      p99_ms: metrics.http_req_duration.values['p(99)'],
      rps: metrics.http_reqs.values.rate,
      ...Object.fromEntries(Object.keys(counts).map(name => [name, metrics[name].values.count])),
    }) + '\n',
  };
}
