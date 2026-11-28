import { getDashboard, performAction } from "../../../db/repository";
import { getSessionUser } from "../../../db/auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const user = await getSessionUser(request);
    if (!user) return Response.json({ error: "Sign in required." }, { status: 401 });
    return Response.json(await getDashboard(user), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Could not load dashboard" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getSessionUser(request);
    if (!user) return Response.json({ error: "Sign in required." }, { status: 401 });
    const payload = (await request.json()) as Record<string, unknown>;
    const result = await performAction(payload, user);
    return Response.json({ ok: true, ...result });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Could not save change" }, { status: 400 });
  }
}
