import { registerUser, sessionCookie } from "../../../../db/auth";

export async function POST(request: Request) {
  try {
    const payload = (await request.json()) as { name?: string; email?: string; password?: string };
    const result = await registerUser(payload.name ?? "", payload.email ?? "", payload.password ?? "");
    return Response.json({ user: result.user }, {
      status: 201,
      headers: { "Set-Cookie": sessionCookie(result.token, request) },
    });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Could not create account." }, { status: 400 });
  }
}
