import nodemailer, { Transporter } from 'nodemailer';
import { config, isTest } from './config.js';

const smtp = {
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    fromName: process.env.SMTP_FROM_NAME || 'GatedPulse',
    fromEmail: process.env.SMTP_FROM_EMAIL || process.env.SMTP_USER || '',
};

let transporter: Transporter | null = null;

export function isEmailConfigured(): boolean {
    return !isTest && Boolean(smtp.user && smtp.pass);
}

function getTransporter(): Transporter {
    if (!transporter) {
        transporter = nodemailer.createTransport({
            host: smtp.host,
            port: smtp.port,
            secure: smtp.secure,
            auth: { user: smtp.user, pass: smtp.pass },
        });
    }
    return transporter;
}

export function escapeHtml(value: unknown): string {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

interface Mail {
    to: string;
    subject: string;
    title: string;
    subtitle: string;
    /** Body paragraphs; already-escaped HTML. */
    bodyHtml: string;
    text: string;
    cta?: { label: string; url: string };
    replyTo?: string;
}

function layout(mail: Mail): string {
    const cta = mail.cta
        ? `<div style="text-align:center;margin:28px 0;">
             <a href="${escapeHtml(mail.cta.url)}" style="background:#4f46e5;color:#fff;padding:12px 28px;border-radius:10px;text-decoration:none;font-weight:600;font-size:14px;display:inline-block;">${escapeHtml(mail.cta.label)}</a>
           </div>`
        : '';
    return `
    <div style="font-family:Inter,Segoe UI,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#0f172a;">
      <div style="background:linear-gradient(135deg,#0f172a,#4f46e5);padding:28px;border-radius:14px 14px 0 0;text-align:center;">
        <div style="color:#a5b4fc;font-size:12px;letter-spacing:.12em;text-transform:uppercase;font-weight:700;">GatedPulse</div>
        <h1 style="color:#fff;margin:8px 0 0;font-size:22px;">${escapeHtml(mail.title)}</h1>
        <p style="color:#c7d2fe;margin:6px 0 0;font-size:14px;">${escapeHtml(mail.subtitle)}</p>
      </div>
      <div style="background:#fff;padding:28px;border:1px solid #e2e8f0;border-top:none;border-radius:0 0 14px 14px;font-size:14px;line-height:1.6;">
        ${mail.bodyHtml}
        ${cta}
        <p style="font-size:12px;color:#94a3b8;margin:24px 0 0;">This is an automated message from GatedPulse.</p>
      </div>
    </div>`;
}

/** Sends an email. Returns false (instead of throwing) when SMTP is missing or delivery fails. */
async function send(mail: Mail): Promise<boolean> {
    if (!isEmailConfigured()) return false;
    try {
        await getTransporter().sendMail({
            from: `"${smtp.fromName}" <${smtp.fromEmail}>`,
            to: mail.to,
            replyTo: mail.replyTo,
            subject: mail.subject,
            text: mail.text,
            html: layout(mail),
        });
        return true;
    } catch (error) {
        console.error('[email] delivery failed:', error instanceof Error ? error.message : error);
        return false;
    }
}

function credentialRows(rows: [string, string][]): string {
    return `<table style="width:100%;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:12px;margin:16px 0;">
      ${rows
          .map(
              ([k, v]) =>
                  `<tr><td style="padding:6px 8px;color:#64748b;width:40%;">${escapeHtml(k)}</td><td style="padding:6px 8px;font-family:monospace;font-weight:700;">${escapeHtml(v)}</td></tr>`,
          )
          .join('')}
    </table>`;
}

export function sendClientCredentialsEmail(input: {
    recipientEmail: string;
    recipientName: string;
    username: string;
    temporaryPassword: string;
    storeName: string;
    ownerEmail?: string;
    tier: string;
}): Promise<boolean> {
    const url = config.clientPortalUrl;
    return send({
        to: input.recipientEmail,
        replyTo: input.ownerEmail,
        subject: `You're invited to ${input.storeName} on GatedPulse`,
        title: `Welcome to ${input.storeName}`,
        subtitle: 'Your private store access is ready',
        bodyHtml: `<p>Hello ${escapeHtml(input.recipientName)},</p>
          <p><strong>${escapeHtml(input.storeName)}</strong> has invited you to its members-only store. Sign in with these credentials — you'll choose your own password on first login.</p>
          ${credentialRows([
              ['Username', input.username],
              ['Temporary password', input.temporaryPassword],
              ['Membership tier', input.tier.replace('_', ' ')],
          ])}`,
        text: `Welcome to ${input.storeName}\n\nUsername: ${input.username}\nTemporary password: ${input.temporaryPassword}\nTier: ${input.tier}\n\nSign in: ${url}`,
        cta: { label: 'Open the store', url },
    });
}

export function sendStoreOwnerCredentialsEmail(input: {
    recipientEmail: string;
    recipientName: string;
    temporaryPassword: string;
    storeName: string;
}): Promise<boolean> {
    const url = config.adminPortalUrl;
    return send({
        to: input.recipientEmail,
        subject: `Your store ${input.storeName} is live on GatedPulse`,
        title: 'Your store is ready',
        subtitle: input.storeName,
        bodyHtml: `<p>Hello ${escapeHtml(input.recipientName)},</p>
          <p>A GatedPulse administrator created <strong>${escapeHtml(input.storeName)}</strong> for you. Sign in to the merchant portal to add products and invite customers.</p>
          ${credentialRows([
              ['Email', input.recipientEmail],
              ['Temporary password', input.temporaryPassword],
          ])}`,
        text: `Your store ${input.storeName} is ready.\nEmail: ${input.recipientEmail}\nTemporary password: ${input.temporaryPassword}\nSign in: ${url}`,
        cta: { label: 'Open merchant portal', url },
    });
}

export function sendEmailVerificationEmail(input: {
    recipientEmail: string;
    recipientName: string;
    verificationUrl: string;
}): Promise<boolean> {
    return send({
        to: input.recipientEmail,
        subject: 'Verify your email for GatedPulse',
        title: 'Verify your email',
        subtitle: 'One click and you are in',
        bodyHtml: `<p>Hello ${escapeHtml(input.recipientName)},</p>
          <p>Confirm your email address to activate your merchant account. The link expires in 24 hours.</p>`,
        text: `Verify your email: ${input.verificationUrl}`,
        cta: { label: 'Verify email', url: input.verificationUrl },
    });
}

export function sendPasswordChangedEmail(input: {
    recipientEmail: string;
    recipientName: string;
    newPassword: string;
    changedBy?: string;
    portalUrl: string;
}): Promise<boolean> {
    return send({
        to: input.recipientEmail,
        subject: 'Your GatedPulse password was changed',
        title: 'Password updated',
        subtitle: 'An administrator changed your password',
        bodyHtml: `<p>Hello ${escapeHtml(input.recipientName)},</p>
          <p>${input.changedBy ? escapeHtml(input.changedBy) : 'An administrator'} set a new password on your account.</p>
          ${credentialRows([['New password', input.newPassword]])}
          <p>If you did not expect this, contact support immediately.</p>`,
        text: `Your password was changed. New password: ${input.newPassword}\nSign in: ${input.portalUrl}`,
        cta: { label: 'Sign in', url: input.portalUrl },
    });
}

export async function testSmtpConnection() {
    const result = { configured: isEmailConfigured(), host: smtp.host, port: smtp.port, success: false, error: undefined as string | undefined };
    if (!result.configured) {
        result.error = 'SMTP_USER / SMTP_PASS are not set.';
        return result;
    }
    try {
        await getTransporter().verify();
        result.success = true;
    } catch (error) {
        result.error = error instanceof Error ? error.message : String(error);
    }
    return result;
}
