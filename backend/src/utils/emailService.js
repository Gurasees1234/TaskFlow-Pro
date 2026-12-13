import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { ApiError } from './ApiError.js';

export const isGmailConfigured = () =>
  Boolean(env.gmailUser?.trim() && env.gmailAppPassword?.trim());

const createGmailTransporter = () => {
  if (!isGmailConfigured()) {
    throw new ApiError(
      503,
      'Gmail SMTP is not configured. Set GMAIL_USER and GMAIL_APP_PASSWORD in backend/.env to send project invitations.'
    );
  }
  return nodemailer.createTransport({
    service: 'gmail',
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
    auth: {
      user: env.gmailUser.trim(),
      pass: env.gmailAppPassword.trim(),
    },
  });
};

export const verifyEmailConfiguration = async () => {
  if (!isGmailConfigured()) {
    return {
      configured: false,
      verified: false,
      sender: null,
      message: 'GMAIL_USER and GMAIL_APP_PASSWORD environment variables are not configured.',
    };
  }
  try {
    const transporter = createGmailTransporter();
    await transporter.verify();
    return {
      configured: true,
      verified: true,
      sender: env.gmailUser.trim(),
      message: 'Gmail SMTP connection verified.',
    };
  } catch (err) {
    return {
      configured: true,
      verified: false,
      sender: env.gmailUser.trim(),
      message: `Gmail SMTP verification failed: ${err.message}`,
    };
  }
};

const escapeHtml = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (character) => {
    const entities = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return entities[character];
  });

export const buildAppUrl = (path) => {
  if (!env.appBaseUrl) {
    throw new ApiError(503, 'APP_BASE_URL must be configured before sending email links');
  }
  return new URL(path, env.appBaseUrl.endsWith('/') ? env.appBaseUrl : `${env.appBaseUrl}/`).toString();
};

export const sendInvitationEmail = async ({
  to,
  projectName,
  projectKey,
  inviterName,
  inviterEmail,
  roleLabel,
  message,
  inviteUrl,
  expiresAt,
}) => {
  const expiresLabel = new Date(expiresAt).toLocaleString('en-US', {
    timeZone: 'UTC',
    dateStyle: 'medium',
    timeStyle: 'short',
  }) + ' UTC';

  const personalBlock = message
    ? `<blockquote style="margin:16px 0;padding:12px 16px;border-left:3px solid #141417;background:#f4f4f5;color:#27272a;font-style:italic;">"${escapeHtml(message)}"</blockquote>`
    : '';
  const safeProjectName = escapeHtml(projectName);
  const safeProjectKey = escapeHtml(projectKey);
  const safeInviterName = escapeHtml(inviterName);
  const safeInviterEmail = escapeHtml(inviterEmail);
  const safeRoleLabel = escapeHtml(roleLabel);
  const safeInviteUrl = escapeHtml(inviteUrl);

  const html = `
    <div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;border:1px solid #e4e4e7;border-radius:12px;background:#ffffff;color:#141417;">
      <p style="font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#71717a;margin:0 0 8px;">TASKFLOW PRO · PROJECT INVITATION</p>
      <h1 style="font-size:20px;margin:0 0 12px;">You've been invited to join ${safeProjectName} (${safeProjectKey})</h1>
      <p style="font-size:14px;line-height:1.6;color:#3f3f46;margin:0 0 12px;">
        <strong>${safeInviterName}</strong> (${safeInviterEmail}) invited you to collaborate on <strong>${safeProjectName}</strong> as <strong>${safeRoleLabel}</strong>.
      </p>
      ${personalBlock}
      <div style="margin:24px 0;">
        <a href="${safeInviteUrl}" style="display:inline-block;padding:12px 22px;background:#141417;color:#ffffff;text-decoration:none;border-radius:999px;font-weight:600;font-size:14px;">
          Accept Project Invitation
        </a>
      </div>
      <p style="font-size:12px;color:#71717a;line-height:1.5;margin:16px 0 0;">
        This single-use invitation expires on <strong>${expiresLabel}</strong>. If the button above doesn't work, open this link:<br/>
        <span style="word-break:break-all;color:#141417;">${safeInviteUrl}</span>
      </p>
    </div>
  `;

  const text = [
    `You have been invited to join ${projectName} (${projectKey}) on TaskFlow Pro.`,
    `Invited by: ${inviterName} (${inviterEmail})`,
    `Assigned Role: ${roleLabel}`,
    message ? `Personal message: "${message}"` : '',
    `Accept invitation: ${inviteUrl}`,
    `Expires on: ${expiresLabel}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  return sendEmail({
    to,
    subject: `[TaskFlow Pro] Invitation to join ${projectName} (${projectKey})`,
    text,
    html,
  });
};

export const sendVerificationEmail = async ({ to, verificationUrl, verificationCode, expiresAt }) => {
  const expiresLabel = new Date(expiresAt).toLocaleString('en-US', {
    timeZone: 'UTC',
    dateStyle: 'medium',
    timeStyle: 'short',
  }) + ' UTC';
  const safeUrl = escapeHtml(verificationUrl);
  const safeCode = verificationCode ? escapeHtml(verificationCode) : '';
  const codeBlock = safeCode
    ? `<div style="margin:20px 0;padding:14px 18px;border:1px dashed #d4d4d8;border-radius:10px;background:#fafafa;text-align:center;">
        <p style="font-size:11px;text-transform:uppercase;letter-spacing:0.12em;color:#71717a;margin:0 0 6px;">Or enter 6-digit verification code</p>
        <p style="font-family:monospace;font-size:28px;font-weight:700;letter-spacing:0.22em;color:#141417;margin:0;">${safeCode}</p>
      </div>`
    : '';
  const html = `
    <div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;border:1px solid #e4e4e7;border-radius:12px;background:#ffffff;color:#141417;">
      <p style="font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#71717a;margin:0 0 8px;">TASKFLOW PRO · EMAIL VERIFICATION</p>
      <h1 style="font-size:20px;margin:0 0 12px;">Verify your email address</h1>
      <p style="font-size:14px;line-height:1.6;color:#3f3f46;">Confirm that you own this email address to finish setting up your TaskFlow Pro account.</p>
      <div style="margin:24px 0;">
        <a href="${safeUrl}" style="display:inline-block;padding:12px 22px;background:#141417;color:#ffffff;text-decoration:none;border-radius:999px;font-weight:600;font-size:14px;">Verify email address</a>
      </div>
      ${codeBlock}
      <p style="font-size:12px;color:#71717a;line-height:1.5;">This single-use verification expires on <strong>${escapeHtml(expiresLabel)}</strong>.</p>
    </div>
  `;

  return sendEmail({
    to,
    subject: verificationCode
      ? `[TaskFlow Pro] Your verification code is ${verificationCode}`
      : '[TaskFlow Pro] Verify your email address',
    text: [
      `Verify your TaskFlow Pro email address: ${verificationUrl}`,
      verificationCode ? `Or enter 6-digit code: ${verificationCode}` : '',
      `This single-use verification expires on ${expiresLabel}.`,
    ]
      .filter(Boolean)
      .join('\n\n'),
    html,
  });
};

const sendEmail = async ({ to, subject, text, html }) => {
  const transporter = createGmailTransporter();
  try {
    const info = await transporter.sendMail({
      from: `"TaskFlow Pro" <${env.gmailUser.trim()}>`,
      to,
      subject,
      text,
      html,
    });
    return { messageId: info.messageId };
  } catch {
    throw new ApiError(502, 'Failed to deliver email through Gmail SMTP');
  }
};
