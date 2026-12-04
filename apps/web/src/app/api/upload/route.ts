import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ACCESS_COOKIE, API_URL } from "@/lib/config";

export const runtime = "nodejs";

const MAX_BYTES = Number(process.env.MAX_UPLOAD_MB ?? 100) * 1024 * 1024;

const json = (status: number, code: string, message: string) =>
  NextResponse.json({ error: { code, message } }, { status, headers: { "cache-control": "no-store" } });

/**
 * Streams an upload to the API without buffering it. This path is left out of the middleware so large
 * bodies aren't cloned there, which means it checks the login itself.
 */
export async function POST(req: Request) {
  const token = (await cookies()).get(ACCESS_COOKIE)?.value;
  if (!token) return json(401, "unauthorized", "Sign in required");

  const type = req.headers.get("content-type") ?? "";
  if (!type.startsWith("multipart/form-data")) return json(400, "bad_request", "Send the file as a form upload.");
  const length = Number(req.headers.get("content-length") ?? 0);
  if (length > MAX_BYTES + 1_000_000) return json(413, "file_too_large", `That file is larger than ${Math.round(MAX_BYTES / 1048576)} MB.`);

  let res: Response;
  try {
    res = await fetch(`${API_URL}/files`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": type },
      body: req.body,
      duplex: "half",
      cache: "no-store",
    } as RequestInit & { duplex: "half" });
  } catch {
    return json(502, "api_unreachable", "Can't reach the server");
  }
  return new NextResponse(await res.text(), {
    status: res.status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}
