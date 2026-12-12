import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getApiManagerContext } from "@/lib/auth/api-manager";

const createInvitationSchema = z.object({
  email: z.string().trim().email().max(254),
  displayName: z.string().trim().min(2).max(100),
});

const deleteInvitationSchema = z.object({
  invitationId: z.string().uuid(),
});

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

export async function POST(request: Request) {
  const context = await getApiManagerContext();
  if ("response" in context) return context.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Ungültige Anfrage.", 400);
  }

  const parsed = createInvitationSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError("Bitte gib einen gültigen Namen und eine E-Mail-Adresse ein.", 400);
  }

  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const { data: invitation, error } = await context.supabase
    .from("employee_invitations")
    .insert({
      organization_id: context.organizationId,
      email: parsed.data.email.toLowerCase(),
      display_name: parsed.data.displayName,
      token_hash: tokenHash,
      created_by: context.user.id,
      expires_at: expiresAt,
    })
    .select("id")
    .single();

  if (error || !invitation) {
    const errorCode = error?.code;
    console.error("Could not create employee invitation", { code: errorCode });
    return jsonError(
      errorCode === "42P01" || errorCode === "PGRST205"
        ? "Die Einladungsfunktion fehlt noch. Führe Migration 008_employee_invitations.sql aus."
        : "Die Einladung konnte nicht erstellt werden.",
      errorCode === "42P01" || errorCode === "PGRST205" ? 503 : 500,
    );
  }

  return NextResponse.json({
    id: invitation.id,
    token,
    expiresAt,
  });
}

export async function DELETE(request: Request) {
  const context = await getApiManagerContext();
  if ("response" in context) return context.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Ungültige Anfrage.", 400);
  }

  const parsed = deleteInvitationSchema.safeParse(body);
  if (!parsed.success) return jsonError("Ungültige Einladung.", 400);

  const { data, error } = await context.supabase
    .from("employee_invitations")
    .delete()
    .eq("id", parsed.data.invitationId)
    .eq("organization_id", context.organizationId)
    .is("accepted_at", null)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Could not revoke employee invitation", { code: error.code });
    return jsonError(
      error.code === "42P01" || error.code === "PGRST205"
        ? "Die Einladungsfunktion fehlt noch. Führe Migration 008_employee_invitations.sql aus."
        : "Die Einladung konnte nicht widerrufen werden.",
      error.code === "42P01" || error.code === "PGRST205" ? 503 : 500,
    );
  }
  if (!data) return jsonError("Einladung nicht gefunden oder bereits angenommen.", 404);

  return NextResponse.json({ success: true });
}
