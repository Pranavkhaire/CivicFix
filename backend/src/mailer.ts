import { prisma } from "./db.js";
import { env } from "./env.js";

/** Returns true when Brevo transactional email credentials are configured. */
export function isEmailConfigured(): boolean {
  return Boolean(env.BREVO_API_KEY?.trim() && env.BREVO_SENDER_EMAIL?.trim());
}

// Backwards-compatible export used by the health endpoint in older deployments.
export const isSmtpConfigured = isEmailConfigured;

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

/** Sends transactional email through Brevo's HTTPS API. Delivery failures never fail the civic issue workflow. */
export async function sendMailSafe(opts: {
  to: string[];
  subject: string;
  text: string;
  html: string;
}): Promise<void> {
  const recipients = [...new Set(opts.to.map(e => e.trim().toLowerCase()).filter(isDeliverableEmail))];
  if (!recipients.length) return;

  if (!isEmailConfigured()) {
    console.warn("[Brevo] Email not sent: BREVO_API_KEY or BREVO_SENDER_EMAIL is not configured.");
    return;
  }

  try {
    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        accept: "application/json",
        "api-key": env.BREVO_API_KEY!,
        "content-type": "application/json"
      },
      body: JSON.stringify({
        sender: {
          name: env.BREVO_SENDER_NAME?.trim() || "CivicFix",
          email: env.BREVO_SENDER_EMAIL!.trim()
        },
        to: recipients.map(email => ({ email })),
        subject: opts.subject,
        textContent: opts.text,
        htmlContent: opts.html
      }),
      signal: AbortSignal.timeout(15_000)
    });

    const responseBody = await response.text();
    if (!response.ok) {
      console.error(`[Brevo] Failed to send email (HTTP ${response.status}): ${responseBody.slice(0, 1000)}`);
      return;
    }

    let messageId = "accepted";
    try {
      const parsed = JSON.parse(responseBody) as { messageId?: string };
      messageId = parsed.messageId || messageId;
    } catch {
      // Brevo may return an empty success body; the HTTP status is authoritative.
    }
    console.log(`[Brevo] Accepted "${opts.subject}" for ${recipients.length} recipient(s) (messageId=${messageId})`);
  } catch (err) {
    console.error("[Brevo] Request failed:", err instanceof Error ? err.message : err);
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
  if (!isEmailConfigured()) {
    console.warn("[Brevo] Issue notification skipped: email API is not configured.");
    return;
  }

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
    console.log(`[Brevo] Notify ${issue.code} (${deptLabel}): candidates=${recipients.join(", ")}`);

    const textLines = [
      `CivicFix Update: ${params.eventTitle}`,
      "",
      `Complaint: ${issue.code} — ${issue.title}`,
      `Category: ${issue.category.name}`,
      `Department: ${deptLabel}`,
      `Current Status: ${statusLabel}`,
      issue.address ? `Location: ${issue.address}` : "",
      params.actorName ? `Updated By: ${params.actorName}` : "",
      "",
      params.summary,
      params.note ? `Details: ${params.note}` : "",
      "",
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
    console.error("[Brevo] Error preparing issue notification:", err instanceof Error ? err.message : err);
  }
}
