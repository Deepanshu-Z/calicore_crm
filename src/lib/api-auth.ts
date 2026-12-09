import { NextResponse } from "next/server";
import { getSessionUser, type SessionPayload } from "@/lib/auth";

type AuthResult =
  | { session: SessionPayload; error: null }
  | { session: null; error: NextResponse };

/** Resolves the signed-in user or returns a 401 response. */
export async function requireSession(): Promise<AuthResult> {
  const session = await getSessionUser();
  if (!session) {
    return {
      session: null,
      error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }
  return { session, error: null };
}

/** Resolves the signed-in admin or returns a 401/403 response. */
export async function requireAdmin(): Promise<AuthResult> {
  const result = await requireSession();
  if (result.error) return result;
  if (result.session.role !== "admin") {
    return {
      session: null,
      error: NextResponse.json(
        { error: "Only admins can access this section." },
        { status: 403 }
      ),
    };
  }
  return result;
}

export function validationError(message: string | undefined) {
  return NextResponse.json(
    { error: message ?? "Validation failed" },
    { status: 400 }
  );
}

export function serverError(context: string, error: unknown, message: string) {
  console.error(`${context} error:`, error);
  return NextResponse.json({ error: message }, { status: 500 });
}
