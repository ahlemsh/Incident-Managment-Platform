"""
EmailService — sends transactional emails via SMTP (async).
Uses aiosmtplib for non-blocking delivery.
In development, point SMTP_HOST/PORT to MailHog (localhost:1025).
"""
import logging
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText

import aiosmtplib

from app.core.config import settings

logger = logging.getLogger(__name__)

# ── HTML email templates (inline — replace with Jinja2 files in production) ─


def _verification_html(first_name: str, verify_url: str) -> str:
    return f"""
<!DOCTYPE html>
<html lang="fr">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Vérifiez votre email</title></head>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6;padding:40px 20px">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 4px 6px rgba(0,0,0,.07)">
        <!-- Header -->
        <tr><td style="background:linear-gradient(135deg,#1d4ed8,#2563eb);padding:32px 40px;text-align:center">
          <h1 style="color:#fff;margin:0;font-size:24px;font-weight:700">🏙️ Smart City</h1>
          <p style="color:#bfdbfe;margin:8px 0 0;font-size:14px">Plateforme de gestion des incidents</p>
        </td></tr>
        <!-- Body -->
        <tr><td style="padding:40px">
          <h2 style="color:#111827;margin:0 0 16px;font-size:20px">Bonjour {first_name} 👋</h2>
          <p style="color:#4b5563;line-height:1.6;margin:0 0 24px">
            Merci de vous être inscrit sur Smart City. Pour activer votre compte et commencer à
            signaler des incidents dans votre ville, veuillez vérifier votre adresse email.
          </p>
          <div style="text-align:center;margin:32px 0">
            <a href="{verify_url}"
               style="background:#2563eb;color:#fff;text-decoration:none;padding:14px 32px;
                      border-radius:8px;font-size:15px;font-weight:600;display:inline-block">
              ✓ Vérifier mon email
            </a>
          </div>
          <p style="color:#9ca3af;font-size:13px;text-align:center;margin:0">
            Ce lien expire dans <strong>24 heures</strong>.<br>
            Si vous n'avez pas créé de compte, ignorez cet email.
          </p>
          <hr style="border:none;border-top:1px solid #f3f4f6;margin:24px 0">
          <p style="color:#9ca3af;font-size:12px;text-align:center;margin:0">
            Ou copiez ce lien dans votre navigateur :<br>
            <a href="{verify_url}" style="color:#2563eb;word-break:break-all">{verify_url}</a>
          </p>
        </td></tr>
        <!-- Footer -->
        <tr><td style="background:#f9fafb;padding:20px 40px;text-align:center">
          <p style="color:#9ca3af;font-size:12px;margin:0">
            © 2026 Smart City Platform. Tous droits réservés.
          </p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>
"""


def _reset_password_html(first_name: str, reset_url: str) -> str:
    return f"""
<!DOCTYPE html>
<html lang="fr">
<head><meta charset="UTF-8"><title>Réinitialiser le mot de passe</title></head>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6;padding:40px 20px">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 4px 6px rgba(0,0,0,.07)">
        <tr><td style="background:linear-gradient(135deg,#dc2626,#ef4444);padding:32px 40px;text-align:center">
          <h1 style="color:#fff;margin:0;font-size:24px;font-weight:700">🏙️ Smart City</h1>
          <p style="color:#fecaca;margin:8px 0 0;font-size:14px">Réinitialisation de mot de passe</p>
        </td></tr>
        <tr><td style="padding:40px">
          <h2 style="color:#111827;margin:0 0 16px;font-size:20px">Bonjour {first_name}</h2>
          <p style="color:#4b5563;line-height:1.6;margin:0 0 24px">
            Vous avez demandé la réinitialisation de votre mot de passe.
            Cliquez sur le bouton ci-dessous pour en choisir un nouveau.
          </p>
          <div style="text-align:center;margin:32px 0">
            <a href="{reset_url}"
               style="background:#dc2626;color:#fff;text-decoration:none;padding:14px 32px;
                      border-radius:8px;font-size:15px;font-weight:600;display:inline-block">
              🔑 Réinitialiser mon mot de passe
            </a>
          </div>
          <p style="color:#9ca3af;font-size:13px;text-align:center;margin:0">
            Ce lien expire dans <strong>2 heures</strong>.<br>
            Si vous n'avez pas demandé cette réinitialisation, ignorez cet email.
          </p>
        </td></tr>
        <tr><td style="background:#f9fafb;padding:20px 40px;text-align:center">
          <p style="color:#9ca3af;font-size:12px;margin:0">© 2026 Smart City Platform.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>
"""


async def _send(to_email: str, subject: str, html_body: str) -> None:
    """Core async send — logs instead of raising in development."""
    msg = MIMEMultipart("alternative")
    msg["Subject"] = subject
    msg["From"] = f"{settings.SMTP_FROM_NAME} <{settings.SMTP_FROM_EMAIL}>"
    msg["To"] = to_email
    msg.attach(MIMEText(html_body, "html", "utf-8"))

    try:
        await aiosmtplib.send(
            msg,
            hostname=settings.SMTP_HOST,
            port=settings.SMTP_PORT,
            username=settings.SMTP_USERNAME or None,
            password=settings.SMTP_PASSWORD or None,
            use_tls=False,
            start_tls=settings.SMTP_USE_TLS,
        )
        logger.info("Email sent to %s — %s", to_email, subject)
    except Exception as exc:
        # Never crash the request because of email failure
        logger.error("Failed to send email to %s: %s", to_email, exc)


async def send_verification_email(to_email: str, first_name: str, token: str) -> None:
    verify_url = (
        f"{settings.FRONTEND_URL}/citizen/verify-email?token={token}"
    )
    await _send(
        to_email=to_email,
        subject="✓ Vérifiez votre adresse email — Smart City",
        html_body=_verification_html(first_name, verify_url),
    )


async def send_password_reset_email(to_email: str, first_name: str, token: str) -> None:
    reset_url = (
        f"{settings.FRONTEND_URL}/citizen/reset-password?token={token}"
    )
    await _send(
        to_email=to_email,
        subject="🔑 Réinitialisation de votre mot de passe — Smart City",
        html_body=_reset_password_html(first_name, reset_url),
    )
