import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getMailboxManagerContext } from "@/modules/email/microsoft-mailbox-auth";
import {
  createMicrosoftAuthorizationUrl,
  createOAuthState,
  createPkceChallenge,
  createPkceVerifier,
  getMicrosoftOAuthConfig,
  isMicrosoftMailboxConfigured,
} from "@/modules/email/microsoft-mailbox-security";

function settingsRedirect(status: string) {
  return new NextResponse(null, {
    status: 303,
    headers: {
      Location: `/settings?mailbox=${encodeURIComponent(status)}`,
      "Cache-Control": "no-store",
    },
  });
}

export async function GET() {
  const context = await getMailboxManagerContext();
  if (!context.authorized) {
    return settingsRedirect(
      context.status === 401 ? "login" : "forbidden",
    );
  }
  if (!isMicrosoftMailboxConfigured()) {
    return settingsRedirect("configuration");
  }

  const config = getMicrosoftOAuthConfig();
  if (!config) return settingsRedirect("configuration");

  const state = createOAuthState();
  const verifier = createPkceVerifier();
  const cookieStore = await cookies();
  const cookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/api/mailbox/microsoft/callback",
    maxAge: 600,
  };
  cookieStore.set("velto-ms-oauth-state", state, cookieOptions);
  cookieStore.set("velto-ms-oauth-verifier", verifier, cookieOptions);
  cookieStore.set("velto-ms-oauth-user", context.userId, cookieOptions);
  cookieStore.set("velto-ms-oauth-organization", context.organizationId, cookieOptions);

  const response = NextResponse.redirect(
    createMicrosoftAuthorizationUrl(
      config,
      state,
      createPkceChallenge(verifier),
    ),
  );
  response.headers.set("Cache-Control", "no-store");
  return response;
}
