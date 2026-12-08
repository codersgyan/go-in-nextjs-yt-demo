import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export function proxy(request: NextRequest) {
  // Clone the incoming request headers and add a dummy header
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-dummy-header", "hello-from-proxy");

  return NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });
}
