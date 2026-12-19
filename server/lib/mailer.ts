import nodemailer from "nodemailer";

export async function sendInviteEmail(params: {
  to: string;
  workspaceName: string;
  inviterName: string;
  inviteUrl: string;
}): Promise<void> {
  const host = process.env.SMTP_HOST?.trim();
  const port = Number(process.env.SMTP_PORT || 1025);
  const from = process.env.SMTP_FROM || "no-reply@regista.local";

  if (!host) {
    if (process.env.NODE_ENV !== "production") {
      console.info(
        `[Regista Mail Dev] Invite for ${params.to} to ${params.workspaceName}: ${params.inviteUrl}`
      );
    }
    return;
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
  });

  await transporter.sendMail({
    from,
    to: params.to,
    subject: `You have been invited to ${params.workspaceName} on Regista`,
    text: `${params.inviterName} invited you to join ${params.workspaceName} on Regista.\n\nAccept your single-use invite link:\n${params.inviteUrl}\n`,
  });
}
