import assert from "node:assert/strict";
import test from "node:test";
import { createClient } from "@supabase/supabase-js";
import {
  createMicrosoftAuthorizationUrl,
  createPkceChallenge,
  decryptMailboxSecret,
  encryptMailboxSecret,
  exchangeMicrosoftAuthorizationCode,
  matchesOAuthState,
  MicrosoftTokenRequestError,
  refreshMicrosoftAccessToken,
} from "./microsoft-mailbox-security.ts";
import {
  listMicrosoftInboxPage,
  MicrosoftGraphRequestError,
  MicrosoftReplySendError,
  sendMicrosoftReply,
  testMicrosoftMailboxReadAccess,
  verifyMicrosoftReplySource,
} from "./microsoft-graph.ts";
import {
  MicrosoftReauthorizationRequiredError,
  syncMicrosoftMailbox,
} from "./microsoft-mailbox-sync.ts";
import type { InboundEmail } from "./contract.ts";
import { matchesMailboxOAuthContext, selectMailboxManager } from "./mailbox-access.ts";
import { processMicrosoftMailboxQueue } from "./microsoft-mailbox-background.ts";

const config = {
  clientId: "client-id",
  clientSecret: "client-secret",
  redirectUri: "https://velto.example/api/mailbox/microsoft/callback",
};

test("mailbox access uses the selected active organization and its role", () => {
  const memberships = [
    { organization_id: "a", role: { key: "owner" } },
    { organization_id: "b", role: { key: "admin" } },
    { organization_id: "c", role: { key: "employee" } },
  ];
  assert.equal(selectMailboxManager(memberships, "b")?.organization_id, "b");
  assert.equal(selectMailboxManager(memberships, "c"), undefined);
  assert.equal(selectMailboxManager(memberships, "stale")?.organization_id, "a");
  assert.equal(selectMailboxManager([], "a"), undefined);
});

test("OAuth callback must match its initiating user and organization", () => {
  const context = { userId: "user-a", organizationId: "a" };
  assert.equal(matchesMailboxOAuthContext(context, "user-a", "a"), true);
  assert.equal(matchesMailboxOAuthContext(context, "user-b", "a"), false);
  assert.equal(matchesMailboxOAuthContext(context, "user-a", "b"), false);
  assert.equal(matchesMailboxOAuthContext(context, undefined, "a"), false);
});

test("mailbox secrets use authenticated encryption and reject tampering", () => {
  const key = Buffer.alloc(32, 7);
  const encrypted = encryptMailboxSecret("refresh-token", key);

  assert.notEqual(encrypted, "refresh-token");
  assert.equal(decryptMailboxSecret(encrypted, key), "refresh-token");

  const parts = encrypted.split(".");
  parts[2] = Buffer.alloc(16, 9).toString("base64url");
  assert.throws(() => decryptMailboxSecret(parts.join("."), key));
});

test("Microsoft authorization uses state and PKCE with least requested scopes", () => {
  const challenge = createPkceChallenge("test-verifier");
  const url = createMicrosoftAuthorizationUrl(config, "test-state", challenge);

  assert.equal(url.origin, "https://login.microsoftonline.com");
  assert.equal(url.searchParams.get("state"), "test-state");
  assert.equal(url.searchParams.get("code_challenge"), challenge);
  assert.equal(url.searchParams.get("code_challenge_method"), "S256");
  assert.equal(
    url.searchParams.get("scope"),
    "offline_access User.Read Mail.Read Mail.Send",
  );
  assert.equal(matchesOAuthState("test-state", "test-state"), true);
  assert.equal(matchesOAuthState("test-state", "other-state"), false);
});

test("authorization code exchange returns only validated token fields", async () => {
  const submittedForms: URLSearchParams[] = [];
  const fetcher: typeof fetch = async (input, init) => {
    assert.equal(String(input), "https://login.microsoftonline.com/common/oauth2/v2.0/token");
    submittedForms.push(new URLSearchParams(String(init?.body)));
    return new Response(
      JSON.stringify({
        access_token: "access",
        refresh_token: "refresh",
        expires_in: 3600,
      }),
      { status: 200 },
    );
  };

  const tokens = await exchangeMicrosoftAuthorizationCode(
    config,
    "authorization-code",
    "pkce-verifier",
    fetcher,
  );

  assert.equal(submittedForms[0].get("grant_type"), "authorization_code");
  assert.equal(submittedForms[0].get("code_verifier"), "pkce-verifier");
  assert.equal(tokens.accessToken, "access");
  assert.equal(tokens.refreshToken, "refresh");
  assert.ok(Date.parse(tokens.expiresAt) > Date.now());
});

test("refresh preserves a non-rotated refresh token and accepts token rotation", async () => {
  const responses = [
    { access_token: "access-1", refresh_token: "refresh-rotated", expires_in: 3600 },
    { access_token: "access-2", expires_in: 3600 },
  ];
  const fetcher: typeof fetch = async (_input, init) => {
    const form = new URLSearchParams(String(init?.body));
    assert.equal(form.get("grant_type"), "refresh_token");
    assert.equal(form.get("refresh_token"), "refresh-original");
    assert.equal(form.has("scope"), false);
    return new Response(JSON.stringify(responses.shift()), { status: 200 });
  };

  const rotated = await refreshMicrosoftAccessToken(
    config,
    "refresh-original",
    fetcher,
  );
  const retained = await refreshMicrosoftAccessToken(
    config,
    "refresh-original",
    fetcher,
  );

  assert.equal(rotated.refreshToken, "refresh-rotated");
  assert.equal(retained.refreshToken, "refresh-original");
});

test("OAuth errors expose only status, not provider response details", async () => {
  await assert.rejects(
    refreshMicrosoftAccessToken(config, "private-refresh-token", async () =>
      new Response(
        JSON.stringify({
          error: "invalid_grant",
          error_description: "private-refresh-token was revoked",
        }),
        { status: 400 },
      ),
    ),
    (error: unknown) => {
      assert.ok(error instanceof MicrosoftTokenRequestError);
      assert.equal(error.status, 400);
      assert.equal(error.message.includes("private-refresh-token"), false);
      return true;
    },
  );
});

const mockInboundEmail: InboundEmail = {
  providerMessageId: "mock-message",
  from: "customer@example.test",
  to: ["office@example.test"],
  cc: [],
  subject: "Test",
  receivedAt: "2026-01-02T03:04:05Z",
  references: [],
  attachments: [],
};

test("sync refreshes invalid expiry, persists rotated tokens, and imports to the selected organization", async () => {
  const persisted: string[] = [];
  const importedOrganizations: string[] = [];
  let listedWith = "";
  let lastSynced = false;

  const result = await syncMicrosoftMailbox(
    "organization-a",
    {
      accessToken: "expired-access",
      refreshToken: "old-refresh",
      expiresAt: "not-a-date",
    },
    "https://graph.microsoft.com/v1.0/me/mailFolders/inbox/messages/delta?old=1",
    {
      now: () => 0,
      refreshAccessToken: async (refreshToken) => {
        assert.equal(refreshToken, "old-refresh");
        return {
          accessToken: "new-access",
          refreshToken: "new-refresh",
          expiresAt: new Date(10_000_000).toISOString(),
        };
      },
      persistTokens: async (tokens) => {
        persisted.push(`${tokens.accessToken}:${tokens.refreshToken}`);
      },
      listInbox: async (accessToken) => {
        listedWith = accessToken;
        return { emails: [mockInboundEmail], cursor: "next", hasMore: true };
      },
      importEmail: async (_email, organizationId) => {
        importedOrganizations.push(organizationId);
        return { duplicate: false };
      },
      updateCursor: async (previous, cursor) => {
        assert.equal(previous, "https://graph.microsoft.com/v1.0/me/mailFolders/inbox/messages/delta?old=1");
        assert.equal(cursor, "next");
        lastSynced = true;
      },
    },
  );

  assert.deepEqual(persisted, ["new-access:new-refresh"]);
  assert.equal(listedWith, "new-access");
  assert.deepEqual(importedOrganizations, ["organization-a"]);
  assert.deepEqual(result, { imported: 1, duplicates: 0, checked: 1, hasMore: true });
  assert.equal(lastSynced, true);
});

test("sync retries once with a refreshed token after Graph rejects it", async () => {
  let attempts = 0;
  let persisted = false;

  const result = await syncMicrosoftMailbox(
    "organization-a",
    {
      accessToken: "rejected-access",
      refreshToken: "refresh-token",
      expiresAt: new Date(10_000_000).toISOString(),
    },
    null,
    {
      now: () => 0,
      refreshAccessToken: async () => ({
        accessToken: "refreshed-access",
        refreshToken: "rotated-refresh",
        expiresAt: new Date(20_000_000).toISOString(),
      }),
      persistTokens: async () => {
        persisted = true;
      },
      listInbox: async (accessToken) => {
        attempts += 1;
        if (attempts === 1) {
          assert.equal(accessToken, "rejected-access");
          throw new MicrosoftGraphRequestError(401);
        }
        assert.equal(accessToken, "refreshed-access");
        return { emails: [], cursor: "delta", hasMore: false };
      },
      importEmail: async () => ({ duplicate: false }),
      updateCursor: async () => {},
    },
  );

  assert.equal(attempts, 2);
  assert.equal(persisted, true);
  assert.deepEqual(result, { imported: 0, duplicates: 0, checked: 0, hasMore: false });
});

test("sync requires reconnection when Microsoft rejects the refresh grant", async () => {
  let inboxRequested = false;

  await assert.rejects(
    syncMicrosoftMailbox(
      "organization-a",
      {
        accessToken: "access",
        refreshToken: "revoked-refresh",
        expiresAt: "invalid",
      },
      null,
      {
        now: () => 0,
        refreshAccessToken: async () => {
          throw new MicrosoftTokenRequestError(400);
        },
        persistTokens: async () => {},
        listInbox: async () => {
          inboxRequested = true;
          return { emails: [], cursor: "delta", hasMore: false };
        },
        importEmail: async () => ({ duplicate: false }),
        updateCursor: async () => {},
      },
    ),
    MicrosoftReauthorizationRequiredError,
  );

  assert.equal(inboxRequested, false);
});

test("Graph inbox messages and file attachments normalize to inbound email", async () => {
  const calls: string[] = [];
  const fetcher: typeof fetch = async (input, init) => {
    const url = String(input);
    calls.push(url);
    assert.equal(new Headers(init?.headers).get("authorization"), "Bearer access");
    assert.equal(new Headers(init?.headers).get("prefer"), 'IdType="ImmutableId"');

    if (url.includes("/attachments?")) {
      return new Response(
        JSON.stringify({
          value: [
            {
              id: "attachment-id",
              name: "work.txt",
              contentType: "text/plain",
              size: 5,
              contentBytes: "aGVsbG8=",
              "@odata.type": "#microsoft.graph.fileAttachment",
            },
          ],
        }),
      );
    }

    return new Response(
      JSON.stringify({
        "@odata.deltaLink": "https://graph.microsoft.com/v1.0/me/mailFolders/inbox/messages/delta?token=1",
        value: [
          {
            id: "immutable-message-id",
            internetMessageId: "<message@example.com>",
            from: { emailAddress: { address: "customer@example.com" } },
            toRecipients: [
              { emailAddress: { address: "office@example.com" } },
            ],
            ccRecipients: [],
            subject: "Service request",
            body: { contentType: "text", content: "Please help." },
            receivedDateTime: "2026-01-02T03:04:05Z",
            hasAttachments: true,
            internetMessageHeaders: [
              { name: "in-reply-to", value: "<parent@example.com>" },
              {
                name: "references",
                value: "<first@example.com> <parent@example.com>",
              },
            ],
          },
        ],
      }),
    );
  };

  const { emails } = await listMicrosoftInboxPage("access", null, fetcher);

  assert.equal(emails.length, 1);
  assert.equal(emails[0].providerMessageId, "immutable-message-id");
  assert.equal(emails[0].from, "customer@example.com");
  assert.deepEqual(emails[0].references, [
    "<first@example.com>",
    "<parent@example.com>",
  ]);
  assert.equal(emails[0].attachments[0].byteSize, 5);
  assert.equal(calls.length, 2);
});

test("Graph message with an unsupported attachment type is rejected", async () => {
  const fetcher: typeof fetch = async (input) => {
    if (String(input).includes("/attachments?")) {
      return new Response(
        JSON.stringify({
          value: [
            {
              id: "item-id",
              name: "attached-message",
              contentType: "message/rfc822",
              size: 10,
              "@odata.type": "#microsoft.graph.itemAttachment",
            },
          ],
        }),
      );
    }
    return new Response(
      JSON.stringify({
        "@odata.deltaLink": "https://graph.microsoft.com/v1.0/me/mailFolders/inbox/messages/delta?token=1",
        value: [
          {
            id: "message-id",
            from: { emailAddress: { address: "customer@example.com" } },
            toRecipients: [
              { emailAddress: { address: "office@example.com" } },
            ],
            receivedDateTime: "2026-01-02T03:04:05Z",
            hasAttachments: true,
          },
        ],
      }),
    );
  };

  await assert.rejects(
    listMicrosoftInboxPage("access", null, fetcher),
    /unsupported attachment type/,
  );
});

test("Graph delta pagination preserves the continuation and ignores removals", async () => {
  const next = "https://graph.microsoft.com/v1.0/me/mailFolders/inbox/messages/delta?$skiptoken=next";
  const delta = "https://graph.microsoft.com/v1.0/me/mailFolders/inbox/messages/delta?$deltatoken=done";
  const urls: string[] = [];
  const fetcher: typeof fetch = async (input) => {
    urls.push(String(input));
    return new Response(JSON.stringify(urls.length === 1
      ? { value: [{ id: "removed", "@removed": { reason: "deleted" } }], "@odata.nextLink": next }
      : { value: [], "@odata.deltaLink": delta }));
  };
  const first = await listMicrosoftInboxPage("access", null, fetcher);
  const second = await listMicrosoftInboxPage("access", first.cursor, fetcher);
  assert.deepEqual(first, { emails: [], cursor: next, hasMore: true });
  assert.deepEqual(second, { emails: [], cursor: delta, hasMore: false });
  assert.equal(urls[1], next);
});

test("Graph cursors cannot redirect a mailbox token to another host", async () => {
  let fetched = false;
  await assert.rejects(listMicrosoftInboxPage("access", "https://evil.example/steal", async () => {
    fetched = true;
    return new Response();
  }), /invalid synchronization cursor/);
  assert.equal(fetched, false);
  await assert.rejects(listMicrosoftInboxPage("access", null, async () =>
    new Response(JSON.stringify({ value: [], "@odata.nextLink": "https://evil.example/steal" })),
  ), /invalid synchronization cursor/);
});

test("a failed import never advances the mailbox cursor", async () => {
  let saved = false;
  await assert.rejects(syncMicrosoftMailbox(
    "organization-a",
    { accessToken: "access", refreshToken: "refresh", expiresAt: new Date(Date.now() + 1_000_000).toISOString() },
    null,
    {
      refreshAccessToken: async () => { throw new Error("unexpected refresh"); },
      persistTokens: async () => {},
      listInbox: async () => ({ emails: [mockInboundEmail], cursor: "next", hasMore: true }),
      importEmail: async () => { throw new Error("import failed"); },
      updateCursor: async () => { saved = true; },
    },
  ), /import failed/);
  assert.equal(saved, false);
});

test("reply source and reply-to must match the email reviewed by the user", async () => {
  const message = {
    id: "graph-id",
    internetMessageId: "<original@example.test>",
    from: { emailAddress: { address: "customer@example.test" } },
    replyTo: [{ emailAddress: { address: "customer@example.test" } }],
  };
  await verifyMicrosoftReplySource("access", message.id, "CUSTOMER@example.test", message.internetMessageId,
    async () => Response.json(message));
  await assert.rejects(verifyMicrosoftReplySource("access", message.id, "customer@example.test", message.internetMessageId,
    async () => Response.json({ ...message, replyTo: [{ emailAddress: { address: "other@example.test" } }] })),
  /Antwortadresse/);
  await assert.rejects(verifyMicrosoftReplySource("access", message.id, "customer@example.test", "<wrong@example.test>",
    async () => Response.json(message)), /Antwortadresse/);
});

test("connection test checks both profile and mailbox read permission", async () => {
  const calls: string[] = [];
  const fetcher: typeof fetch = async (input) => {
    const url = String(input);
    calls.push(url);
    return url.includes("/me?")
      ? Response.json({ id: "profile", mail: "office@example.test", userPrincipalName: "office@example.test" })
      : Response.json({ value: [{ id: "message" }] });
  };
  assert.equal((await testMicrosoftMailboxReadAccess("token", fetcher)).id, "profile");
  assert.equal(calls.length, 2);
  assert.ok(calls[1].includes("mailFolders/inbox/messages"));
  await assert.rejects(testMicrosoftMailboxReadAccess("token", async (input) =>
    String(input).includes("/me?")
      ? Response.json({ id: "profile", mail: "office@example.test", userPrincipalName: "office@example.test" })
      : new Response(null, { status: 403 })),
  MicrosoftGraphRequestError);
});

test("Microsoft reply sends the exact approved body and distinguishes uncertain failures", async () => {
  await sendMicrosoftReply("token", "message-id", "Freigegebene Antwort", async (input, init) => {
    assert.equal(String(input), "https://graph.microsoft.com/v1.0/me/messages/message-id/reply");
    assert.equal(init?.method, "POST");
    assert.equal(init?.body, JSON.stringify({ comment: "Freigegebene Antwort" }));
    return new Response(null, { status: 202 });
  });
  await assert.rejects(sendMicrosoftReply("token", "message-id", "Text",
    async () => new Response(null, { status: 403 })),
  (error: unknown) => error instanceof MicrosoftReplySendError && error.confirmedFailure);
  await assert.rejects(sendMicrosoftReply("token", "message-id", "Text",
    async () => { throw new Error("timeout"); }),
  (error: unknown) => error instanceof MicrosoftReplySendError && !error.confirmedFailure);
  await assert.rejects(sendMicrosoftReply("token", "message-id", "Text",
    async () => new Response(null, { status: 503 })),
  (error: unknown) => error instanceof MicrosoftReplySendError && !error.confirmedFailure);
});

test("background worker requests only opted-in mailboxes and persists successful cursors", async () => {
    const key = Buffer.alloc(32, 3);
    const writes: Array<Record<string, unknown>> = [];
    const client = createClient("https://supabase.test", "synthetic-key", {
      auth: { persistSession: false },
      global: { fetch: async (input, init) => {
        const url = new URL(String(input));
        if (init?.method === "GET") {
          assert.equal(url.searchParams.get("auto_sync_enabled"), "eq.true");
          return Response.json([{
            id: "mailbox-a", organization_id: "org-a",
            access_token_ciphertext: encryptMailboxSecret("access", key),
            refresh_token_ciphertext: encryptMailboxSecret("refresh", key),
            token_expires_at: new Date(Date.now() + 1_000_000).toISOString(),
            microsoft_sync_cursor: null,
          }]);
        }
        assert.equal(init?.method, "PATCH");
        assert.equal(url.searchParams.get("organization_id"), "eq.org-a");
        assert.equal(url.searchParams.get("auto_sync_enabled"), "eq.true");
        writes.push(JSON.parse(String(init?.body)));
        return Response.json({ id: "mailbox-a" });
      } },
    });
    const cursor = "https://graph.microsoft.com/v1.0/me/mailFolders/inbox/messages/delta?token=done";
    const result = await processMicrosoftMailboxQueue(client, config, key,
      async () => Response.json({ value: [], "@odata.deltaLink": cursor }));
    assert.deepEqual(result, { processed: 1, failed: 0 });
    assert.equal(writes[0].microsoft_sync_cursor, cursor);
    assert.equal(writes[0].last_sync_error, null);
});

test("background worker records access failures without storing provider error text", async () => {
    const key = Buffer.alloc(32, 4);
    let recorded: Record<string, unknown> | undefined;
    const client = createClient("https://supabase.test", "synthetic-key", {
      auth: { persistSession: false },
      global: { fetch: async (_input, init) => {
        if (init?.method === "GET") return Response.json([{
          id: "mailbox-a", organization_id: "org-a",
          access_token_ciphertext: encryptMailboxSecret("access", key),
          refresh_token_ciphertext: encryptMailboxSecret("refresh", key),
          token_expires_at: new Date(Date.now() + 1_000_000).toISOString(),
          microsoft_sync_cursor: null,
        }]);
        recorded = JSON.parse(String(init?.body));
        return new Response(null, { status: 204 });
      } },
    });
    const result = await processMicrosoftMailboxQueue(client, config, key,
      async () => new Response("sensitive provider details", { status: 403 }));
    assert.deepEqual(result, { processed: 0, failed: 1 });
    assert.deepEqual(recorded, { last_sync_error: "reauthorization_required" });
});
