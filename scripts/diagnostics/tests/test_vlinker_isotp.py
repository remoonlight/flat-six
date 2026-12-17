"""Manufacturer long-PDU grammar on a modeled UART, no head/vehicle calls."""
import re,unittest
from scripts.diagnostics.bench import FakeClock
from scripts.diagnostics.elm import ElmError,sf_can_hex
from scripts.diagnostics.vlinker_isotp import VlinkerIsoTpClient
from scripts.diagnostics.can_monitor import VLINKER_PROFILES
from scripts.diagnostics.tests.test_stn_isotp import Port
from scripts.diagnostics.tests.test_stn_swsg_coding import frames

class Peer(Port):
 def __init__(self,clock,chip):
  super().__init__(clock);name,prefix,versions=VLINKER_PROFILES[chip];version=sorted(versions)[0]
  self.overrides.update({'VTI':f'{name} v{version}\r>'.encode(),'VTVERS':f'MIC{chip} V{version}\r>'.encode(),'ATDPN':b'6\r>','VTPBRD':b'500000\r>'})
  self.pdus=[];self.parts=[];self.upload=None;self.reply=frames(0x78F,bytes.fromhex('6E04A1'));self.probe=lambda:None
 def write(self,data):
  command=data[:-1].decode();self.probe()
  if command.startswith('VT TP_RTS '):
   self.upload=int(command.split()[2].split(',')[0]);self.parts=[]
  elif command.startswith('VT TP_DT '):
   _,_,index,hx=command.split();assert int(index,16)==len(self.parts);self.parts.append(bytes.fromhex(hx))
  elif command=='VT TP_END':
   raw=b''.join(self.parts);assert len(raw)==self.upload;self.pdus.append(raw.hex().upper());self.overrides[command]=self.reply
  elif re.fullmatch(r'[0-9A-F]+',command):self.pdus.append(command);self.overrides[command]=self.reply
  return super().write(data)

class VlinkerIsoTpTests(unittest.TestCase):
 def opened(self,chip='3313',requests=None):
  clock=FakeClock();port=Peer(clock,chip);prefix=VLINKER_PROFILES[chip][1]
  requests=requests or {'2E04A1'+'A5'*137}
  c=VlinkerIsoTpClient(port,model='vLinker',device_id=prefix+('a'*64 if prefix=='usb:' else '001122334455'),allowed_requests=requests,guard=lambda:None,clock=clock.time,sleeper=clock.sleep)
  c.configure_pair(0x725,0x78F,30);self.addCleanup(c.close_restore);return c,port,clock
 def test_six_exact_products_use_device_segmenter_and_single_end(self):
  for chip in VLINKER_PROFILES:
   c,p,_=self.opened(chip);hx=next(iter(c._allowed));self.assertTrue(c.request(hx,30)['ok'])
   self.assertEqual(p.pdus,[hx]);self.assertEqual(len(p.parts),3);self.assertEqual(p.writes.count(b'VT TP_END\r'),1)
   self.assertFalse(any(b'STPX' in x or b'TP_ABORT' in x for x in p.writes))
 def test_direct_short_and_long_requests_do_not_inject_raw_can_framing(self):
  for count in (1,4,46):
   hx='2E04A1'+'A5'*count;c,p,_=self.opened(requests={hx});c.request(hx,30)
   self.assertEqual(p.pdus,[hx]);self.assertFalse(any(b'TP_RTS' in x for x in p.writes))
   with self.assertRaisesRegex(ElmError,'sf-request-length'):sf_can_hex('AA'*8)
 def test_pipeline_boundaries_include749_but_not750(self):
  for size in (50,51,749):
   hx='2E04A1'+'A5'*(size-3);c,p,_=self.opened(requests={hx});c.request(hx,30);self.assertEqual(p.pdus,[hx])
  with self.assertRaisesRegex(ElmError,'message-capacity'):self.opened(requests={'2E04A1'+'A5'*747})
 def test_upload_rejection_never_dispatches_end_or_retries(self):
  c,p,_=self.opened();p.overrides['VT TP_RTS 140,50']=b'?\r>';before=len(p.writes)
  with self.assertRaises(ElmError):c.request(next(iter(c._allowed)),30)
  self.assertEqual(p.pdus,[]);self.assertNotIn(b'VT TP_END\r',p.writes[before:]);self.assertTrue(p.closed)
  with self.assertRaises(ElmError):c.request(next(iter(c._allowed)),30)
 def test_missing_block_ack_never_replays_or_dispatches(self):
  c,p,_=self.opened();hx=next(iter(c._allowed));block=bytes.fromhex(hx)[:50].hex().upper();p.overrides['VT TP_DT 00 '+block]=b'ERROR\r>'
  with self.assertRaises(ElmError):c.request(hx,30)
  self.assertEqual(p.pdus,[]);self.assertEqual(sum(x.startswith(b'VT TP_DT 00 ') for x in p.writes),1)
 def test_pending_then_exact_positive_is_one_send_and_pending_only_freezes(self):
  c,p,_=self.opened();p.reply=frames(0x78F,bytes.fromhex('7F2E78'))[:-1]+frames(0x78F,bytes.fromhex('6E04A1'))
  self.assertTrue(c.request(next(iter(c._allowed)),30)['ok']);self.assertEqual(len(p.pdus),1)
  c,p,_=self.opened();p.reply=frames(0x78F,bytes.fromhex('7F2E78'))
  with self.assertRaises(ElmError):c.request(next(iter(c._allowed)),30)
  self.assertEqual(len(p.pdus),1);self.assertTrue(p.closed)
 def test_wrong_echo_foreign_reply_and_trailing_positive_freeze(self):
  for rx,hx in [(0x78F,'6E04A2'),(0x77A,'6E04A1'),(0x78F,'6E04A100'),(0x78F,'7F2E22')]:
   c,p,_=self.opened();p.reply=frames(rx,bytes.fromhex(hx))
   with self.assertRaises(ElmError):c.request(next(iter(c._allowed)),30)
   self.assertTrue(p.closed);self.assertEqual(len(p.pdus),1)
 def test_changed_identity_protocol_and_unallowed_request_stop_before_dispatch(self):
  for query,reply in [('VTI',b'vLinker MC v99.0.0\r>'),('ATDPN',b'A6\r>'),('VTPBRD',b'250000\r>')]:
   c,p,_=self.opened();p.overrides[query]=reply
   with self.assertRaises(ElmError):c.request(next(iter(c._allowed)),30)
   self.assertEqual(p.pdus,[])
  c,p,_=self.opened()
  with self.assertRaisesRegex(ElmError,'request-not-allowed'):c.request('22F190',30)
 def test_whole_upload_is_exclusive_and_close_cannot_interleave(self):
  c,p,_=self.opened();errors=[]
  def probe():
   if p.writes and p.writes[-1].startswith(b'VT TP_RTS '):
    p.probe=lambda:None
    for f in [lambda:c.request(next(iter(c._allowed)),30),lambda:c.configure_pair(0x725,0x78F,30)]:
     try:f()
     except ElmError as e:errors.append(str(e))
    self.assertEqual(c.close_restore(),{'errors':['close-in-progress']})
  p.probe=probe;c.request(next(iter(c._allowed)),30);self.assertEqual(errors,['stn-io-in-flight']*2)
 def test_short_uart_block_write_never_ends_upload_or_repeats(self):
  c,p,_=self.opened();write=p.write;sent=[]
  def partial(data):
   if data.startswith(b'VT TP_DT '):sent.append(data);return len(data)-1
   return write(data)
  p.write=partial
  with self.assertRaisesRegex(ElmError,'short-write'):c.request(next(iter(c._allowed)),30)
  self.assertEqual(len(sent),1);self.assertEqual(p.pdus,[]);self.assertTrue(p.closed)
 def test_deadline_expiring_during_upload_never_sends_end(self):
  c,p,clock=self.opened();write=p.write
  def late(data):
   result=write(data)
   if data.startswith(b'VT TP_DT '):clock.sleep(31)
   return result
  p.write=late
  with self.assertRaises(ElmError):c.request(next(iter(c._allowed)),30)
  self.assertEqual(p.pdus,[]);self.assertTrue(p.closed);self.assertNotIn(b'VT TP_END\r',p.writes)

if __name__=='__main__':unittest.main()
