import { NextResponse } from "next/server";
import { requireAdmin, serverError } from "@/lib/api-auth";
import { getEmployeeSensitive } from "@/lib/finance";
import { EncryptionKeyMissingError } from "@/lib/crypto";

/** Returns decrypted Aadhaar & bank details. Admin only, never cached. */
export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { session, error } = await requireAdmin();
  if (error) return error;

  try {
    const { id } = await context.params;
    const data = await getEmployeeSensitive(id);
    if (!data) return NextResponse.json({ error: "Employee not found" }, { status: 404 });
    console.info(`[audit] ${session.email} viewed sensitive details of employee ${id}`);
    return NextResponse.json(data, {
      headers: { "Cache-Control": "no-store, max-age=0", Pragma: "no-cache" },
    });
  } catch (err) {
    if (err instanceof EncryptionKeyMissingError) {
      return NextResponse.json({ error: err.message }, { status: 500 });
    }
    return serverError("GET /api/staff/[id]/sensitive", err, "Could not decrypt employee details");
  }
}
