import { NextResponse } from "next/server";

// Passing through the middleware refreshes an expiring session, so the uploader calls this before retrying.
export function GET() {
  return NextResponse.json({ ok: true }, { headers: { "cache-control": "no-store" } });
}
