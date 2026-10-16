import { getDashboard, performAction } from "../../../db/repository";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return Response.json(await getDashboard(), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Could not load dashboard" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const payload = (await request.json()) as Record<string, unknown>;
    await performAction(payload);
    return Response.json({ ok: true });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Could not save change" }, { status: 400 });
  }
}
