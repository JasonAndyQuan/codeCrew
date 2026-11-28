import { loginUser, sessionCookie } from "../../../../db/auth";

export async function POST(request: Request) {
  try {
    const payload = (await request.json()) as { email?: string; password?: string };
    const result = await loginUser(payload.email ?? "", payload.password ?? "");
    return Response.json({ user: result.user }, {
      headers: { "Set-Cookie": sessionCookie(result.token, request) },
    });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Could not sign in." }, { status: 401 });
  }
}
