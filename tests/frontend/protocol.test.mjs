import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const frontendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const html = fs.readFileSync(path.join(frontendRoot, 'index.html'), 'utf8');
const script = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]).find(s => s.trim());
assert.ok(script, 'inline frontend script exists');
function extract(start, end) {
  const i = script.indexOf(start);
  assert.notEqual(i, -1, `function start exists: ${start}`);
  const j = script.indexOf(end, i);
  assert.notEqual(j, -1, `function end exists: ${end}`);
  return script.slice(i, j).trim();
}
const decode = extract('function decodeWebSocketJson(', 'function openLiveSocket(');
const textTurn = extract('function makeTextTurn(', 'async function startWelcomeVoice(');
const open = extract('function openLiveSocket(', 'async function ensureLiveSession(');
const unexpected = extract('function handleUnexpectedClose(', 'function executeLiveTool(');
const toolHandler = extract('function executeLiveTool(', 'function handleLiveMessage(');
const liveMessage = extract('function handleLiveMessage(', 'function base64ToBytes(');
const pcm = extract('function sendPcmFrame(', 'function appendFallbackPcm(');

const sockets = [];
const timers = new Map();
let timerId = 0;
class MockWebSocket {
  static OPEN = 1;
  constructor(url) { this.url=url; this.readyState=0; this.binaryType='blob'; this.handlers={}; this.sent=[]; sockets.push(this); }
  addEventListener(name, fn) { (this.handlers[name] ||= []).push(fn); }
  emit(name, data={}) { for (const fn of this.handlers[name]||[]) fn(data); }
  send(data) { if (this.readyState!==1) throw new Error('not open'); this.sent.push(data); }
  close() { this.readyState=3; this.emit('close',{code:1000,reason:'closed'}); }
}
let liveSocket=null,liveReady=false,connectingSocket=null,openingSocketPromise=null;
let liveSessionHandle=null,intentionalSocketClose=false,isRecording=false,turnInProgress=false,refreshInProgress=false;
let resetCount=0,busyValues=[],errors=[],stopCount=0,sentFrames=[],shouldFailToolResponse=false;
const context={
  WS_URL:'wss://test.invalid/ws', WebSocket:MockWebSocket,
  setTimeout(fn){const id=++timerId;timers.set(id,fn);return id;},
  clearTimeout(id){timers.delete(id);},
  console,
  liveSocket,liveReady,connectingSocket,openingSocketPromise,liveSessionHandle,intentionalSocketClose,
  isRecording,turnInProgress,refreshInProgress,
  handleLiveMessage(){},
  resetRecordingUI(){resetCount++;}, setBusy(v){busyValues.push(v);}, showError(v){errors.push(v);},
  resolveTurnWaiters(){}, clearPlayback(){},
  stopRecording(){stopCount++;},
  sendLive(v){if(shouldFailToolResponse)throw new Error('socket closed');sentFrames.push(v);}, pcmToBase64(){return 'AA=='},
};
vm.createContext(context);
vm.runInContext(`${decode}\n${textTurn}\n${open}\n${unexpected}\n${toolHandler}\n${liveMessage}\n${pcm}\nglobalThis.api={openLiveSocket,handleUnexpectedClose,sendPcmFrame,makeTextTurn,executeLiveTool,handleLiveToolCall,handleLiveToolCallCancellation,handleLiveMessage};`,context);

const textMessage=context.api.makeTextTurn('Welcome to DRUKMA');
assert.deepEqual(JSON.parse(JSON.stringify(textMessage)),{clientContent:{turns:[{role:'user',parts:[{text:'Welcome to DRUKMA'}]}],turnComplete:true}});

// Successful setup and duplicate callers share exactly one pending socket.
const p1=context.api.openLiveSocket(null);
const p2=context.api.openLiveSocket(null);
assert.equal(p1,p2,'concurrent open attempts share the same promise');
assert.equal(sockets.length,1,'only one WebSocket is created');
const ws=sockets[0];
assert.equal(ws.binaryType,'arraybuffer');
ws.readyState=1; ws.emit('open');
assert.equal(ws.sent.length,1);
const setup=JSON.parse(ws.sent[0]);
assert.deepEqual(Object.keys(setup),['setup']);
assert.deepEqual(setup.setup.generationConfig.responseModalities,['AUDIO']);
ws.emit('message',{data:JSON.stringify({setupComplete:{}})});
const resolved=await p1;
assert.equal(resolved,ws);
assert.equal(context.liveSocket,ws);
assert.equal(context.liveReady,true);
assert.equal(context.connectingSocket,null);
await Promise.resolve();
assert.equal(context.openingSocketPromise,null);

// Failed setup must clear the pending socket and permit a clean retry.
const p3=context.api.openLiveSocket(null);
const ws2=sockets[1];
ws2.emit('close',{code:1006,reason:'provider rejected'});
await assert.rejects(p3,/closed during setup/);
await Promise.resolve();
assert.equal(context.connectingSocket,null);
assert.equal(context.openingSocketPromise,null);

// Timeout cleanup must also clear the stale connectingSocket reference.
const p4=context.api.openLiveSocket(null);
const ws3=sockets[2];
const timeoutEntry=[...timers.entries()][0];
assert.ok(timeoutEntry,'connection timeout is registered');
timeoutEntry[1]();
await assert.rejects(p4,/TIMEOUT/);
await Promise.resolve();
assert.equal(context.connectingSocket,null);
assert.equal(context.openingSocketPromise,null);

// A socket loss during recording must stop capture and show a useful error.
context.isRecording=true;
context.api.handleUnexpectedClose({code:1006,reason:'network lost'});
assert.equal(resetCount,1);
assert.deepEqual(busyValues,[false]);
assert.match(errors.at(-1),/while you were speaking/);

// Audio frames are never silently dropped when the socket is not ready.
context.isRecording=true;
context.liveSocket=null; context.liveReady=false;
context.api.sendPcmFrame(new ArrayBuffer(4));
assert.equal(stopCount,1);
assert.match(errors.at(-1),/interrupted while you were speaking/);

// Connected audio frames are sent in the exact JSON envelope expected by Worker.
context.isRecording=true;
context.liveSocket=ws; context.liveReady=true; ws.readyState=1;
context.api.sendPcmFrame(new ArrayBuffer(4));
assert.equal(sentFrames.length,1);
assert.equal(sentFrames[0].realtimeInput.audio.mimeType,'audio/pcm;rate=16000');
assert.equal(sentFrames[0].realtimeInput.audio.data,'AA==');
assert.deepEqual(JSON.parse(JSON.stringify(context.api.executeLiveTool('diagnostic_echo',{nonce:'DRUKMA_TEST_01'}))),{status:'ok',echo:'DRUKMA_TEST_01'});
assert.deepEqual(JSON.parse(JSON.stringify(context.api.executeLiveTool('diagnostic_echo',{nonce:42}))),{error:'Invalid diagnostic arguments.'});
assert.deepEqual(JSON.parse(JSON.stringify(context.api.executeLiveTool('diagnostic_echo',{nonce:'   '}))),{error:'Invalid diagnostic arguments.'});
assert.deepEqual(JSON.parse(JSON.stringify(context.api.executeLiveTool('diagnostic_echo',{nonce:'OK',extra:true}))),{error:'Invalid diagnostic arguments.'});
assert.deepEqual(JSON.parse(JSON.stringify(context.api.executeLiveTool('not_allowed',{}))),{error:'This function is not available.'});
context.api.handleLiveToolCall({functionCalls:[{id:'call_test_1',name:'diagnostic_echo',args:{nonce:'DRUKMA_TEST_01'}}]});
assert.deepEqual(JSON.parse(JSON.stringify(sentFrames.at(-1))),{toolResponse:{functionResponses:[{id:'call_test_1',name:'diagnostic_echo',response:{status:'ok',echo:'DRUKMA_TEST_01'}}]}});
context.api.handleLiveMessage({toolCall:{functionCalls:[{id:'call_test_2',name:'diagnostic_echo',args:{nonce:'ROUND_TRIP_OK'}}]}});
assert.deepEqual(JSON.parse(JSON.stringify(sentFrames.at(-1))),{toolResponse:{functionResponses:[{id:'call_test_2',name:'diagnostic_echo',response:{status:'ok',echo:'ROUND_TRIP_OK'}}]}});
context.api.handleLiveMessage({toolCall:{functionCalls:[
  {id:'call_multi_1',name:'diagnostic_echo',args:{nonce:'ONE'}},
  {id:'call_multi_2',name:'diagnostic_echo',args:{nonce:'TWO'}}
]}});
assert.deepEqual(JSON.parse(JSON.stringify(sentFrames.at(-1))),{toolResponse:{functionResponses:[
  {id:'call_multi_1',name:'diagnostic_echo',response:{status:'ok',echo:'ONE'}},
  {id:'call_multi_2',name:'diagnostic_echo',response:{status:'ok',echo:'TWO'}}
]}});
assert.equal(context.api.handleLiveToolCallCancellation({ids:['call_pending_1']}),true);
assert.equal(context.api.handleLiveToolCallCancellation({ids:[null]}),false);
context.api.handleLiveMessage({toolCallCancellation:{ids:['call_cancelled_1']}});
const invalidCallSocket={close(code){this.closeCode=code;}};
context.liveSocket=invalidCallSocket;context.liveReady=true;context.turnInProgress=true;
context.api.handleLiveToolCall({functionCalls:[{id:'',name:'diagnostic_echo',args:{nonce:'BAD'}}]});
assert.equal(invalidCallSocket.closeCode,1011,'malformed calls fail closed');
assert.equal(context.liveSocket,null);
assert.match(errors.at(-1),/function-call exchange/);
const sendFailureSocket={close(code){this.closeCode=code;}};
context.liveSocket=sendFailureSocket;context.liveReady=true;context.turnInProgress=true;
shouldFailToolResponse=true;
context.api.handleLiveToolCall({functionCalls:[{id:'call_send_failure',name:'diagnostic_echo',args:{nonce:'SEND_FAIL'}}]});
shouldFailToolResponse=false;
assert.equal(sendFailureSocket.closeCode,1011,'failed tool responses close the broken session');
assert.equal(context.liveSocket,null);



console.log('PASS: duplicate connection attempts share one WebSocket');
console.log('PASS: setup frame matches Worker protocol');
console.log('PASS: text prompts use a completed clientContent turn');
console.log('PASS: setup success promotes socket and clears pending state');
console.log('PASS: early close clears pending state and allows retry');
console.log('PASS: timeout clears pending state and allows retry');
console.log('PASS: disconnect during recording stops microphone and reports failure');
console.log('PASS: audio is not silently dropped when socket is unavailable');
console.log('PASS: PCM frame envelope matches Worker protocol');
