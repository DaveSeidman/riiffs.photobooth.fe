import React, {Suspense,lazy,useEffect,useState} from "react";
import ReactDOM from "react-dom/client";
import "./base.css";
import {installAnalytics} from "./lib/analytics.js";
const LunarExperience=lazy(()=>import('./experience/LunarExperience.jsx'));
const ReviewGallery=lazy(()=>import('./review/ReviewGallery.jsx'));
const PortraitTakeaway=lazy(()=>import('./takeaway/PortraitTakeaway.jsx'));
function App() {
  const [route,setRoute]=useState(location.hash);
  useEffect(()=>{
    const update=()=>{
      const hash=location.hash;
      document.documentElement.classList.toggle("hide-booth-cursor", !/^#\/(?:review|takeaway)(?:\/|$)/.test(hash));
      setRoute(hash);
    };
    update();
    window.addEventListener('hashchange',update);
    return()=>{
      window.removeEventListener('hashchange',update);
    };
  },[]);
  const takeaway=/^#\/takeaway(?:\/|$)/.test(route);
  const photoId=route.match(/^#\/takeaway\/(\d{13}-[a-f0-9]{6})(?:\?|$)/)?.[1];
  return <Suspense fallback={<p>Loading…</p>}>{takeaway?<PortraitTakeaway key={photoId} photoId={photoId}/>: /^#\/review(?:\/|$)/.test(route)?<ReviewGallery/>:<LunarExperience/>}</Suspense>;
}
installAnalytics();
ReactDOM.createRoot(document.getElementById("root")).render(<React.StrictMode><App/></React.StrictMode>);
