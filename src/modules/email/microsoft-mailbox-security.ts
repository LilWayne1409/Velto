import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import { z } from "zod";

const microsoftTokenEndpoint =
  "https://login.microsoftonline.com/common/oauth2/v2.0/token";
const microsoftAuthorizeEndpoint =
  "https://login.microsoftonline.com/common/oauth2/v2.0/authorize";
const microsoftScopes = ["offline_access", "User.Read", "Mail.Read", "Mail.Send"];

const tokenResponseSchema = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().min(1).optional(),
  expires_in: z.number().int().positive(),
});

export class MicrosoftTokenRequestError extends Error {
  readonly status: number;

  constructor(status: number) {
    super(`Microsoft token request failed (${status}).`);
    this.name = "MicrosoftTokenRequestError";
    this.status = status;
  }
}

export interface MicrosoftOAuthConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

export interface MicrosoftTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: string;
}

export function getMicrosoftOAuthConfig():
  | MicrosoftOAuthConfig
  | null {
  const { MICROSOFT_CLIENT_ID, MICROSOFT_CLIENT_SECRET, MICROSOFT_REDIRECT_URI } =
    process.env;
  if (!MICROSOFT_CLIENT_ID || !MICROSOFT_CLIENT_SECRET || !MICROSOFT_REDIRECT_URI) {
    return null;
  }

  let redirectUrl: URL;
  try {
    redirectUrl = new URL(MICROSOFT_REDIRECT_URI);
  } catch {
    return null;
  }

  const isLoopback =
    redirectUrl.hostname === "localhost" ||
    redirectUrl.hostname === "127.0.0.1" ||
    redirectUrl.hostname === "[::1]";
  if (
    (redirectUrl.protocol !== "https:" &&
      !(isLoopback && redirectUrl.protocol === "http:")) ||
    redirectUrl.pathname !== "/api/mailbox/microsoft/callback" ||
    redirectUrl.search ||
    redirectUrl.hash ||
    redirectUrl.username ||
    redirectUrl.password
  ) {
    return null;
  }

  return {
    clientId: MICROSOFT_CLIENT_ID,
    clientSecret: MICROSOFT_CLIENT_SECRET,
    redirectUri: redirectUrl.toString(),
  };
}

export function getMailboxTokenEncryptionKey() {
  const encoded = process.env.MAILBOX_TOKEN_ENCRYPTION_KEY;
  if (!encoded || !/^[A-Za-z0-9+/]{43}=$/.test(encoded)) {
    throw new Error("Mailbox token encryption key is not configured correctly.");
  }

  const key = Buffer.from(encoded, "base64");
  if (key.byteLength !== 32 || key.toString("base64") !== encoded) {
    throw new Error("Mailbox token encryption key must encode exactly 32 bytes.");
  }
  return key;
}

export function isMicrosoftMailboxConfigured() {
  if (
    !getMicrosoftOAuthConfig() ||
    !process.env.SUPABASE_SERVICE_ROLE_KEY ||
    !process.env.NEXT_PUBLIC_SUPABASE_URL
  ) {
    return false;
  }
  const encoded = process.env.MAILBOX_TOKEN_ENCRYPTION_KEY;
  if (!encoded || !/^[A-Za-z0-9+/]{43}=$/.test(encoded)) return false;
  const key = Buffer.from(encoded, "base64");
  return key.byteLength === 32 && key.toString("base64") === encoded;
}

export function createOAuthState() {
  return randomBytes(32).toString("base64url");
}

export function createPkceVerifier() {
  return randomBytes(32).toString("base64url");
}

export function createPkceChallenge(verifier: string) {
  return createHash("sha256").update(verifier).digest("base64url");
}

export function createMicrosoftAuthorizationUrl(
  config: MicrosoftOAuthConfig,
  state: string,
  codeChallenge: string,
) {
  const url = new URL(microsoftAuthorizeEndpoint);
  url.searchParams.set("client_id", config.clientId);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("redirect_uri", config.redirectUri);
  url.searchParams.set("response_mode", "query");
  url.searchParams.set("scope", microsoftScopes.join(" "));
  url.searchParams.set("state", state);
  url.searchParams.set("code_challenge", codeChallenge);
  url.searchParams.set("code_challenge_method", "S256");
  return url;
}

function isValidState(state: string, cookieState: string) {
  const stateBytes = Buffer.from(state);
  const cookieBytes = Buffer.from(cookieState);
  return (
    stateBytes.byteLength === cookieBytes.byteLength &&
    timingSafeEqual(stateBytes, cookieBytes)
  );
}

export function matchesOAuthState(state: string, cookieState: string) {
  return state.length > 0 && cookieState.length > 0 && isValidState(state, cookieState);
}

async function requestMicrosoftTokens(
  config: MicrosoftOAuthConfig,
  body: URLSearchParams,
  fetcher: typeof fetch,
  fallbackRefreshToken?: string,
): Promise<MicrosoftTokens> {
  body.set("client_id", config.clientId);
  body.set("client_secret", config.clientSecret);
  body.set("redirect_uri", config.redirectUri);

  const response = await fetcher(microsoftTokenEndpoint, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  if (!response.ok) {
    throw new MicrosoftTokenRequestError(response.status);
  }

  const parsed = tokenResponseSchema.safeParse(await response.json());
  const refreshToken =
    parsed.success
      ? parsed.data.refresh_token ?? fallbackRefreshToken
      : undefined;
  if (!parsed.success || !refreshToken) {
    throw new Error("Microsoft returned an invalid token response.");
  }

  return {
    accessToken: parsed.data.access_token,
    refreshToken,
    expiresAt: new Date(Date.now() + parsed.data.expires_in * 1000).toISOString(),
  };
}

export function exchangeMicrosoftAuthorizationCode(
  config: MicrosoftOAuthConfig,
  code: string,
  codeVerifier: string,
  fetcher: typeof fetch = fetch,
) {
  return requestMicrosoftTokens(
    config,
    new URLSearchParams({
      grant_type: "authorization_code",
      code,
      code_verifier: codeVerifier,
      scope: microsoftScopes.join(" "),
    }),
    fetcher,
  );
}

export function refreshMicrosoftAccessToken(
  config: MicrosoftOAuthConfig,
  refreshToken: string,
  fetcher: typeof fetch = fetch,
) {
  return requestMicrosoftTokens(
    config,
    new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: refreshToken,
    }),
    fetcher,
    refreshToken,
  );
}

export function encryptMailboxSecret(value: string, key = getMailboxTokenEncryptionKey()) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([
    cipher.update(value, "utf8"),
    cipher.final(),
  ]);
  return [
    "v1",
    iv.toString("base64url"),
    cipher.getAuthTag().toString("base64url"),
    ciphertext.toString("base64url"),
  ].join(".");
}

export function decryptMailboxSecret(value: string, key = getMailboxTokenEncryptionKey()) {
  const [version, encodedIv, encodedTag, encodedCiphertext, extra] =
    value.split(".");
  if (
    version !== "v1" ||
    !encodedIv ||
    !encodedTag ||
    !encodedCiphertext ||
    extra
  ) {
    throw new Error("Stored mailbox token has an invalid format.");
  }

  const iv = Buffer.from(encodedIv, "base64url");
  const tag = Buffer.from(encodedTag, "base64url");
  const ciphertext = Buffer.from(encodedCiphertext, "base64url");
  if (iv.byteLength !== 12 || tag.byteLength !== 16 || ciphertext.length === 0) {
    throw new Error("Stored mailbox token has invalid encrypted data.");
  }

  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]).toString("utf8");
}
