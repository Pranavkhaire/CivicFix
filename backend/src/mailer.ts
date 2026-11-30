import nodemailer, { type Transporter } from "nodemailer";
import { prisma } from "./db.js";
import { env } from "./env.js";

/** Returns true when required SMTP credentials are configured in the environment. */
export function isSmtpConfigured(): boolean {
  return Boolean(env.SMTP_HOST?.trim() && env.SMTP_USER?.trim() && env.SMTP_PASS?.trim());
}

let cachedTransporter: Transporter | null = null;

function getTransporter(): Transporter | null {
  if (!isSmtpConfigured()) return null;
  if (!cachedTransporter) {
    cachedTransporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: {
        user: env.SMTP_USER,
        pass: env.SMTP_PASS
      }
    });
  }
  return cachedTransporter;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

const isDeliverableEmail = (email: string): boolean => {
  const lower = email.trim().toLowerCase();
  return Boolean(
    lower &&
    !lower.endsWith(".demo") &&
    !lower.endsWith(".example") &&
    !lower.endsWith(".local")
  );
};

/** Sends an email via SMTP without throwing so API workflows never fail on mail delivery errors. */
export async function sendMailSafe(opts: {
  to: string[];
  subject: string;
  text: string;
  html: string;
}): Promise<void> {
  const recipients = [...new Set(opts.to.map(e => e.trim().toLowerCase()).filter(isDeliverableEmail))];
  if (!recipients.length) return;

  const transporter = getTransporter();
  if (!transporter) return;

  const from = env.SMTP_FROM?.trim() || `CivicFix <${env.SMTP_USER}>`;
  try {
    const info = await transporter.sendMail({
      from,
      to: recipients.join(", "),
      subject: opts.subject,
      text: opts.text,
      html: opts.html
    });
    console.log(`[SMTP] Sent "${opts.subject}" to ${recipients.join(", ")} (accepted=${info.accepted?.length ?? 0})`);
  } catch (err) {
    console.error("[SMTP] Failed to send email:", err instanceof Error ? err.message : err);
  }
}

/**
 * Notifies both the reporting citizen (and followers) and the responsible authority
 * officers (or admins if unassigned) whenever an issue is created, assigned, commented on,
 * updated, resolved, or verified.
 */
export async function notifyIssueStakeholders(params: {
  issueId: string;
  eventTitle: string;
  summary: string;
  note?: string;
  actorName?: string;
}): Promise<void> {
  if (!isSmtpConfigured()) return;

  try {
    const issue = await prisma.complaint.findUnique({
      where: { id: params.issueId },
      select: {
        id: true,
        code: true,
        title: true,
        status: true,
        address: true,
        departmentId: true,
        author: { select: { email: true, name: true } },
        category: { select: { name: true } },
        department: { select: { name: true, authorityEmail: true } },
        follows: { select: { user: { select: { email: true } } } }
      }
    });
    if (!issue) return;

    const officers = await prisma.user.findMany({
      where: issue.departmentId
        ? { role: "AUTHORITY", departmentId: issue.departmentId }
        : { role: "ADMIN" },
      select: { email: true }
    });

    const recipients = [
      issue.author.email,
      ...(issue.department?.authorityEmail ? [issue.department.authorityEmail] : []),
      ...issue.follows.map(f => f.user.email),
      ...officers.map(o => o.email)
    ];

    const issueUrl = `${env.FRONTEND_URL}/?issue=${encodeURIComponent(issue.id)}`;
    const statusLabel = issue.status.replaceAll("_", " ");
    const deptLabel = issue.department?.name || "Admin Review Queue";
    console.log(`[SMTP] Notify ${issue.code} (${deptLabel}): candidates=${recipients.join(", ")}`);

    const textLines = [
      `CivicFix Update: ${params.eventTitle}`,
      ``,
      `Complaint: ${issue.code} — ${issue.title}`,
      `Category: ${issue.category.name}`,
      `Department: ${deptLabel}`,
      `Current Status: ${statusLabel}`,
      issue.address ? `Location: ${issue.address}` : "",
      params.actorName ? `Updated By: ${params.actorName}` : "",
      ``,
      params.summary,
      params.note ? `Details: ${params.note}` : "",
      ``,
      `View complaint: ${issueUrl}`
    ].filter(Boolean);

    const html = `
      <div style="font-family:Inter,system-ui,sans-serif;background:#f5f9fc;padding:24px;color:#293241;">
        <div style="max-width:580px;margin:0 auto;background:#ffffff;border:1px solid #98C1D9;border-radius:16px;overflow:hidden;">
          <div style="background:#3D5A80;color:#E0FBFC;padding:20px 24px;">
            <div style="font-size:12px;letter-spacing:1.4px;text-transform:uppercase;font-weight:700;color:#98C1D9;">CivicFix Notification</div>
            <h2 style="margin:6px 0 0;font-size:20px;color:#ffffff;">${escapeHtml(params.eventTitle)}</h2>
          </div>
          <div style="padding:24px;">
            <p style="margin:0 0 14px;font-size:15px;line-height:1.5;">${escapeHtml(params.summary)}</p>
            <div style="background:#E0FBFC;border-radius:12px;padding:14px 16px;margin-bottom:16px;font-size:13px;line-height:1.6;">
              <div><strong>Complaint:</strong> ${escapeHtml(issue.code)} — ${escapeHtml(issue.title)}</div>
              <div><strong>Category:</strong> ${escapeHtml(issue.category.name)}</div>
              <div><strong>Department:</strong> ${escapeHtml(deptLabel)}</div>
              <div><strong>Status:</strong> ${escapeHtml(statusLabel)}</div>
              ${issue.address ? `<div><strong>Location:</strong> ${escapeHtml(issue.address)}</div>` : ""}
              ${params.actorName ? `<div><strong>Updated by:</strong> ${escapeHtml(params.actorName)}</div>` : ""}
            </div>
            ${params.note ? `<p style="margin:0 0 18px;padding:12px 14px;border-left:3px solid #EE6C4D;background:#fff7f5;font-size:14px;"><strong>Note:</strong> ${escapeHtml(params.note)}</p>` : ""}
            <a href="${escapeHtml(issueUrl)}" style="display:inline-block;background:#EE6C4D;color:#ffffff;text-decoration:none;font-weight:700;padding:11px 18px;border-radius:10px;font-size:14px;">View Complaint Details</a>
          </div>
        </div>
      </div>
    `;

    await sendMailSafe({
      to: recipients,
      subject: `[CivicFix ${issue.code}] ${params.eventTitle}`,
      text: textLines.join("\n"),
      html
    });
  } catch (err) {
    console.error("[SMTP] Error preparing issue notification:", err instanceof Error ? err.message : err);
  }
}
