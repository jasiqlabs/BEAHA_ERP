import importlib.util
import pathlib
import unittest

spec = importlib.util.spec_from_file_location('transport', pathlib.Path(__file__).resolve().parents[1] / 'runtime' / 'finance-imap.py')
m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
SENDER = 'Finance@example.invalid'
AUTH = b'Authentication-Results: mx.example.invalid; dkim=pass header.d=example.invalid; dmarc=pass header.from=example.invalid\r\n'
HEADER = b'From: Finance@example.invalid\r\n' + AUTH + b'\r\n'
RAW = HEADER[:-2] + b'Content-Type: text/plain; charset=utf-8\r\n\r\nDO ID   000-A\r\nNet Amount   15184.077\r\n'
REQ = {'account': {'host':'imap.example.invalid','username':'user@example.invalid','folder':'INBOX','authMode':'XOAUTH2','authservId':'mx.example.invalid','trustedIngress':True,'searchMode':'SENDER_ONLY'}, 'secret':'fixture-token','sender':SENDER,'doNumber':'000-A','limit':20}

class FakeIMAP:
    def __init__(self, raw=RAW, header=HEADER, ids=b'42'):
        self.raw=raw; self.header=header; self.ids=ids; self.calls=[]
    def select(self, folder, readonly=False):
        self.calls.append(('select',folder,readonly)); return 'OK',[b'1']
    def response(self, name): return name,[b'7']
    def uid(self, action,*args):
        self.calls.append((action,*args))
        if action=='SEARCH': return 'OK',[self.ids]
        uid, expr=args
        data=self.header if 'HEADER.FIELDS' in expr else self.raw
        return 'OK',[(f'1 (UID {uid} RFC822.SIZE {len(self.raw)} BODY[] {{{len(data)}}}'.encode(),data),b')']

class Tests(unittest.TestCase):
    def test_request_refuses_untrusted_account(self):
        self.assertEqual(m.parse_request(REQ),REQ)
        for a in [dict(REQ['account'],trustedIngress=False),dict(REQ['account'],host='https://example.invalid'),dict(REQ['account'],folder='INBOX\r\nDELETE')]:
            with self.assertRaises(m.Unavailable):m.parse_request(dict(REQ,account=a))
    def test_authentication_exact_authority_and_sender(self):
        self.assertTrue(m.authenticated(HEADER,SENDER,'mx.example.invalid'))
        for raw in [b'From: Finance@example.invalid\r\n\r\n',HEADER.replace(b'mx.example.invalid',b'forged.example.invalid'),HEADER.replace(b'dkim=pass',b'dkim=fail'),HEADER.replace(b'header.d=example.invalid',b'header.d=other.invalid'),HEADER.replace(b'header.from=example.invalid',b'header.from=other.invalid'),HEADER.replace(b'Finance@',b'Other@'),HEADER[:-2]+AUTH+b'\r\n',HEADER.replace(b'dkim=pass',b'dkim=pass; dkim=fail'),b'From: Other@example.invalid\r\n'+HEADER]:
            self.assertFalse(m.authenticated(raw,SENDER,'mx.example.invalid'),raw)
    def test_authentication_comments_do_not_override(self):
        self.assertTrue(m.authenticated(HEADER.replace(b'dkim=pass',b'dkim=pass (validated)'),SENDER,'mx.example.invalid'))
        self.assertFalse(m.authenticated(HEADER.replace(b'dkim=pass',b'dkim=fail (dkim=pass header.d=example.invalid)'),SENDER,'mx.example.invalid'))
    def test_malformed_authentication_properties_and_mime_headers_rejected(self):
        for value in [b'header.d=example.invalid(comment).evil', b'header.d=example.invalid header.d=other.invalid', b'header.d=example.invalid arbitrary']:
            self.assertFalse(m.authenticated(HEADER.replace(b'header.d=example.invalid',value),SENDER,'mx.example.invalid'))
        with self.assertRaises(Exception):m.decoded_parts(b'Content-Type: invalid\r\n\r\nabc',1024)
    def test_readonly_search_and_verified_body(self):
        conn=FakeIMAP(); result=m.retrieve(conn,REQ)['messages']; self.assertEqual(len(result),1); self.assertEqual(result[0]['revision'],'7:42'); self.assertEqual(result[0]['authentication'],'AUTHENTICATED'); self.assertEqual(conn.calls[0],('select','"INBOX"',True)); self.assertEqual(conn.calls[1],('SEARCH',None,'FROM','"Finance@example.invalid"')); self.assertIn('BODY.PEEK[]',conn.calls[3][-1]); self.assertEqual(m.base64.b64decode(result[0]['parts'][0]['base64']),b'DO ID   000-A\r\nNet Amount   15184.077\r\n')
    def test_indexed_mode_quotes_do_and_preserves_bounded_results(self):
        req = dict(REQ, account=dict(REQ['account'],searchMode='DO_IN_SEARCHABLE_TEXT'), doNumber='000-"A')
        self.assertEqual(m.parse_request(req),req)
        conn=FakeIMAP();m.retrieve(conn,req)
        self.assertEqual(conn.calls[1],('SEARCH',None,'FROM','"Finance@example.invalid"','TEXT','"000-'+chr(92)+'"A"'))
        with self.assertRaises(m.Unavailable):m.parse_request(dict(req,doNumber='é'))
    def test_rejected_sender_never_reads_body(self):
        conn=FakeIMAP(header=HEADER.replace(b'Finance@',b'Other@')); result=m.retrieve(conn,REQ)['messages']; self.assertEqual(result[0]['authentication'],'REJECTED'); self.assertEqual(result[0]['parts'],[]); self.assertEqual(len(conn.calls),3)
    def test_overflow_or_duplicate_never_reads_body(self):
        for ids in [b' '.join(str(x).encode() for x in range(1,22)),b'42 42']:
            conn=FakeIMAP(ids=ids)
            with self.assertRaises(m.Unavailable):m.retrieve(conn,REQ)
            self.assertEqual(len(conn.calls),2)
    def test_reauthentication_and_size_guard(self):
        conn=FakeIMAP(raw=RAW.replace(b'dkim=pass',b'dkim=fail'))
        with self.assertRaises(m.Unavailable):m.retrieve(conn,REQ)
    def test_strict_mime(self):
        parts,_=m.decoded_parts(b'Content-Type: multipart/mixed; boundary=X\r\n\r\n--X\r\nContent-Type: text/plain\r\n\r\nbody\r\n--X\r\nContent-Type: application/pdf\r\nContent-Transfer-Encoding: base64\r\n\r\nJVBERi0xLjcK\r\n--X--\r\n',1024)
        self.assertEqual([x['mediaType'] for x in parts],['text/plain','application/pdf'])
        for raw in [b'Content-Type: text/html\r\n\r\n<p>x</p>',b'Content-Type: application/pdf\r\nContent-Transfer-Encoding: base64\r\n\r\n%bad',b'Content-Type: text/plain\r\nContent-Transfer-Encoding: quoted-printable\r\n\r\nwrong=ZZ',b'Content-Type: text/plain; charset=iso-8859-1\r\n\r\nabc']:
            with self.assertRaises(Exception):m.decoded_parts(raw,1024)
    def test_actual_worker_rejects_invalid_input_without_network(self):
        import subprocess
        r=subprocess.run(['/usr/bin/python3','-I','-B',spec.origin],input=b'{"account":{}}',capture_output=True,timeout=3)
        self.assertEqual(r.returncode,1); self.assertEqual(r.stdout,b''); self.assertEqual(r.stderr,b'')

if __name__=='__main__':unittest.main()
