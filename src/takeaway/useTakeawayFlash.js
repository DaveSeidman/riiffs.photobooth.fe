import {useCallback,useEffect,useRef,useState} from 'react';
import {appConfig} from '../config.js';

export function useTakeawayFlash(photoId,role,onFlash) {
  const socket=useRef(null),listener=useRef(onFlash),lastSent=useRef(-Infinity);
  const [hasBooth,setHasBooth]=useState(false);
  listener.current=onFlash;
  useEffect(()=>{
    setHasBooth(false);lastSent.current=-Infinity;
    if(!photoId)return;
    let stopped=false,reconnect,initial,attempt=0,current;
    const connect=()=>{
      if(stopped)return;
      const url=new URL(appConfig.apiUrl);
      url.protocol=url.protocol==='https:'?'wss:':'ws:';
      url.pathname=`${url.pathname.replace(/\/$/,'')}/ws`;url.search='';url.hash='';
      current=new WebSocket(url);socket.current=current;
      const connection=current;
      connection.addEventListener('open',()=>{
        if(stopped){connection.close();return;}
        attempt=0;connection.send(JSON.stringify({type:'join',photoId,role,mode:'flashes'}));
      });
      connection.addEventListener('message',event=>{
        if(stopped)return;
        let message;try{message=JSON.parse(event.data);}catch{return;}
        if(['session','presence'].includes(message.type))setHasBooth(message.kiosks>0);
        if(message.type==='takeaway:flash' && role==='kiosk')listener.current?.(message);
      });
      connection.addEventListener('close',()=>{
        if(stopped)return;
        socket.current=null;setHasBooth(false);
        reconnect=setTimeout(connect,Math.min(10000,1000*2**attempt++));
      });
      connection.addEventListener('error',()=>connection.close());
    };
    // Avoid creating a throwaway connection during StrictMode's effect probe.
    initial=setTimeout(connect,0);
    return()=>{stopped=true;clearTimeout(initial);clearTimeout(reconnect);socket.current=null;current?.close();};
  },[photoId,role]);
  const flash=useCallback(value=>{
    const now=performance.now();
    if(role!=='phone'||socket.current?.readyState!==WebSocket.OPEN||socket.current.bufferedAmount>8192||now-lastSent.current<350)return;
    lastSent.current=now;
    socket.current.send(JSON.stringify({type:'takeaway:flash',...value}));
  },[role]);
  return {hasBooth,flash};
}
