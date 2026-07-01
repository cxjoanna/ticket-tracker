import smtplib
from email.message import EmailMessage

from .config import get_settings

settings = get_settings()


def _build_verification_message(to_email: str, token: str) -> EmailMessage:
    link = f"{settings.app_base_url.rstrip('/')}/verify?token={token}"
    msg = EmailMessage()
    msg["Subject"] = "Verify your Ticket Tracker account"
    msg["From"] = settings.smtp_from
    msg["To"] = to_email
    msg.set_content(
        "Welcome to Ticket Tracker!\n\n"
        "Please verify your email address by opening the link below "
        "(valid for 24 hours):\n\n"
        f"{link}\n\n"
        "If you did not create this account, you can ignore this message.\n"
    )
    msg.add_alternative(
        f"""\
        <html><body>
          <h2>Welcome to Ticket Tracker</h2>
          <p>Please verify your email address (link valid for 24 hours):</p>
          <p><a href="{link}">Verify my account</a></p>
          <p>If you did not create this account, you can ignore this message.</p>
        </body></html>
        """,
        subtype="html",
    )
    return msg


def send_verification_email(to_email: str, token: str) -> None:
    """Send the verification email over the configured SMTP server.

    Raises on failure so callers can surface a meaningful error.
    """
    msg = _build_verification_message(to_email, token)
    with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=15) as server:
        if settings.smtp_use_tls:
            server.starttls()
        if settings.smtp_username:
            server.login(settings.smtp_username, settings.smtp_password)
        server.send_message(msg)
