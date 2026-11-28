import { getSessionUser } from "../../../../db/auth";

export async function GET(request: Request) {
  try {
    return Response.json({ user: await getSessionUser(request) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Could not read session." }, { status: 500 });
  }
}
