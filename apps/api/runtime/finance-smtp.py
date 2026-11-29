"""Bounded one-recipient invoice submission. No logging or credential output."""
import base64
import json
import re
import smtplib
import ssl
import sys
from email.message import EmailMessage

MAX_PDF = 10 * 1024 * 1024
MAX_INPUT = 14 * 1024 * 1024 + 32768
NOT_SENT = "CONFIRMED_NOT_SENT"
UNKNOWN = "UNKNOWN"
ACK = "ACKNOWLEDGED"


def valid_address(value):
    return isinstance(value, str) and 0 < len(value) <= 254 and re.fullmatch(r"[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[A-Za-z0-9](?:[A-Za-z0-9.-]{0,251}[A-Za-z0-9])?", value) is not None and ".." not in value


def validated(data):
    if not isinstance(data, dict) or set(data) != {"recipient", "from", "host", "port", "username", "password", "pdf"}:
        raise ValueError()
    if not valid_address(data["recipient"]) or not valid_address(data["from"]):
        raise ValueError()
    host = data["host"]
    if not isinstance(host, str) or len(host) > 253 or not all(re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?", part) for part in host.split(".")):
        raise ValueError()
    if type(data["port"]) is not int or data["port"] not in (465, 587):
        raise ValueError()
    for name, maximum in (("username", 256), ("password", 2048)):
        value = data[name]
        if not isinstance(value, str) or not 0 < len(value) <= maximum or any(ord(c) < 32 or ord(c) == 127 for c in value):
            raise ValueError()
    encoded = data["pdf"]
    if not isinstance(encoded, str) or len(encoded) > ((MAX_PDF + 2) // 3) * 4:
        raise ValueError()
    pdf = base64.b64decode(encoded, validate=True)
    if len(pdf) < 8 or len(pdf) > MAX_PDF or not pdf.startswith(b"%PDF-"):
        raise ValueError()
    return pdf


def connect(data):
    context = ssl.create_default_context()
    if data["port"] == 465:
        return smtplib.SMTP_SSL(data["host"], 465, timeout=8, context=context)
    client = smtplib.SMTP(data["host"], 587, timeout=8)
    try:
        client.ehlo()
        client.starttls(context=context)
        client.ehlo()
        return client
    except Exception:
        client.close()
        raise


def submit(data, connect_smtp=connect):
    client = None
    submission_started = False
    try:
        pdf = validated(data)
        msg = EmailMessage()
        msg["From"] = data["from"]
        msg["To"] = data["recipient"]
        msg["Subject"] = "BEAHA invoice"
        msg.set_content("Please find the committed invoice attached.")
        msg.add_attachment(pdf, maintype="application", subtype="pdf", filename="invoice.pdf")
        client = connect_smtp(data)
        client.login(data["username"], data["password"])
        submission_started = True
        rejected = client.sendmail(data["from"], [data["recipient"]], msg.as_bytes())
        return NOT_SENT if rejected else ACK
    except (smtplib.SMTPSenderRefused, smtplib.SMTPRecipientsRefused) as error:
        return NOT_SENT
    except smtplib.SMTPDataError as error:
        return NOT_SENT if 400 <= error.smtp_code <= 599 else UNKNOWN
    except Exception:
        return UNKNOWN if submission_started else NOT_SENT
    finally:
        if client is not None:
            try:
                client.close()
            except Exception:
                pass


def main():
    try:
        raw = sys.stdin.buffer.read(MAX_INPUT + 1)
        if len(raw) > MAX_INPUT:
            raise ValueError()
        result = submit(json.loads(raw))
    except Exception:
        result = NOT_SENT
    sys.stdout.write(json.dumps({"outcome": result}, separators=(",", ":")))


if __name__ == "__main__":
    main()
