# Load testing

## Matching (CPU)

`npm run bench:matching`, measured on the development PC on 2026-12-16:

| Waiting pool | Circles | Time |
|---|---|---|
| 60 | 9 | 0.04 s |
| 200 | 33 | 0.18 s |
| 500 | 83 | 0.73 s |
| 1000 | 166 | 2.69 s |

Matching runs on the staff device from Admin → Matching, so expect it to be several times slower on a phone. Above roughly 500 waiting people in one city, use `npm run match:run` instead.

## API and realtime (k6)

`k6.js` signs in demo users, loads Circle Home, Today, the Memory Book and the chat, and holds realtime subscriptions. It is read-only.

**Not run yet:** k6 was not installed, and the only project available was the working one. Run it against a staging project seeded with `npm run seed:demo`:

```bash
k6 run -e URL=https://<ref>.supabase.co -e KEY=<publishable key> -e PASSWORD=Demo-Pass-123! -e VUS=40 load/k6.js
```

Pass marks are in `options.thresholds`. Also watch realtime connection limits and database CPU in the dashboard.
