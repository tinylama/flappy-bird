# Flappy analytics Worker (spike)

Anonymous run telemetry + best-score backup in D1, with a Chart.js dashboard.

See `../worker-game/README.md` for dual-Worker setup, schema, and ID algorithm.

```bash
npm install
npm run db:migrate:local
npm run dev
```

Open `/` for the dashboard; API under `/v1/*`.
