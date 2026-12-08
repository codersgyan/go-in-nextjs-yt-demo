# Benchmark: Next.js route.ts vs route.go vs route.go + Switchyard

Three setups, same CPU work (count primes below `n` by trial division):

| # | Setup | Route | Server command |
|---|-------|-------|----------------|
| 1 | Pure Next.js | `app/api/cpu-ts/route.ts` | `npm run start:node` |
| 2 | Go route, no new server (Node passes requests to the Go process) | `app/api/cpu-go/route.go` | `npm run start:node` |
| 3 | Go route through Switchyard (Go proxy sends requests straight to Go) | `app/api/cpu-go/route.go` | `npm run start:switchyard` |

## Step-by-step (for recording)

### 0. Prerequisites
- Node.js and Go 1.24+ on `PATH` (`go version`).
- `next` with `experimental.goRoutes: true` in `next.config.ts`.

### 1. Get the Switchyard binary (one-time)
The npm package for `next@16.5.0` does not include it, so build it from the matching Next.js tag:

```bash
git clone --depth 1 --branch v16.5.0 --filter=blob:none --sparse \
  https://github.com/vercel/next.js.git /tmp/nextjs-src
cd /tmp/nextjs-src && git sparse-checkout set packages/next/src/server/switchyard
cd packages/next/src/server/switchyard && go build -o switchyard .
cd - && mkdir -p bin && cp /tmp/nextjs-src/packages/next/src/server/switchyard/switchyard bin/switchyard
```

`npm run start:switchyard` points Next at it via `__NEXT_EXPERIMENTAL_SWITCHYARD_BINARY=./bin/switchyard`.

### 2. Show the two routes
Open `app/api/cpu-ts/route.ts` and `app/api/cpu-go/route.go` side by side: same algorithm, same `?n=` query param.

### 3. Install autocannon and build
```bash
npm i -D autocannon
npm run build
```
The build output lists both `/api/cpu-ts` and `/api/cpu-go`.

### 4. Setups 1 and 2: plain `next start`
Terminal A:
```bash
npm run start:node
```
Terminal B, check that both return the same answer (9592 primes):
```bash
curl "localhost:3000/api/cpu-ts?n=100000"
curl "localhost:3000/api/cpu-go?n=100000"
```
Benchmark (5s warm-up, then 20s with 50 connections):
```bash
bench/bench.sh 1-node-route-ts "http://localhost:3000/api/cpu-ts?n=100000"
bench/bench.sh 2-node-route-go "http://localhost:3000/api/cpu-go?n=100000"
```
Stop the server (Ctrl+C in Terminal A).

### 5. Setup 3: Switchyard
Terminal A:
```bash
npm run start:switchyard
# optional, shows the route table and Go worker:
# DEBUG=next:switchyard npm run start:switchyard
```
Terminal B:
```bash
bench/bench.sh 3-switchyard-route-go "http://localhost:3000/api/cpu-go?n=100000"
```

### 6. (Recommended) Light workload, to show what Switchyard itself changes
With heavy CPU work, the computation is the bottleneck, so the proxy hop doesn't matter. Use `n=100` to measure mostly request overhead. Run each of these on both servers:
```bash
bench/bench.sh light-route-go "http://localhost:3000/api/cpu-go?n=100"
bench/bench.sh light-route-ts "http://localhost:3000/api/cpu-ts?n=100"
```

Raw autocannon JSON is saved in `bench/results/`. Override load with `CONNECTIONS=100 DURATION=30 bench/bench.sh ...`.

## Results (Apple M2 Pro, 10 cores, Node 24, Go 1.26, next 16.5.0)

### Heavy CPU (`n=100000`), 50 connections, 20s
| Setup | req/s | avg latency | p99 |
|-------|------:|------------:|----:|
| 1. route.ts (Node) | 183 | 271 ms | 500 ms |
| 2. route.go via Node | 1,862 | 26 ms | 133 ms |
| 3. route.go via Switchyard | 1,867 | 26 ms | 133 ms |
| (bonus) route.ts via Switchyard | 204 | 243 ms | 495 ms |

### Light work (`n=100`), 50 connections, 20s
| Setup | req/s | avg latency | p99 |
|-------|------:|------------:|----:|
| route.ts via Node | 6,767 | 6.9 ms | 17 ms |
| route.ts via Switchyard | 5,702 | 8.3 ms | 16 ms |
| route.go via Node | 11,727 | 3.8 ms | 11 ms |
| route.go via Switchyard | 24,542 | 1.5 ms | 6 ms |

### With a `proxy.ts` (light work, `n=100`)
Pass-through proxy used for the test (create `proxy.ts` next to `app/`, then `npm run build`):
```ts
import { NextResponse } from "next/server";
export function proxy() {
  const res = NextResponse.next();
  res.headers.set("x-proxy", "ts");
  return res;
}
```
With Switchyard, `DEBUG=next:switchyard npm run start:switchyard` logs
`route table: every request goes to Node (proxy)`, and `curl -i` shows `X-Proxy: ts` on Go responses.

| Setup | req/s | avg latency | p99 |
|-------|------:|------------:|----:|
| route.go, plain Node + proxy.ts | 7,262 | 6.4 ms | 11 ms |
| route.go, Switchyard + proxy.ts | 6,765 | 6.9 ms | 13 ms |
| route.ts, plain Node + proxy.ts | 4,704 | 10.1 ms | 20 ms |
| route.ts, Switchyard + proxy.ts | 4,058 | 11.8 ms | 24 ms |

With a proxy, Switchyard turns off direct routing. Every request goes Switchyard → Node (proxy.ts) → Go, which is about 7–14% slower than without the flag.

## Takeaways
- **CPU-heavy work: Go is about 10x faster than route.ts.** Part of that is the language, and a big part is that Go uses all CPU cores while one `next start` Node process runs the JS on a single thread.
- **Switchyard doesn't speed up CPU-heavy routes.** When the computation is the bottleneck, skipping Node saves nothing measurable (1,862 vs 1,867 req/s).
- **Switchyard doubles throughput for light Go routes** (11.7k to 24.5k req/s, p99 11 ms to 6 ms), because requests no longer pass through Node.
- **JS routes get about 15% slower behind Switchyard** (light work), because they now go through one extra proxy hop.

## Fairness notes
- Run the load generator and the server on the same machine, and close other heavy apps.
- Always warm up first: the first Go request starts the worker process (about 0.7 s), and V8 needs time to optimize the JS.
- Numbers vary between runs. Run each test 2 or 3 times and show the median.
