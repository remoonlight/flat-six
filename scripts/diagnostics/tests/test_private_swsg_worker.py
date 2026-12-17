"""Real NDJSON worker lifecycle with explicitly modeled sessions and ownership.

No port, ECU, source recipe or production client is qualified by these fixtures.
The real reader thread must stop guarded work when its owner's input ends.
"""
from pathlib import Path
import json
import hashlib
import os
import queue
import subprocess
import sys
import tempfile
import threading
import time
import unittest


def peer(directory):
    from scripts.diagnostics import stn_swsg_coding as worker
    directory=Path(directory); scenario=(directory/'scenario').read_text(); lock=threading.Lock(); original_clock=time.monotonic
    (directory/'runtime.json').write_text(json.dumps(dict(modulePath=worker.__file__,moduleSha256=hashlib.sha256(Path(worker.__file__).read_bytes()).hexdigest(),
        models=['open_private_swsg_coding','require_swsg_recipe_steps','session methods and replies']),indent=2)+'\n')
    def log(event):
        with lock:
            with (directory/'events.jsonl').open('a') as out:
                out.write(json.dumps(dict(event=event))+'\n')
    class Input:
        def __iter__(self):
            try:
                yield from original_input
            finally:
                log('input-ended'); (directory/'input-ended').touch()
    original_input=sys.stdin; sys.stdin=Input()
    def wait(stage,guard):
        log(stage+'-waiting'); (directory/(stage+'-waiting')).touch()
        while not (directory/'continue').exists():
            guard(); time.sleep(.005)
        guard()
    class Session:
        profile={}; contract={}
        def __init__(self,guard):self.guard=guard;self._phase='opened'
        def snapshot(self):
            if scenario in ('queued','deadline-close'):wait('snapshot',self.guard)
            if scenario=='progress':time.monotonic=lambda:original_clock()+4
            self.guard();log('snapshot')
            if scenario=='deadline-close':time.monotonic=lambda:original_clock()+601
            if scenario=='past-600':
                time.monotonic=lambda:original_clock()+601;self.guard()
            return {}
        def metadata(self,*args):
            if scenario in ('metadata','oversize'):wait('metadata',self.guard)
            if scenario=='progress':
                time.monotonic=lambda:original_clock()+4
                for _ in range(4):self.guard()
            self.guard();log('metadata-dispatched');return {}
        def write_record(self,*args):
            if scenario=='write_record':wait('write_record',self.guard)
            self.guard();log('record-dispatched');return {}
        def abort(self):self._phase='failed';log('aborted');return None
        def close(self):self._phase='closed';log('closed');return dict(released=True,errors=[])
    def opening(request,guard):
        log('opening')
        if scenario=='opening':wait('opening',guard)
        if scenario=='progress':time.monotonic=lambda:original_clock()+2
        guard();log('opened');return Session(guard)
    worker.open_private_swsg_coding=opening
    if scenario=='idle':worker.PRIVATE_OWNER_IDLE_SECONDS=.05
    worker.require_swsg_recipe_steps=lambda *_:{k:dict(status='sourced',evidence='test-only-model') for k in
        ('session','access','F198','F199','record-write','readback','postcoding','exit-reset','failure')}
    worker._private_worker()


class PrivateSwsgWorkerTests(unittest.TestCase):
    def start(self,scenario):
        temp=tempfile.TemporaryDirectory(prefix='flat-six-worker-owner-');self.addCleanup(temp.cleanup)
        directory=Path(temp.name);(directory/'scenario').write_text(scenario)
        env={**os.environ,'PYTHONDONTWRITEBYTECODE':'1','PYTHONIOENCODING':'utf-8'}
        process=subprocess.Popen([sys.executable,'-B','-m','scripts.diagnostics.tests.test_private_swsg_worker','--peer',str(directory)],
            stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,env=env,bufsize=1)
        output=queue.Queue()
        def read_output():
            try:
                for line in process.stdout:output.put(line)
            finally:output.put(None)
        reader=threading.Thread(target=read_output,daemon=True);reader.start()
        process.fixture_output=output;process.fixture_reader=reader;process.fixture_messages=[]
        def cleanup():
            if process.poll() is None:process.kill();process.wait(timeout=5)
            reader.join(timeout=5)
            for stream in (process.stdin,process.stdout,process.stderr):
                if not stream.closed:stream.close()
        self.addCleanup(cleanup)
        return process,directory
    def send(self,process,doc):
        process.stdin.write(json.dumps(doc)+'\n');process.stdin.flush()
    def read(self,process):
        try:line=process.fixture_output.get(timeout=8)
        except queue.Empty:self.fail('worker response timed out')
        if not line:self.fail('worker exited without response; exit='+str(process.poll()))
        doc=json.loads(line);process.fixture_messages.append(doc);return doc
    def marker(self,directory,name,process):
        end=time.monotonic()+8
        while not (directory/name).exists() and time.monotonic()<end:
            if process.poll() is not None:break
            time.sleep(.005)
        self.assertTrue((directory/name).exists(),f'missing {name}; exit={process.poll()}')
    def finish(self,process,directory):
        process.wait(timeout=8);process.fixture_reader.join(timeout=8);self.assertFalse(process.fixture_reader.is_alive())
        lines=[]
        while not process.fixture_output.empty():
            line=process.fixture_output.get_nowait()
            if line is not None:lines.append(line)
        remaining=''.join(lines);stderr=process.stderr.read()
        self.assertEqual(process.returncode,0,stderr)
        events=[json.loads(line)['event'] for line in (directory/'events.jsonl').read_text().splitlines()]
        evidence=os.environ.get('PORSCHE981_WORKER_OWNER_CHECK_OUTPUT')
        if evidence:
            target=Path(evidence);target.mkdir(parents=True,exist_ok=True)
            (target/(self._testMethodName+'.json')).write_text(json.dumps(dict(events=events,receivedOutput=process.fixture_messages,remainingOutput=remaining,stderr=stderr,runtime=json.loads((directory/'runtime.json').read_text()),
                realSubprocessAndInputPipeUsed=True,sessionAndRecipeAndRepliesExplicitModels=True,deviceIO=False,vehicleIO=False),indent=2)+'\n')
        return events
    def open(self,scenario):
        process,directory=self.start(scenario)
        self.send(process,dict(deviceId='test-only',vehicleHash='test-only'))
        self.assertTrue(self.read(process)['ready']);return process,directory
    def assert_ended_during(self,stage):
        process,directory=self.open(stage)
        method='metadata' if stage=='metadata' else 'write_record'
        self.send(process,dict(id=1,method=method,args=['testerIdentity',{}] if method=='metadata' else [{}]))
        self.marker(directory,stage+'-waiting',process);process.stdin.close()
        self.marker(directory,'input-ended',process);(directory/'continue').touch()
        events=self.finish(process,directory)
        self.assertNotIn('metadata-dispatched',events);self.assertNotIn('record-dispatched',events)
        self.assertEqual(events.count('closed'),1)
    def test_owner_eof_during_metadata_prevents_dispatch(self):self.assert_ended_during('metadata')
    def test_owner_eof_during_record_step_prevents_dispatch(self):self.assert_ended_during('write_record')
    def test_owner_eof_during_opening_prevents_open_completion(self):
        process,directory=self.start('opening');self.send(process,dict(deviceId='test-only',vehicleHash='test-only'))
        self.marker(directory,'opening-waiting',process);process.stdin.close();self.marker(directory,'input-ended',process)
        (directory/'continue').touch();events=self.finish(process,directory);self.assertNotIn('opened',events)
    def test_full_queue_cannot_delay_owner_end_guard(self):
        process,directory=self.open('queued');self.send(process,dict(id=1,method='snapshot',args=[]))
        self.marker(directory,'snapshot-waiting',process)
        self.send(process,dict(id=2,method='metadata',args=['testerIdentity',{}]))
        self.send(process,dict(id=3,method='write_record',args=[{}]));process.stdin.close()
        self.marker(directory,'input-ended',process);(directory/'continue').touch();events=self.finish(process,directory)
        self.assertNotIn('metadata-dispatched',events);self.assertNotIn('record-dispatched',events)
        self.assertEqual(events.count('closed'),1)
    def test_oversize_reader_end_stops_current_guarded_step(self):
        process,directory=self.open('oversize');self.send(process,dict(id=1,method='metadata',args=['testerIdentity',{}]))
        self.marker(directory,'metadata-waiting',process);process.stdin.write('X'*2_000_001+'\n');process.stdin.flush()
        self.marker(directory,'input-ended',process);(directory/'continue').touch();process.stdin.close()
        events=self.finish(process,directory);self.assertNotIn('metadata-dispatched',events);self.assertEqual(events.count('closed'),1)
    def test_initial_eof_opens_no_session(self):
        process,directory=self.start('initial');process.stdin.close();self.marker(directory,'input-ended',process)
        events=self.finish(process,directory);self.assertNotIn('opening',events);self.assertNotIn('closed',events)
    def test_live_owner_can_finish_serial_steps_and_explicit_close(self):
        process,directory=self.open('healthy')
        for i,(method,args) in enumerate([('snapshot',[]),('metadata',['testerIdentity',{}]),('write_record',[{}]),('close',[])],1):
            self.send(process,dict(id=i,method=method,args=args));reply=self.read(process)
            self.assertTrue(reply['ok'],reply);self.assertEqual(reply['id'],i)
        process.stdin.close();events=self.finish(process,directory)
        self.assertEqual(events.count('metadata-dispatched'),1);self.assertEqual(events.count('record-dispatched'),1)
        self.assertEqual(events.count('closed'),1);self.assertNotIn('aborted',events)
    def test_queued_close_cleanup_is_not_cancelled_by_business_deadline(self):
        process,directory=self.open('deadline-close');self.send(process,dict(id=1,method='snapshot',args=[]))
        self.marker(directory,'snapshot-waiting',process)
        self.send(process,dict(id=2,method='close',args=[]));(directory/'continue').touch()
        first=self.read(process);second=self.read(process);process.stdin.close();events=self.finish(process,directory)
        self.assertTrue(first.get('ok'),first);self.assertTrue(second.get('ok'),second)
        self.assertEqual(second.get('id'),2);self.assertEqual(events.count('closed'),1);self.assertNotIn('aborted',events)
    def test_progress_is_throttled_and_bound_to_open_then_current_rpc(self):
        process,directory=self.start('progress');self.send(process,dict(deviceId='test-only',vehicleHash='test-only'))
        self.assertEqual(self.read(process),dict(progress=True,id=0,sequence=1));self.assertTrue(self.read(process)['ready'])
        self.send(process,dict(id=7,method='metadata',args=['testerIdentity',{}]))
        self.assertEqual(self.read(process),dict(progress=True,id=7,sequence=2));reply=self.read(process)
        self.assertEqual(reply['id'],7);self.assertTrue(reply['ok'])
        self.send(process,dict(id=8,method='close',args=[]));closed=self.read(process);self.assertEqual(closed['id'],8)
        process.stdin.close();events=self.finish(process,directory);self.assertEqual(events.count('closed'),1)
    def test_active_work_past_600_is_not_a_collection_deadline(self):
        process,directory=self.open('past-600');self.send(process,dict(id=1,method='snapshot',args=[]))
        self.assertEqual(self.read(process),dict(progress=True,id=1,sequence=1));reply=self.read(process);self.assertTrue(reply['ok'])
        self.send(process,dict(id=2,method='close',args=[]));self.assertTrue(self.read(process)['ok'])
        process.stdin.close();events=self.finish(process,directory);self.assertNotIn('aborted',events)
    def test_idle_owner_wait_is_bounded_independently(self):
        process,directory=self.open('idle');failed=self.read(process)
        self.assertFalse(failed['ready']);self.assertEqual(failed['error'],'swsg-private-owner-idle-timeout')
        process.stdin.close();events=self.finish(process,directory);self.assertEqual(events.count('closed'),1)
        self.assertNotIn('metadata-dispatched',events);self.assertNotIn('record-dispatched',events)


if __name__=='__main__':
    if len(sys.argv)==3 and sys.argv[1]=='--peer':peer(sys.argv[2])
    else:unittest.main()
