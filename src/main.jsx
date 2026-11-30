import React, {Suspense,lazy,useEffect,useState} from "react";
import ReactDOM from "react-dom/client";
import "./base.css";
import { appConfig } from "./config.js";
const LunarExperience=lazy(()=>import('./experience/LunarExperience.jsx'));
const ReviewGallery=lazy(()=>import('./review/ReviewGallery.jsx'));
// Older booth links pointed at the frontend hash. Forward those guests to the
// same phone page as the QR, keeping the download on the image server's origin.
function TakeawayLink({route}) {
  const id = route.match(/^#\/takeaway\/(\d{13}-[a-f0-9]{6})(?:\?|$)/)?.[1];
  useEffect(() => {
    if (id) window.location.replace(`${appConfig.apiUrl}/takeaway/${id}`);
  }, [id]);
  return <p role="status">{id ? "Opening your portrait…" : "Scan the booth QR code to open your portrait."}</p>;
}
function App() {
  const [route,setRoute]=useState(location.hash);
  useEffect(()=>{
    const update=()=>{
      const hash=location.hash;
      document.documentElement.classList.toggle("hide-booth-cursor", location.hostname !== "localhost" && !/^#\/(?:review|takeaway)(?:\/|$)/.test(hash));
      setRoute(hash);
    };
    update();
    window.addEventListener('hashchange',update);
    return()=>window.removeEventListener('hashchange',update);
  },[]);
  if (/^#\/takeaway(?:\/|$)/.test(route)) return <TakeawayLink route={route}/>;
  return <Suspense fallback={<p>Loading…</p>}>{/^#\/review(?:\/|$)/.test(route)?<ReviewGallery/>:<LunarExperience/>}</Suspense>;
}
ReactDOM.createRoot(document.getElementById("root")).render(<React.StrictMode><App/></React.StrictMode>);
