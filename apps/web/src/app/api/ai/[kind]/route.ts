import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ACCESS_COOKIE, API_URL } from "@/lib/config";

const ROUTES: Record<string, { method: "GET" | "POST"; path: string }> = {
  status: { method: "GET", path: "/ai/status" },
  drafts: { method: "POST", path: "/ai/question-drafts" },
  remark: { method: "POST", path: "/ai/report-remark" },
  doubt: { method: "POST", path: "/ai/doubt" },
};

const json = (status: number, code: string, message: string) =>
  NextResponse.json({ error: { code, message } }, { status, headers: { "cache-control": "no-store" } });

async function handle(method: "GET" | "POST", req: Request, ctx: { params: Promise<{ kind: string }> }) {
  const { kind } = await ctx.params;
  const route = ROUTES[kind];
  if (!route || route.method !== method) return json(404, "not_found", "Not found");

  const token = (await cookies()).get(ACCESS_COOKIE)?.value;
  if (!token) return json(401, "unauthorized", "Sign in required");

  const body = method === "POST" ? await req.text() : undefined;
  if (body && body.length > 30_000) return json(400, "bad_request", "That request is too large.");

  const headers: Record<string, string> = { authorization: `Bearer ${token}` };
  if (body) headers["content-type"] = "application/json";

  let res: Response;
  try {
    res = await fetch(`${API_URL}${route.path}`, { method, headers, body: body || undefined, cache: "no-store" });
  } catch {
    return json(502, "api_unreachable", "Can't reach the server");
  }
  return new NextResponse(await res.text(), {
    status: res.status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

export const GET = (req: Request, ctx: { params: Promise<{ kind: string }> }) => handle("GET", req, ctx);
export const POST = (req: Request, ctx: { params: Promise<{ kind: string }> }) => handle("POST", req, ctx);
