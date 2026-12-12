export type ReplyApproval = {
  status: "draft" | "approved";
  approvedBy: string | null;
  approvedAt: string | null;
};

export type OutboundEmailMessage = {
  to: string;
  subject: string;
  text: string;
  inReplyTo: string | null;
};

export interface OutboundEmailProvider {
  readonly id: string;
  send(message: OutboundEmailMessage): Promise<{ providerMessageId: string | null }>;
}

export async function sendApprovedReply(
  approval: ReplyApproval,
  provider: OutboundEmailProvider,
  message: OutboundEmailMessage,
) {
  if (
    approval.status !== "approved" ||
    !approval.approvedBy ||
    !approval.approvedAt
  ) {
    throw new Error("Antwort muss vor dem Versand ausdrücklich freigegeben sein.");
  }

  return provider.send(message);
}
