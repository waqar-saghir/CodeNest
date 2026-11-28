import * as Y from 'yjs';
import { IndexeddbPersistence } from 'y-indexeddb';
const b64=b=>{let s='';for(const n of b)s+=String.fromCharCode(n);return btoa(s);};
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
export async function api(path,body){
  const res=await fetch(`/api${path}`,{method:body===undefined?'GET':'POST',credentials:'same-origin',headers:body===undefined?{}:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});
  let data;try{data=await res.json();}catch{throw new Error('The service is temporarily unavailable. Please retry.');}
  if(!res.ok){const e=new Error(data.error||'Request failed');e.status=res.status;throw e;}
  return data;
}
export function connectRoom(roomId,userId,onEvent){
  const doc=new Y.Doc(), persistence=new IndexeddbPersistence(`codenest:${userId}:${roomId}`,doc);
  let ws,closed=false,retry,timer,ping,sequence=0,saved=0,dirty=false,connected=false,backoff=500;
  const send=m=>{if(ws?.readyState===WebSocket.OPEN)ws.send(JSON.stringify(m));};
  // Persist every local Yjs operation in IndexedDB. Send merged state after 100ms;
  // a server acknowledgement is the only event labelled saved to the room.
  const flush=()=>{clearTimeout(timer);if(!connected||!dirty)return;send({type:'update',sequence,update:b64(Y.encodeStateAsUpdate(doc))});};
  doc.on('update',(_update,origin)=>{
    if(origin==='remote'||origin===persistence)return;
    sequence++;dirty=true;onEvent({type:'save-state',state:'Saving…'});
    clearTimeout(timer);timer=setTimeout(flush,100);
  });
  persistence.on('synced',()=>{if(doc.getText('code').length){dirty=true;sequence++;if(connected)flush();}});
  const open=()=>{
    if(closed)return;
    onEvent({type:'connection',state:'Connecting…'});
    ws=new WebSocket(`${location.protocol==='https:'?'wss:':'ws:'}//${location.host}/api/rooms/${roomId}/socket`);
    ws.onmessage=e=>{
      if(e.data==='pong')return;
      let m;try{m=JSON.parse(e.data);}catch{return;}
      if(m.type==='sync'){
        Y.applyUpdate(doc,bytes(m.update),'remote');connected=true;backoff=500;
        onEvent({type:'connection',state:'Connected'});onEvent(m);
        // Include offline changes (CRDT merge is idempotent) on every reconnect.
        dirty=true;sequence++;flush();
        clearInterval(ping);ping=setInterval(()=>{if(ws?.readyState===WebSocket.OPEN)ws.send('ping');},25000);
      }else if(m.type==='update')Y.applyUpdate(doc,bytes(m.update),'remote');
      else if(m.type==='saved'){
        saved=Math.max(saved,m.sequence);if(saved>=sequence){dirty=false;onEvent({type:'save-state',state:'Saved'});}
      }else onEvent(m);
    };
    ws.onclose=e=>{
      connected=false;clearInterval(ping);
      if(closed)return;
      if([4001,4003].includes(e.code)){onEvent({type:'connection',state:'Access ended'});onEvent({type:'error',error:'Your room access ended. Your device copy is still available to export.'});return;}
      onEvent({type:'connection',state:'Offline · edits kept on this device'});
      retry=setTimeout(open,backoff);backoff=Math.min(backoff*2,10000);
    };
    ws.onerror=()=>onEvent({type:'connection',state:'Connection interrupted · retrying'});
  };
  // Loading the device copy before connecting avoids duplicate starter insertion.
  persistence.whenSynced.then(open).catch(()=>{onEvent({type:'error',error:'Device storage is unavailable. Offline edits will not survive closing this page.'});open();});
  return {doc,send,close(){closed=true;clearTimeout(retry);clearTimeout(timer);clearInterval(ping);ws?.close();persistence.destroy();doc.destroy();}};
}
