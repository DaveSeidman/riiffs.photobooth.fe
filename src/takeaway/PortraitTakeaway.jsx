import {useEffect,useRef,useState} from 'react';
import {appConfig} from '../config.js';
import {track} from '../lib/analytics.js';
import {assetUrl} from '../api.js';
import './portraitTakeaway.css';
import {useTakeawayFlash} from './useTakeawayFlash.js';

export default function PortraitTakeaway({photoId}) {
  const [portrait,setPortrait]=useState(null),[error,setError]=useState('');
  const [waiting,setWaiting]=useState(false),[retry,setRetry]=useState(0);
  const [sharing,setSharing]=useState(false),[message,setMessage]=useState('');
  const tap=useRef(null);
  const visit=useRef(null);
  const loaded=useRef(null);
  const {hasBooth,flash}=useTakeawayFlash(photoId,'phone');
  const phoneTap=event=>{
    const start=tap.current;tap.current=null;
    if(!portrait||!start||performance.now()-start.time>700||Math.hypot(event.clientX-start.x,event.clientY-start.y)>12)return;
    const action=event.target.closest('a[download]')?'download':event.target.closest('[data-share]')?'share':'tap';
    flash({action,x:event.clientX/window.innerWidth,y:event.clientY/window.innerHeight});
  };
  useEffect(()=>{
    const previous=document.title;document.title='Your RiiFFS Lunar portrait';
    return()=>{document.title=previous;};
  },[]);
  useEffect(()=>{
    setPortrait(null);setError('');setMessage('');setWaiting(false);
    if(!photoId)return;
    if(visit.current!==photoId){
      visit.current=photoId;loaded.current=null;track("takeaway_view",{photoId});
    }
    const controller=new AbortController();let timer,objectUrl;
    const started=Date.now();
    const load=async()=>{
      try {
        const response=await fetch(`${appConfig.apiUrl}/api/takeaways/${photoId}`,{signal:controller.signal});
        const data=await response.json();
        if(response.status===503 && data.code==='portrait_pending' && Date.now()-started<120000){
          setWaiting(true);timer=setTimeout(load,3000);return;
        }
        if(!response.ok)throw new Error(data.message||'Your portrait could not be loaded. Please try again.');
        const image=await fetch(assetUrl(data.photo),{signal:controller.signal});
        if(!image.ok)throw new Error('Your portrait could not be loaded. Please try again.');
        const blob=await image.blob();controller.signal.throwIfAborted();
        objectUrl=URL.createObjectURL(blob);
        setPortrait({url:objectUrl,file:new File([blob],data.filename,{type:blob.type||'image/jpeg'})});
        if(loaded.current!==photoId){loaded.current=photoId;track("portrait_loaded",{photoId});}
        setWaiting(false);
      }catch(error){if(!controller.signal.aborted){setWaiting(false);setError(error instanceof TypeError||error instanceof SyntaxError?'Your portrait could not be loaded. Please try again.':error.message);}}
    };
    void load();
    return()=>{controller.abort();clearTimeout(timer);if(objectUrl)URL.revokeObjectURL(objectUrl);};
  },[photoId,retry]);

  const nativeShare=typeof navigator.share==='function';
  const shareFile=nativeShare && portrait && navigator.canShare?.({files:[portrait.file]});
  const share=async event=>{
    if(sharing||!portrait)return;
    if(event.detail===0)flash({action:'share',x:.5,y:.85});
    setSharing(true);setMessage('');
    track('share_start',{photoId});
    try {
      if(nativeShare){
        // File preparation happens while loading, keeping the native share call
        // directly inside the tap gesture on iOS.
        await navigator.share({... (shareFile?{files:[portrait.file]}:{url:location.href}),title:'Your RiiFFS Lunar portrait'});
        track('share_complete',{photoId});
      }else if(navigator.clipboard?.writeText){
        await navigator.clipboard.writeText(location.href);track('link_copied',{photoId});setMessage('Photo link copied.');
      }else setMessage('Copy this page’s address to share your portrait.');
    }catch(error){track(error.name==='AbortError'?'share_cancelled':'share_error',{photoId});if(error.name!=='AbortError')setMessage('Sharing is unavailable. Use Download photo to save your portrait.');}
    finally{setSharing(false);}
  };
  return <main className="portrait-takeaway" onPointerDownCapture={event=>{
    if(event.isPrimary&&event.button===0)tap.current={x:event.clientX,y:event.clientY,time:performance.now()};
  }} onPointerUpCapture={phoneTap} onPointerCancelCapture={()=>{tap.current=null;}}>
    <h1 className="portrait-takeaway-heading"><span>Another World,</span>{' '}<em>Another You</em></h1>
    {!photoId?<p role="alert">Scan the QR code on the booth to open your portrait.</p>:
      error?<div className="portrait-takeaway-status"><p role="alert">{error}</p><button onClick={()=>setRetry(value=>value+1)}>Try again</button></div>:
      !portrait?<p role="status">{waiting?'Finishing your portrait…':'Loading your portrait…'}</p>:<>
        <img className="portrait-takeaway-photo" src={portrait.url} alt="Your Lunar fragrance portrait"/>
        <p className="portrait-takeaway-caption">Download or share your photo below.</p>
        <div className="portrait-takeaway-actions">
          <a href={portrait.url} download={portrait.file.name} onClick={event=>{track('download_started',{photoId});if(event.detail===0)flash({action:'download',x:.5,y:.85});}}>Download photo</a>
          <button data-share onClick={share} disabled={sharing}>{shareFile?'Share photo':nativeShare?'Share link':'Copy photo link'}</button>
        </div>
        {message && <p role="status">{message}</p>}
        {hasBooth && <p className="portrait-takeaway-flash-hint">Tap anywhere to create a flash on the booth!</p>}
      </>}
  </main>;
}
