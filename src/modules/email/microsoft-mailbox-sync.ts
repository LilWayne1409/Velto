import type { InboundEmail } from "./contract.ts";
import { MicrosoftGraphRequestError } from "./microsoft-graph.ts";
import {
  MicrosoftTokenRequestError,
  type MicrosoftTokens,
} from "./microsoft-mailbox-security.ts";

const refreshWindowMs = 120_000;

export class MicrosoftReauthorizationRequiredError extends Error {
  constructor() {
    super("Microsoft mailbox authorization must be renewed.");
    this.name = "MicrosoftReauthorizationRequiredError";
  }
}

interface MicrosoftTokenDependencies {
  now?: () => number;
  refreshAccessToken(refreshToken: string): Promise<MicrosoftTokens>;
  persistTokens(tokens: MicrosoftTokens): Promise<void>;
}

export interface MicrosoftMailboxSyncDependencies extends MicrosoftTokenDependencies {
  listInbox(accessToken: string, cursor: string | null): Promise<{
    emails: InboundEmail[];
    cursor: string;
    hasMore: boolean;
  }>;
  importEmail(
    email: InboundEmail,
    organizationId: string,
  ): Promise<{ duplicate: boolean }>;
  updateCursor(previous: string | null, cursor: string): Promise<void>;
}

function isReauthorizationFailure(error: unknown) {
  return (
    (error instanceof MicrosoftTokenRequestError &&
      [400, 401, 403].includes(error.status)) ||
    (error instanceof MicrosoftGraphRequestError &&
      [401, 403].includes(error.status))
  );
}

export async function withMicrosoftAccessToken<T>(
  storedTokens: MicrosoftTokens,
  dependencies: MicrosoftTokenDependencies,
  request: (accessToken: string) => Promise<T>,
) {
  const now = dependencies.now ?? Date.now;
  let tokens = storedTokens;
  let refreshed = false;

  async function refreshAndPersist() {
    try {
      tokens = await dependencies.refreshAccessToken(tokens.refreshToken);
    } catch (error) {
      if (isReauthorizationFailure(error)) {
        throw new MicrosoftReauthorizationRequiredError();
      }
      throw error;
    }

    await dependencies.persistTokens(tokens);
    refreshed = true;
  }

  const expiresAt = Date.parse(tokens.expiresAt);
  if (!Number.isFinite(expiresAt) || expiresAt <= now() + refreshWindowMs) {
    await refreshAndPersist();
  }

  try {
    return await request(tokens.accessToken);
  } catch (error) {
    if (
      error instanceof MicrosoftGraphRequestError &&
      error.status === 401 &&
      !refreshed
    ) {
      await refreshAndPersist();
      try {
        return await request(tokens.accessToken);
      } catch (retryError) {
        if (isReauthorizationFailure(retryError)) {
          throw new MicrosoftReauthorizationRequiredError();
        }
        throw retryError;
      }
    } else if (isReauthorizationFailure(error)) {
      throw new MicrosoftReauthorizationRequiredError();
    } else {
      throw error;
    }
  }
}

export async function syncMicrosoftMailbox(
  organizationId: string,
  storedTokens: MicrosoftTokens,
  storedCursor: string | null,
  dependencies: MicrosoftMailboxSyncDependencies,
) {
  const page = await withMicrosoftAccessToken(
    storedTokens,
    dependencies,
    (accessToken) => dependencies.listInbox(accessToken, storedCursor),
  );
  let imported = 0;
  let duplicates = 0;
  for (const email of page.emails) {
    const result = await dependencies.importEmail(email, organizationId);
    if (result.duplicate) duplicates += 1;
    else imported += 1;
  }

  await dependencies.updateCursor(storedCursor, page.cursor);
  return { imported, duplicates, checked: page.emails.length, hasMore: page.hasMore };
}
