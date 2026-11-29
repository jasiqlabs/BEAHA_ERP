"""Bounded read-only IMAP transport. No logging, raw messages or network URLs from UI.
Run only for an operator-verified RFC 8601 receiving trust boundary.
"""
import base64
import imaplib
import json
import re
import ssl
import sys
from email import policy
from email.parser import BytesParser

MAX_RAW = 16 * 1024 * 1024
MAX_DOCS = 10 * 1024 * 1024
MAX_HEADER = 65536
MAX_MESSAGES = 20

class Unavailable(Exception):
    pass

def need(ok):
    if not ok:
        raise Unavailable()

class BoundedIMAP(imaplib.IMAP4_SSL):
    def __init__(self, *args, **kwargs):
        self.remaining = MAX_RAW + 2 * 1024 * 1024
        self.literal_cap = MAX_RAW
        super().__init__(*args, **kwargs)

    def read(self, size):
        need(0 <= size <= self.remaining and size <= self.literal_cap)
        value = super().read(size)
        self.remaining -= len(value)
        need(len(value) == size)
        return value

    def readline(self):
        # Limit individual protocol lines before allocating unbounded data.
        line = self.file.readline(min(65536, self.remaining + 1))
        need(bool(line) and line.endswith(b'\n') and len(line) <= self.remaining and len(line) < 65536)
        self.remaining -= len(line)
        return line

def exact(obj, keys):
    need(type(obj) is dict and set(obj) == set(keys))
    return obj

def domain(value):
    need(isinstance(value, str) and len(value) <= 253 and '.' in value and all(re.fullmatch(r'[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?', p) for p in value.split('.')))
    return value

def sender(value):
    need(isinstance(value, str) and len(value) <= 254 and re.fullmatch(r"[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+", value))
    local, d = value.rsplit('@', 1)
    need(len(local) <= 64 and not local.startswith('.') and not local.endswith('.') and '..' not in local)
    domain(d)
    return value

def parse_request(obj):
    exact(obj, ['account', 'secret', 'sender', 'doNumber', 'limit'])
    a = exact(obj['account'], ['host', 'username', 'folder', 'authMode', 'authservId', 'trustedIngress', 'searchMode'])
    domain(a['host']); domain(a['authservId'])
    need(a['trustedIngress'] is True and a['authMode'] in ('XOAUTH2', 'APP_PASSWORD'))
    need(isinstance(a['username'], str) and 0 < len(a['username']) <= 254 and all(33 <= ord(c) < 127 for c in a['username']))
    need(isinstance(a['folder'], str) and re.fullmatch(r'[A-Za-z0-9 _./-]{1,128}', a['folder']))
    need(isinstance(obj['secret'], str) and 0 < len(obj['secret']) <= 4096 and all(32 <= ord(c) < 127 for c in obj['secret']))
    need(type(obj['limit']) is int and 1 <= obj['limit'] <= MAX_MESSAGES)
    sender(obj['sender'])
    need(a['searchMode'] in ('SENDER_ONLY', 'DO_IN_SEARCHABLE_TEXT'))
    ref = obj['doNumber']
    need(isinstance(ref, str) and 0 < len(ref) <= 256 and ref == ref.strip() and all(ord(c) >= 32 and ord(c) != 127 for c in ref))
    if a['searchMode'] == 'DO_IN_SEARCHABLE_TEXT': need(all(ord(c) < 127 for c in ref))
    return obj

def strip_comments(value):
    # RFC 8601 conservative subset: discard balanced comments, reject quotes,
    # escapes and unbalanced comments rather than interpreting ambiguous syntax.
    out = []
    depth = 0
    for c in value:
        if c in '\\"':
            raise Unavailable()
        if c == '(':
            depth += 1
            need(depth <= 8)
        elif c == ')':
            need(depth > 0)
            depth -= 1
            if not depth:
                out.append(' ')
        elif not depth:
            out.append(c)
    need(depth == 0)
    return ''.join(out)

def authenticated(raw, expected, authserv):
    """Trust only the separately verified receiving MTA's result. No trust
    based on arbitrary From, Received or sender-controlled result headers."""
    try:
        need(len(raw) <= MAX_HEADER)
        msg = BytesParser(policy=policy.default).parsebytes(raw, headersonly=True)
        need(not msg.defects)
        froms = msg.get_all('From', [])
        if len(froms) != 1 or froms[0].defects or len(froms[0].addresses) != 1 or any(g.display_name is not None for g in froms[0].groups):
            return False
        addr = froms[0].addresses[0]
        actual = addr.username + '@' + addr.domain.lower()
        if actual != expected:
            return False
        results = []
        for h in msg.get_all('Authentication-Results', []):
            value = str(h)
            # Select the authority token BEFORE discarding comments; no prefix matching.
            token = value.split(';', 1)[0].strip().split()
            if token and token[0].lower() == authserv:
                results.append(value)
        if len(results) != 1:
            return False
        fields = strip_comments(results[0]).split(';')
        need(fields[0].strip().lower() == authserv)
        d = expected.rsplit('@', 1)[1]
        passed = {'dkim': [], 'dmarc': []}
        for f in fields[1:]:
            words = f.strip().split()
            if not words:
                continue
            match = re.fullmatch(r'(dkim|dmarc)(?:/1)?=([a-z]+)', words[0], re.I)
            if not match:
                # A malformed DKIM/DMARC declaration is not ignored.
                need(not re.match(r'^(dkim|dmarc)\b', words[0], re.I))
                continue
            method, result = [x.lower() for x in match.groups()]
            prop = 'header.d' if method == 'dkim' else 'header.from'
            props = {}
            for word in words[1:]:
                key, sep, value = word.partition('=')
                key = key.lower()
                need(bool(sep) and bool(value) and re.fullmatch(r'[a-z][a-z0-9_-]*\.[a-z][a-z0-9_-]*', key) and key not in props)
                props[key] = value
            passed[method].append(result == 'pass' and props.get(prop, '').lower() == d)
        return passed == {'dkim': [True], 'dmarc': [True]}
    except (Unavailable, ValueError, AttributeError, TypeError):
        return False

def decoded_parts(raw, remaining):
    msg = BytesParser(policy=policy.default).parsebytes(raw)
    leaves = []
    def visit(part, depth):
        need(depth <= 8 and not part.defects)
        for name in ('Content-Type', 'Content-Transfer-Encoding', 'Content-Disposition'):
            headers = part.get_all(name, [])
            need(len(headers) <= 1 and all(not h.defects for h in headers))
        if part.is_multipart():
            need(part.get_content_type() in ('multipart/mixed', 'multipart/alternative'))
            children = part.get_payload()
            need(isinstance(children, list) and 1 <= len(children) <= 2)
            for child in children:
                visit(child, depth + 1)
            return
        need(len(leaves) < 2 and not part.get_all('Content-Type', [])[1:] and not part.get_all('Content-Transfer-Encoding', [])[1:])
        media = part.get_content_type()
        need(media in ('application/pdf', 'text/plain'))
        cte = str(part.get('Content-Transfer-Encoding', '7bit')).lower().strip()
        need(cte in ('7bit', '8bit', 'base64', 'quoted-printable'))
        if cte == 'base64':
            payload = part.get_payload()
            need(isinstance(payload, str))
            data = base64.b64decode(re.sub(r'[\r\n \t]', '', payload), validate=True)
        else:
            if cte == 'quoted-printable':
                payload = part.get_payload()
                need(isinstance(payload, str) and not re.search(r'=(?![0-9A-Fa-f]{2}|\r?\n)', payload))
            data = part.get_payload(decode=True)
            if cte == '7bit':
                need(isinstance(data, bytes) and all(b < 128 for b in data))
        need(isinstance(data, bytes) and not part.defects)
        if media == 'text/plain':
            charset = part.get_content_charset('us-ascii')
            need(charset.lower() in ('utf-8', 'us-ascii', 'ascii'))
            data.decode('utf-8' if charset.lower() == 'utf-8' else 'ascii', errors='strict')
            need(0 < len(data) <= 256 * 1024)
        else:
            need(8 <= len(data) <= 5 * 1024 * 1024 and data.startswith(b'%PDF-'))
        nonlocal remaining
        remaining -= len(data)
        need(remaining >= 0)
        leaves.append({'mediaType': media, 'base64': base64.b64encode(data).decode('ascii')})
    visit(msg, 0)
    need(1 <= len(leaves) <= 2)
    return leaves, remaining

def command(conn, name, *args):
    status, data = conn.uid(name, *args)
    need(status == 'OK' and isinstance(data, list))
    return data

def fetch_literal(conn, uid, section, cap):
    if isinstance(conn, BoundedIMAP): conn.literal_cap = cap
    data = command(conn, 'FETCH', uid, '(UID RFC822.SIZE ' + section + ')')
    records = [x for x in data if isinstance(x, tuple)]
    need(len(data) == 2 and len(records) == 1 and len(records[0]) == 2 and data[1] == b')')
    meta, body = records[0]
    need(isinstance(meta, bytes) and isinstance(body, bytes) and len(body) <= cap)
    # FETCH response must identify the requested UID and exact literal length.
    ids = re.findall(rb'\bUID ([0-9]+)\b', meta)
    sizes = re.findall(rb'\bRFC822\.SIZE ([0-9]+)\b', meta)
    literal = re.search(rb'\{([0-9]+)\}$', meta)
    need(ids == [uid.encode('ascii')] and len(sizes) == 1 and literal and int(literal[1]) == len(body))
    size = int(sizes[0]); need(0 < size <= MAX_RAW)
    return body, size

def retrieve(conn, req):
    a = req['account']; expected = req['sender']; limit = req['limit']
    status, _ = conn.select('"' + a['folder'] + '"', readonly=True)
    need(status == 'OK')
    _, validity = conn.response('UIDVALIDITY')
    need(isinstance(validity, list) and len(validity) == 1 and isinstance(validity[0], bytes) and re.fullmatch(rb'[1-9][0-9]{0,9}', validity[0]))
    epoch = validity[0].decode('ascii')
    # Sender-only search is conservative for PDF-only DO values that IMAP TEXT
    # cannot index reliably. Never truncate a candidate set or guess precedence.
    criteria = ['FROM', '"' + expected + '"']
    if a['searchMode'] == 'DO_IN_SEARCHABLE_TEXT':
        # Enabled only after verifying this provider's DO is searchable in
        # message text. IMAP does not guarantee searching PDF contents.
        ref = req['doNumber'].replace(chr(92), chr(92) * 2).replace(chr(34), chr(92) + chr(34))
        criteria += ['TEXT', '"' + ref + '"']
    found = command(conn, 'SEARCH', None, *criteria)
    need(len(found) == 1 and isinstance(found[0], bytes))
    ids = found[0].split(); need(len(ids) <= limit and len(set(ids)) == len(ids))
    remaining = MAX_DOCS; raw_remaining = MAX_RAW; messages = []
    for value in ids:
        need(re.fullmatch(rb'[1-9][0-9]{0,9}', value))
        uid = value.decode('ascii')
        header, size = fetch_literal(conn, uid, 'BODY.PEEK[HEADER.FIELDS (FROM AUTHENTICATION-RESULTS)]', MAX_HEADER)
        if not authenticated(header, expected, a['authservId']):
            messages.append({'messageId': uid, 'revision': epoch + ':' + uid, 'authentication': 'REJECTED', 'authenticatedSender': None, 'parts': []})
            continue
        need(size <= raw_remaining)
        full, full_size = fetch_literal(conn, uid, 'BODY.PEEK[]', size)
        need(full_size == size and len(full) == size)
        raw_remaining -= size
        # Validate full-message header again; a malformed or changed source is
        # a lookup failure rather than a skipped possibly matching message.
        separated = re.split(rb'\r?\n\r?\n', full, maxsplit=1)
        need(len(separated) == 2)
        head = separated[0] + b'\r\n\r\n'
        need(authenticated(head, expected, a['authservId']))
        parts, remaining = decoded_parts(full, remaining)
        messages.append({'messageId': uid, 'revision': epoch + ':' + uid, 'authentication': 'AUTHENTICATED', 'authenticatedSender': expected, 'parts': parts})
    return {'messages': messages}

def execute(req):
    req = parse_request(req)
    a = req['account']; context = ssl.create_default_context(); context.minimum_version = ssl.TLSVersion.TLSv1_2
    conn = BoundedIMAP(a['host'], 993, ssl_context=context, timeout=4)
    try:
        if a['authMode'] == 'XOAUTH2':
            token = ('user=' + a['username'] + '\x01auth=Bearer ' + req['secret'] + '\x01\x01').encode('ascii')
            sent = False
            def response(_):
                nonlocal sent
                if sent: return b''
                sent = True
                return token
            status, _ = conn.authenticate('XOAUTH2', response)
        else:
            status, _ = conn.login('\"' + a['username'].replace('\\', '\\\\').replace('\"', '\\\"') + '\"', req['secret'])
        need(status == 'OK')
        return retrieve(conn, req)
    finally:
        # No CLOSE/EXPUNGE; terminate read-only session even on protocol errors.
        try: conn.shutdown()
        except Exception: pass

if __name__ == '__main__':
    try:
        data = sys.stdin.buffer.read(32769); need(len(data) <= 32768)
        result = execute(json.loads(data))
        output = json.dumps(result, separators=(',', ':')).encode('utf-8')
        need(len(output) <= 14 * 1024 * 1024)
        sys.stdout.buffer.write(output)
    except Exception:
        sys.exit(1)
