package route

import (
	"encoding/json"
	"net/http"
	"strconv"
)

// CPU-bound work: count primes below n using trial division.
// Same algorithm as app/api/cpu-ts/route.ts.
func countPrimes(n int) int {
	count := 0
	for i := 2; i < n; i++ {
		isPrime := true
		for j := 2; j*j <= i; j++ {
			if i%j == 0 {
				isPrime = false
				break
			}
		}
		if isPrime {
			count++
		}
	}
	return count
}

func GET(w http.ResponseWriter, r *http.Request) {
	n, err := strconv.Atoi(r.URL.Query().Get("n"))
	if err != nil {
		n = 100000
	}
	primes := countPrimes(n)
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]any{"runtime": "go", "n": n, "primes": primes})
}
