import { clearSessionCookie, deleteSession } from "../../../../db/auth";

export async function POST(request: Request) {
  try {
    await deleteSession(request);
  } catch {
    // Always clear the browser cookie even if the stored session is already gone.
  }
  return Response.json({ ok: true }, { headers: { "Set-Cookie": clearSessionCookie(request) } });
}
