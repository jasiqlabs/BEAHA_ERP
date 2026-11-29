import base64
import importlib.util
import pathlib
import smtplib
import unittest
from email import message_from_bytes, policy

spec = importlib.util.spec_from_file_location("finance_smtp", pathlib.Path(__file__).resolve().parents[1] / "runtime" / "finance-smtp.py")
smtp = importlib.util.module_from_spec(spec)
spec.loader.exec_module(smtp)
PDF = b"%PDF-1.4\nsynthetic"
DATA = {"recipient": "lender@example.invalid", "from": "store@example.invalid", "host": "smtp.example.invalid", "port": 587, "username": "fixture", "password": "synthetic-secret", "pdf": base64.b64encode(PDF).decode()}


class Client:
    def __init__(self, fail=None):
        self.fail = fail
        self.calls = []

    def login(self, user, password):
        self.calls.append("login")
        if self.fail == "login":
            raise smtplib.SMTPAuthenticationError(535, b"denied")

    def sendmail(self, sender, recipients, content):
        self.calls.append("send")
        assert sender == DATA["from"] and recipients == [DATA["recipient"]]
        msg = message_from_bytes(content, policy=policy.default)
        assert msg["To"] == DATA["recipient"] and msg["Bcc"] is None
        attachments = list(msg.iter_attachments())
        assert len(attachments) == 1 and attachments[0].get_payload(decode=True) == PDF
        if self.fail == "recipient":
            raise smtplib.SMTPRecipientsRefused({recipients[0]: (550, b"denied")})
        if self.fail == "data":
            raise smtplib.SMTPDataError(451, b"not accepted")
        if self.fail == "unknown":
            raise smtplib.SMTPServerDisconnected("connection lost")
        return {}

    def close(self):
        self.calls.append("close")
        if self.fail == "close":
            raise OSError()


class WorkerTest(unittest.TestCase):
    def test_acknowledged_one_recipient_one_pdf(self):
        c = Client()
        self.assertEqual(smtp.submit(DATA, lambda _: c), smtp.ACK)
        self.assertEqual(c.calls, ["login", "send", "close"])

    def test_rejections_and_login_are_confirmed_not_sent(self):
        for reason in ("login", "recipient", "data"):
            c = Client(reason)
            self.assertEqual(smtp.submit(DATA, lambda _: c), smtp.NOT_SENT)
            self.assertEqual(c.calls[-1], "close")

    def test_disconnect_after_submission_is_unknown(self):
        c = Client("unknown")
        self.assertEqual(smtp.submit(DATA, lambda _: c), smtp.UNKNOWN)
        self.assertEqual(c.calls, ["login", "send", "close"])

    def test_close_failure_cannot_erase_ack(self):
        self.assertEqual(smtp.submit(DATA, lambda _: Client("close")), smtp.ACK)

    def test_invalid_input_never_connects(self):
        def fail(_):
            self.fail("unexpected connection")
        for patch in ({"recipient": "a@example.invalid\r\nBcc: b@example.invalid"}, {"port": 25}, {"pdf": "invalid"}, {"extra": True}):
            self.assertEqual(smtp.submit(dict(DATA, **patch), fail), smtp.NOT_SENT)


if __name__ == "__main__":
    unittest.main()
