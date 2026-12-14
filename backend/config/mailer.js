const nodemailer = require("nodemailer");

// SMTP is optional. If SMTP_HOST/USER/PASS aren't set (e.g. local dev),
// we fall back to logging the email contents (and the reset link) to the
// console so the flow is still fully testable without a mail provider.
const SMTP_HOST = (process.env.SMTP_HOST || "").trim();
const SMTP_PORT = Number(process.env.SMTP_PORT || 587);
const SMTP_USER = (process.env.SMTP_USER || "").trim();
const SMTP_PASS = (process.env.SMTP_PASS || "").replace(/\s/g, "");
const SMTP_FROM = (process.env.SMTP_FROM || "").trim();
const secureValue = process.env.SMTP_SECURE;
const SMTP_SECURE =
  secureValue === undefined || !secureValue.trim()
    ? SMTP_PORT === 465
    : secureValue.trim().toLowerCase() === "true";

const SMTP_CONFIGURED = Boolean(
  SMTP_HOST && SMTP_USER && SMTP_PASS
);
const SMTP_PARTIALLY_CONFIGURED = Boolean(SMTP_HOST || SMTP_USER || SMTP_PASS);

if (SMTP_PARTIALLY_CONFIGURED && !SMTP_CONFIGURED) {
  throw new Error("SMTP_HOST, SMTP_USER, and SMTP_PASS must all be set to enable SMTP.");
}
if (SMTP_CONFIGURED && (!Number.isInteger(SMTP_PORT) || SMTP_PORT < 1 || SMTP_PORT > 65535)) {
  throw new Error("SMTP_PORT must be a valid port number.");
}
if (
  SMTP_CONFIGURED &&
  secureValue !== undefined &&
  secureValue.trim() &&
  !["true", "false"].includes(secureValue.trim().toLowerCase())
) {
  throw new Error("SMTP_SECURE must be either true or false.");
}

let transporter = null;
if (SMTP_CONFIGURED) {
  transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port: SMTP_PORT,
    secure: SMTP_SECURE,
    auth: {
      user: SMTP_USER,
      pass: SMTP_PASS,
    },
  });
}

async function testConnection() {
  if (!SMTP_CONFIGURED) {
    console.log(" SMTP not configured; password-reset emails will use the development fallback.");
    return;
  }

  try {
    await transporter.verify();
    console.log(" SMTP server reachable and authenticated.");
  } catch (err) {
    console.error(" SMTP connection failed:", err.message);
    if (err.code) console.error("   SMTP error code:", err.code);
    if (err.responseCode) console.error("   SMTP response code:", err.responseCode);
  }
}

async function sendPasswordResetEmail({ to, name, resetUrl }) {
  const subject = "Reset your Vaultly password";
  const text = `Hi ${name || ""},\n\nWe received a request to reset your Vaultly password. Click the link below to choose a new one. This link expires in 1 hour.\n\n${resetUrl}\n\nIf you didn't request this, you can safely ignore this email.`;
  const html = `
    <div style="font-family:sans-serif;max-width:480px;margin:0 auto;">
      <h2 style="color:#0F1B33;">Reset your Vaultly password</h2>
      <p>Hi ${name || ""},</p>
      <p>We received a request to reset your Vaultly password. This link expires in 1 hour.</p>
      <p><a href="${resetUrl}" style="display:inline-block;background:#C6952C;color:#0F1B33;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600;">Reset password</a></p>
      <p style="color:#64748B;font-size:12px;">If you didn't request this, you can safely ignore this email.</p>
    </div>`;

  if (!SMTP_CONFIGURED) {
    console.log("\n=== Password reset email (SMTP not configured, logging instead) ===");
    console.log(`To: ${to}`);
    console.log(`Reset link: ${resetUrl}`);
    console.log("=====================================================================\n");
    return { delivered: false };
  }

  await transporter.sendMail({
    from: SMTP_FROM || `"Vaultly" <${SMTP_USER}>`,
    to,
    subject,
    text,
    html,
  });
  return { delivered: true };
}

module.exports = { sendPasswordResetEmail, testConnection, SMTP_CONFIGURED };
