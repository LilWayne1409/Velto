import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMailboxManagerContext } from "@/modules/email/microsoft-mailbox-auth";
import { matchesMailboxOAuthContext } from "@/modules/email/mailbox-access";
import { getMicrosoftMailboxProfile } from "@/modules/email/microsoft-graph";
import {
  encryptMailboxSecret,
  exchangeMicrosoftAuthorizationCode,
  getMailboxTokenEncryptionKey,
  getMicrosoftOAuthConfig,
  isMicrosoftMailboxConfigured,
  matchesOAuthState,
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

export async function GET(request: Request) {
  const url = new URL(request.url);
  const cookieStore = await cookies();
  const stateCookie = cookieStore.get("velto-ms-oauth-state")?.value;
  const verifier = cookieStore.get("velto-ms-oauth-verifier")?.value;
  const initiatingUser = cookieStore.get("velto-ms-oauth-user")?.value;
  const initiatingOrganization = cookieStore.get("velto-ms-oauth-organization")?.value;
  const state = url.searchParams.get("state") ?? "";
  const validState =
    Boolean(stateCookie && verifier) &&
    matchesOAuthState(state, stateCookie ?? "");
  cookieStore.set("velto-ms-oauth-state", "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/mailbox/microsoft/callback",
    maxAge: 0,
  });
  cookieStore.set("velto-ms-oauth-verifier", "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/mailbox/microsoft/callback",
    maxAge: 0,
  });
  for (const name of ["velto-ms-oauth-user", "velto-ms-oauth-organization"]) {
    cookieStore.set(name, "", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/api/mailbox/microsoft/callback",
      maxAge: 0,
    });
  }
  if (!validState) return settingsRedirect("state_error");
  if (url.searchParams.get("error")) {
    return settingsRedirect("consent_denied");
  }

  const context = await getMailboxManagerContext();
  if (!context.authorized) {
    return settingsRedirect(
      context.status === 401 ? "login" : "forbidden",
    );
  }
  if (!matchesMailboxOAuthContext(context, initiatingUser, initiatingOrganization)) {
    return settingsRedirect("state_error");
  }
  if (!isMicrosoftMailboxConfigured()) {
    return settingsRedirect("configuration");
  }

  const code = url.searchParams.get("code");
  if (!verifier || !code) {
    return settingsRedirect("state_error");
  }

  const config = getMicrosoftOAuthConfig();
  if (!config) return settingsRedirect("configuration");

  try {
    const tokens = await exchangeMicrosoftAuthorizationCode(
      config,
      code,
      verifier,
    );
    const profile = await getMicrosoftMailboxProfile(tokens.accessToken);
    const admin = createAdminClient();
    const { error } = await admin.from("email_mailboxes").upsert(
      {
        organization_id: context.organizationId,
        provider: "microsoft_graph",
        provider_user_id: profile.id,
        mailbox_email: profile.email,
        access_token_ciphertext: encryptMailboxSecret(
          tokens.accessToken,
          getMailboxTokenEncryptionKey(),
        ),
        refresh_token_ciphertext: encryptMailboxSecret(
          tokens.refreshToken,
          getMailboxTokenEncryptionKey(),
        ),
        token_expires_at: tokens.expiresAt,
        created_by: context.userId,
        microsoft_sync_cursor: null,
        last_synced_at: null,
        auto_sync_enabled: false,
        last_sync_error: null,
        disconnected_at: null,
      },
      { onConflict: "organization_id,provider,provider_user_id" },
    );

    if (error) {
      console.error("Could not save Microsoft mailbox connection", {
        code: error.code,
      });
      return settingsRedirect("database_error");
    }

    return settingsRedirect("connected");
  } catch (error) {
    console.error("Microsoft mailbox authorization failed", {
      error: error instanceof Error ? error.name : "UnknownError",
    });
    return settingsRedirect("oauth_error");
  }
}
