// Load test: signed-in reads plus realtime chat subscriptions, using the seeded demo users. Read-only.
// Run against a STAGING project: k6 run -e URL=... -e KEY=<publishable key> -e PASSWORD=... [-e VUS=40] load/k6.js
import http from 'k6/http';
import ws from 'k6/ws';
import { check, sleep } from 'k6';

const URL = __ENV.URL;
const KEY = __ENV.KEY;
const VUS = Number(__ENV.VUS || 40);

export const options = {
  scenarios: {
    reads: { executor: 'ramping-vus', stages: [{ duration: '30s', target: VUS }, { duration: '2m', target: VUS }, { duration: '30s', target: 0 }], exec: 'reads' },
    realtime: { executor: 'constant-vus', vus: VUS, duration: '3m', exec: 'realtime' },
  },
  thresholds: { http_req_failed: ['rate<0.01'], http_req_duration: ['p(95)<800'], checks: ['rate>0.99'] },
};

const headers = (token) => ({ headers: { apikey: KEY, Authorization: `Bearer ${token || KEY}`, 'Content-Type': 'application/json' } });

export function setup() {
  const users = [];
  for (let i = 1; i <= Math.min(VUS, 40); i++) {
    const res = http.post(`${URL}/auth/v1/token?grant_type=password`, JSON.stringify({ email: `demo_${i}@circlesync.test`, password: __ENV.PASSWORD }), headers());
    if (res.status !== 200) continue;
    const token = res.json('access_token');
    const circles = http.post(`${URL}/rest/v1/rpc/get_my_circles`, '{}', headers(token)).json();
    if (Array.isArray(circles) && circles.length) users.push({ token, circle: circles[0].id });
    sleep(0.5); // stay under the sign-in rate limit
  }
  if (!users.length) throw new Error('no demo user could sign in and has a Circle: run `npm run seed:demo` first');
  return { users };
}

export function reads({ users }) {
  const u = users[__VU % users.length];
  for (const fn of ['get_circle_home', 'get_today_prompt', 'get_memory_book']) {
    const res = http.post(`${URL}/rest/v1/rpc/${fn}`, JSON.stringify({ p_circle: u.circle }), headers(u.token));
    check(res, { [`${fn} ok`]: (r) => r.status === 200 });
  }
  check(http.get(`${URL}/rest/v1/circle_messages?circle_id=eq.${u.circle}&order=created_at.desc&limit=100`, headers(u.token)), { 'thread ok': (r) => r.status === 200 });
  sleep(3);
}

export function realtime({ users }) {
  const u = users[__VU % users.length];
  let ready = false;
  ws.connect(`${URL.replace('https', 'wss')}/realtime/v1/websocket?apikey=${KEY}&vsn=1.0.0`, {}, (socket) => {
    socket.on('open', () => {
      socket.send(JSON.stringify({ topic: `realtime:load:${u.circle}`, event: 'phx_join', ref: '1', payload: { access_token: u.token, config: { postgres_changes: [{ event: 'INSERT', schema: 'public', table: 'circle_messages', filter: `circle_id=eq.${u.circle}` }] } } }));
      socket.setInterval(() => socket.send(JSON.stringify({ topic: 'phoenix', event: 'heartbeat', ref: '2', payload: {} })), 25000);
    });
    socket.on('message', (raw) => {
      const m = JSON.parse(raw);
      if (m.event === 'system' && m.payload.status === 'ok') ready = true;
    });
    socket.setTimeout(() => socket.close(), 60000);
  });
  check(ready, { 'realtime listener ready': (v) => v });
}
