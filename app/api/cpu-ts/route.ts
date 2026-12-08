import type { NextRequest } from "next/server";

// CPU-bound work: count primes below n using trial division.
// Same algorithm as app/api/cpu-go/route.go.
function countPrimes(n: number): number {
  let count = 0;
  for (let i = 2; i < n; i++) {
    let isPrime = true;
    for (let j = 2; j * j <= i; j++) {
      if (i % j === 0) {
        isPrime = false;
        break;
      }
    }
    if (isPrime) count++;
  }
  return count;
}

export async function GET(request: NextRequest) {
  const n = Number(request.nextUrl.searchParams.get("n") ?? 100000);
  const primes = countPrimes(n);
  return Response.json({ runtime: "node", n, primes });
}
