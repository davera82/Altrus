import crypto from "crypto";

const RESEND_API_KEY = process.env.RESEND_API_KEY;
const APP_NAME = "Altrus";
const FROM_EMAIL = process.env.FROM_EMAIL || "onboarding@resend.dev";

function getBaseUrl(): string {
  if (process.env.REPLIT_DEV_DOMAIN) {
    return `https://${process.env.REPLIT_DEV_DOMAIN}:5000`;
  }
  if (process.env.REPL_SLUG && process.env.REPL_OWNER) {
    return `https://${process.env.REPL_SLUG}.${process.env.REPL_OWNER}.repl.co`;
  }
  return "http://localhost:5000";
}

export function generateToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function getTokenExpiry(hours: number = 24): Date {
  return new Date(Date.now() + hours * 60 * 60 * 1000);
}

async function sendEmail(to: string, subject: string, html: string): Promise<boolean> {
  if (!RESEND_API_KEY) {
    console.warn("[Email] RESEND_API_KEY not configured. Email not sent to:", to);
    console.log("[Email] Subject:", subject);
    return false;
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${RESEND_API_KEY}`,
      },
      body: JSON.stringify({
        from: `${APP_NAME} <${FROM_EMAIL}>`,
        to: [to],
        subject,
        html,
      }),
    });

    if (!res.ok) {
      const err = await res.text();
      console.error("[Email] Send failed:", res.status, err);
      return false;
    }

    console.log("[Email] Sent successfully to:", to);
    return true;
  } catch (err: any) {
    console.error("[Email] Error:", err.message);
    return false;
  }
}

export async function sendVerificationEmail(to: string, token: string): Promise<boolean> {
  const baseUrl = getBaseUrl();
  const verifyUrl = `${baseUrl}/api/auth/verify-email?token=${token}`;

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 480px; margin: 0 auto; padding: 40px 20px;">
      <div style="text-align: center; margin-bottom: 32px;">
        <h1 style="color: #1B3A4B; font-size: 24px; margin: 0;">Altrus</h1>
      </div>
      <h2 style="color: #0A1628; font-size: 20px; margin-bottom: 16px;">Confirma tu correo electrónico</h2>
      <p style="color: #475569; font-size: 15px; line-height: 1.6;">
        Gracias por registrarte en Altrus. Para completar tu registro, confirma tu dirección de correo electrónico haciendo click en el siguiente botón:
      </p>
      <div style="text-align: center; margin: 32px 0;">
        <a href="${verifyUrl}" style="display: inline-block; background-color: #1B3A4B; color: #FFFFFF; text-decoration: none; padding: 14px 32px; border-radius: 10px; font-size: 16px; font-weight: 600;">
          Confirmar Email
        </a>
      </div>
      <p style="color: #94A3B8; font-size: 13px; line-height: 1.5;">
        Si no creaste una cuenta en Altrus, puedes ignorar este correo. El enlace expira en 24 horas.
      </p>
      <hr style="border: none; border-top: 1px solid #E2E8F0; margin: 24px 0;" />
      <p style="color: #CBD5E1; font-size: 11px; text-align: center;">
        Altrus — Información de fondos mutuos y de inversión chilenos
      </p>
    </div>
  `;

  return sendEmail(to, "Confirma tu correo electrónico — Altrus", html);
}

export async function sendPasswordResetEmail(to: string, token: string): Promise<boolean> {
  const baseUrl = getBaseUrl();
  const resetUrl = `${baseUrl}/api/auth/reset-password-page?token=${token}`;

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 480px; margin: 0 auto; padding: 40px 20px;">
      <div style="text-align: center; margin-bottom: 32px;">
        <h1 style="color: #1B3A4B; font-size: 24px; margin: 0;">Altrus</h1>
      </div>
      <h2 style="color: #0A1628; font-size: 20px; margin-bottom: 16px;">Restablecer contraseña</h2>
      <p style="color: #475569; font-size: 15px; line-height: 1.6;">
        Recibimos una solicitud para restablecer la contraseña de tu cuenta en Altrus. Haz click en el siguiente botón para crear una nueva contraseña:
      </p>
      <div style="text-align: center; margin: 32px 0;">
        <a href="${resetUrl}" style="display: inline-block; background-color: #1B3A4B; color: #FFFFFF; text-decoration: none; padding: 14px 32px; border-radius: 10px; font-size: 16px; font-weight: 600;">
          Restablecer Contraseña
        </a>
      </div>
      <p style="color: #94A3B8; font-size: 13px; line-height: 1.5;">
        Si no solicitaste este cambio, puedes ignorar este correo. Tu contraseña actual seguirá siendo la misma. El enlace expira en 1 hora.
      </p>
      <hr style="border: none; border-top: 1px solid #E2E8F0; margin: 24px 0;" />
      <p style="color: #CBD5E1; font-size: 11px; text-align: center;">
        Altrus — Información de fondos mutuos y de inversión chilenos
      </p>
    </div>
  `;

  return sendEmail(to, "Restablecer contraseña — Altrus", html);
}
