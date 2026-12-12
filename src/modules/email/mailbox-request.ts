import { z } from "zod";

export async function readMailboxId(request: Request) {
  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return null;
  }
  const parsed = z.object({ mailboxId: z.string().uuid() }).strict().safeParse(input);
  return parsed.success ? parsed.data.mailboxId : null;
}
