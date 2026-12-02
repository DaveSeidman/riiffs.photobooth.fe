import {useEffect,useRef,useState} from 'react';
import {useTakeawayFlash} from './useTakeawayFlash.js';
import './takeawayFlashes.css';

export default function TakeawayFlashes({photoId}) {
  const [flashes,setFlashes]=useState([]),timers=useRef(new Set());
  useTakeawayFlash(photoId,'kiosk',event=>{
    if(!Number.isFinite(event.x)||!Number.isFinite(event.y))return;
    setFlashes(current=>[...current.slice(-3),event]);
    const timer=setTimeout(()=>{
      timers.current.delete(timer);setFlashes(current=>current.filter(flash=>flash.id!==event.id));
    },700);
    timers.current.add(timer);
  });
  useEffect(()=>()=>timers.current.forEach(clearTimeout),[]);
  return <div className="takeaway-flashes" aria-hidden="true">
    {flashes.map(flash=><i key={flash.id} className={`takeaway-flash takeaway-flash--${flash.action}`}
      style={{left:`${Math.max(0,Math.min(1,flash.x))*100}%`,top:`${Math.max(0,Math.min(1,flash.y))*100}%`}}/>)}
  </div>;
}
