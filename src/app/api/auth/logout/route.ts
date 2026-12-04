import { SESSION_COOKIE } from "@/lib/auth/site-session";
import { hasSiteOrigin, jsonError } from "@/lib/server/site-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!hasSiteOrigin(request)) {
    return jsonError(403, "invalid_origin", "Invalid request origin.");
  }
  const response = Response.json({ required: true, authenticated: false }, { headers: { "cache-control": "no-store" } });
  response.headers.append("set-cookie", `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
  return response;
}
