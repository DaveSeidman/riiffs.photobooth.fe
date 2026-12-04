import React, {Suspense,lazy,useEffect,useState} from "react";
import ReactDOM from "react-dom/client";
import "./base.css";
const LunarExperience=lazy(()=>import('./experience/LunarExperience.jsx'));
const ReviewGallery=lazy(()=>import('./review/ReviewGallery.jsx'));
const PortraitTakeaway=lazy(()=>import('./takeaway/PortraitTakeaway.jsx'));
function App() {
  const [route,setRoute]=useState(location.hash);
  useEffect(()=>{
    const update=()=>{
      const hash=location.hash;
      const fullscreen=Boolean(document.fullscreenElement || document.webkitFullscreenElement);
      document.documentElement.classList.toggle("hide-booth-cursor", (location.hostname !== "localhost" || fullscreen) && !/^#\/(?:review|takeaway)(?:\/|$)/.test(hash));
      setRoute(hash);
    };
    update();
    window.addEventListener('hashchange',update);
    document.addEventListener('fullscreenchange',update);
    document.addEventListener('webkitfullscreenchange',update);
    return()=>{
      window.removeEventListener('hashchange',update);
      document.removeEventListener('fullscreenchange',update);
      document.removeEventListener('webkitfullscreenchange',update);
    };
  },[]);
  const takeaway=/^#\/takeaway(?:\/|$)/.test(route);
  const photoId=route.match(/^#\/takeaway\/(\d{13}-[a-f0-9]{6})(?:\?|$)/)?.[1];
  return <Suspense fallback={<p>Loading…</p>}>{takeaway?<PortraitTakeaway key={photoId} photoId={photoId}/>: /^#\/review(?:\/|$)/.test(route)?<ReviewGallery/>:<LunarExperience/>}</Suspense>;
}
ReactDOM.createRoot(document.getElementById("root")).render(<React.StrictMode><App/></React.StrictMode>);
