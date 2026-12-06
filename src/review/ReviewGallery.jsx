import {useEffect,useRef,useState} from 'react';
import {reviewRequest as api, reviewTokenKey, savedReviewToken} from './reviewApi.js';
import ReviewContactSheet, {ClientContactSheet} from './ReviewContactSheet.jsx';
import './review.css';
const emptyRating={likeness:'',bottle:'',quality:0,issues:[],notes:''};
const issueLabels={'face-shape':'Face shape',eyes:'Eyes',nose:'Nose',lips:'Lips',age:'Age',skin:'Skin texture',hair:'Hair','missing-person':'Missing person'};
const likenessLabels={'clearly-me':'Everyone recognizable','mostly-me':'Some likeness drift','not-me':'One or more unrecognizable'};
const reviewIdFromHash = () => location.hash.match(/^#\/review\/(\d{13}-[a-f0-9]{6})$/)?.[1] || '';
const isContactSheet = () => location.hash === '#/review/contact-sheet';
const isClientSheet = () => location.hash === "#/review/before-after";
function ReviewImage({id,kind,token,label}) {
  const [url,setUrl]=useState(''),[error,setError]=useState('');
  useEffect(()=>{
    let cancelled=false,objectUrl;const controller=new AbortController();setUrl('');setError('');
    api(`/${id}/assets/${kind}`,token,{signal:controller.signal}).then(r=>r.blob()).then(blob=>{
      if(cancelled)return;objectUrl=URL.createObjectURL(blob);setUrl(objectUrl);
    }).catch(e=>{if(!cancelled)setError(e.message);});
    return ()=>{cancelled=true;controller.abort();if(objectUrl)URL.revokeObjectURL(objectUrl);};
  },[id,kind,token]);
  return <figure className="review-image"><figcaption>{label}</figcaption>{url?<a href={url} target="_blank" rel="noreferrer"><img src={url} alt={label}/></a>:<p>{error||'Loading image…'}</p>}</figure>;
}
function ReviewDetail({record,token,onSaved}) {
  const [draft,setDraft]=useState(null),[saving,setSaving]=useState(false),[message,setMessage]=useState('');
  const [showReference,setShowReference] = useState(false);
  const rating=draft ?? record.rating ?? emptyRating;
  const change=(key,value)=>{setDraft({...rating,[key]:value});setMessage('Unsaved changes');};
  const save=async e=>{
    e.preventDefault();setSaving(true);setMessage('');
    try {const updated=await (await api(`/${record.id}/rating`,token,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(rating)})).json();onSaved(updated);setDraft(current=>current===rating?null:current);setMessage('Rating saved.');}
    catch(e){setMessage(e.message);}finally{setSaving(false);}
  };
  return <article className="review-detail">
    <header><h2>{record.styleLabel||'Earlier generation'}</h2><p>{new Date(record.createdAt).toLocaleString()} · {record.status}{record.durationMs?` · ${(record.durationMs/1000).toFixed(1)}s`:''}</p></header>
    {record.verdict && <p className="review-detail-verdict">{record.verdict==='approved'?'✅ Approved':'❌ Rejected'} in contact sheet</p>}
    {record.compositionVersion && record.compositionVersion < 3 && <p className="review-notice">Earlier artwork layout. New portraits use fixed artwork placement.</p>}
    {record.legacy&&<p className="review-notice">Earlier generation: the image below is the saved booth source. The exact resized fal input, original prompt, and model settings were not recorded.</p>}
    <div className="review-pair">
      <ReviewImage id={record.id} kind="input" token={token} label={record.legacy?'Saved source — not exact fal input':'Exact image sent to fal.ai'}/>
      <ReviewImage key={record.status} id={record.id} kind="output" token={token} label={record.compositionVersion ? "AI portrait before artwork" : "Generated portrait"}/>
    </div>
    {record.compositionVersion && !record.compositionPending && <ReviewImage id={record.id} kind="composition" token={token} label="Finished composition with product and branding"/>}
    {record.compositionPending && <p role="status">Finishing the 3D bottle render on the booth…</p>}
    <form className="review-rating" onSubmit={save}>
      <h3>Rate this generation</h3><p>Consider everyone in the photo when judging likeness, separately from how polished the portrait looks.</p>
      <div className="review-fields">
        <label>Likeness<select value={rating.likeness} onChange={e=>change('likeness',e.target.value)}><option value="">Not rated</option><option value="clearly-me">Everyone recognizable</option><option value="mostly-me">Some likeness drift</option><option value="not-me">One or more unrecognizable</option></select></label>
        <label>Campaign quality<select value={rating.quality} onChange={e=>change('quality',Number(e.target.value))}><option value={0}>Not rated</option>{[1,2,3,4,5].map(n=><option key={n} value={n}>{n} / 5</option>)}</select></label>
        {!record.compositionVersion && <label>Bottle accuracy<select value={rating.bottle} onChange={e=>change('bottle',e.target.value)}><option value="">Not rated</option><option value="correct">Correct</option><option value="minor-issues">Minor issues</option><option value="wrong">Wrong</option></select></label>}
      </div>
      <fieldset><legend>What changed too much?</legend>{Object.entries(issueLabels).map(([key,label])=><label key={key}><input type="checkbox" checked={rating.issues.includes(key)} onChange={e=>change('issues',e.target.checked?[...rating.issues,key]:rating.issues.filter(v=>v!==key))}/>{label}</label>)}</fieldset>
      <label>Notes<textarea rows={3} maxLength={4000} value={rating.notes} onChange={e=>change('notes',e.target.value)} placeholder="Good lighting, but my jaw is narrower and my eyes look different."/></label>
      <div><button disabled={saving}>{saving?'Saving…':'Save rating'}</button><span role="status">{message}</span></div>
    </form>
    <details className="review-prompt" open><summary>Exact prompt</summary><pre>{record.prompt||'Not recorded for this earlier generation.'}</pre></details>
    {!record.legacy&&<details className="review-prompt" onToggle={event=>setShowReference(event.currentTarget.open)}><summary>Model settings and product reference</summary><pre>{JSON.stringify({model:record.model,...record.parameters,prompt:undefined,inputSha256:record.inputSha256,referenceSha256:record.referenceSha256},null,2)}</pre>{showReference&&record.hasReference&&<ReviewImage id={record.id} kind="reference" token={token} label="Product reference sent to fal.ai"/>}</details>}
  </article>;
}
export default function ReviewGallery() {
  const [token,setToken]=useState(savedReviewToken),[draft,setDraft]=useState('');
  const [records,setRecords]=useState([]),[selected,setSelected]=useState(''),[filter,setFilter]=useState('all'),[error,setError]=useState(''),[loading,setLoading]=useState(false),[loaded,setLoaded]=useState(false);
  const [sheet,setSheet]=useState(isContactSheet),[imageKind,setImageKind]=useState('composition');
  const [clientSheet,setClientSheet]=useState(isClientSheet);
  const pending=useRef(null);
  const revision=useRef(null);
  const load=async (value,background=false)=>{
    if(pending.current) return;
    const controller=new AbortController();
    pending.current=controller;
    if(!background) setLoading(true);
    try {
      const path = background && revision.current ? `?since=${encodeURIComponent(revision.current)}` : '';
      const response = await api(path,value,{signal:controller.signal});
      if (response.status === 204) { if (!controller.signal.aborted) setError(''); return; }
      const snapshot = await response.json();
      const {reviews} = snapshot;
      if(controller.signal.aborted) return;
      revision.current = snapshot.revision;
      setRecords(reviews);
      setSelected(id=>reviewIdFromHash() || (reviews.some(r=>r.id===id)?id:reviews[0]?.id||''));
      setError('');
      if(!background){
        setToken(value);
        sessionStorage.setItem(reviewTokenKey,value);localStorage.setItem(reviewTokenKey,value);
        setLoaded(true);
      }
    } catch(e){
      if(!controller.signal.aborted) setError(e.message);
    } finally {
      if(pending.current===controller){
        pending.current=null;
        if(!background) setLoading(false);
      }
    }
  };
  const cancelLoad=()=>{
    pending.current?.abort();
    pending.current=null;
  };
  useEffect(()=>{
    if(token) void load(token);
    return cancelLoad;
  },[]);
  useEffect(()=>{
    if(!loaded) return;
    const refresh = () => { if (!document.hidden) void load(token,true); };
    const timer=setInterval(refresh,5000);
    document.addEventListener('visibilitychange', refresh);
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange', refresh);};
  },[loaded,token]);
  useEffect(()=>{
    const sync=()=>{setSelected(reviewIdFromHash());setSheet(isContactSheet());setClientSheet(isClientSheet());};
    window.addEventListener('hashchange',sync);
    return()=>window.removeEventListener('hashchange',sync);
  },[]);
  const visible=records.filter(r=>filter==='all'||
    (filter==='unreviewed'?!r.verdict:filter==='approved'||filter==='rejected'?r.verdict===filter:
      filter==='unrated'?!r.rating:filter==='recognizable'?r.rating?.likeness==='clearly-me':
        ['mostly-me','not-me'].includes(r.rating?.likeness)));
  const record=records.find(r=>r.id===selected)||(!selected?records[0]:undefined);
  const onSaved=updated=>{cancelLoad();setLoading(false);setRecords(list=>list.map(r=>r.id===updated.id?updated:r));};
  const approved=records.filter(r=>r.verdict==='approved').length,rejected=records.filter(r=>r.verdict==='rejected').length;
  return <main className="review-page">
    <header className="review-header"><div><span>RiiFFS / LUNAR</span><h1>{clientSheet?"Before & after":"Portrait review"}</h1></div>{!clientSheet&&<a href={import.meta.env.BASE_URL}>Back to booth</a>}</header>
    {!loaded?<form className="review-login" onSubmit={e=>{e.preventDefault();void load(draft);}}><label>Review access code<input type="password" autoComplete="current-password" value={draft} onChange={e=>setDraft(e.target.value)} required/></label><button disabled={loading}>{clientSheet?"Open contact sheet":"Open reviews"}</button><p role="alert">{error}</p></form>:clientSheet?<ClientContactSheet records={records} token={token} onSaved={onSaved}/>:<>
      <nav className="review-view-switch" aria-label="Review view">
        <a href="#/review/before-after">Before &amp; after</a>
        <a href="#/review/contact-sheet" aria-current={sheet?'page':undefined}>Contact sheet</a>
        <a href={selected?`#/review/${selected}`:'#/review'} aria-current={!sheet?'page':undefined}>Detailed review</a>
      </nav>
      <div className="review-toolbar"><label>Show <select aria-label="Filter generations" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All generations</option><option value="unreviewed">No quick verdict</option><option value="approved">✅ Approved</option><option value="rejected">❌ Rejected</option><option value="unrated">No detailed rating</option><option value="identity">Likeness drift</option><option value="recognizable">Everyone recognizable</option></select></label>
        {sheet && <label>Image <select aria-label="Review image" value={imageKind} onChange={e=>setImageKind(e.target.value)}><option value="composition">Finished composition</option><option value="output">AI portrait</option><option value="input">Fal.ai input</option></select></label>}
        <span>{visible.length} generations</span><button onClick={()=>load(token)} disabled={loading}>Refresh</button><button onClick={()=>{cancelLoad();setLoading(false);setError('');sessionStorage.removeItem(reviewTokenKey);localStorage.removeItem(reviewTokenKey);setToken('');setDraft('');setRecords([]);setLoaded(false);}}>Lock</button></div>
      {error&&<p role="alert">{error}</p>}
      {sheet?<>
        <div className="review-contact-intro"><p>Click a photo to ✅ approve. Double-click to ❌ reject.</p><span>{approved} approved · {rejected} rejected · {records.length-approved-rejected} unreviewed</span></div>
        <ReviewContactSheet records={visible} token={token} kind={imageKind} onSaved={onSaved}/>
      </>:<div className="review-layout"><aside aria-label="Generations">{visible.map(r=><button key={r.id} aria-pressed={r.id===selected} data-rated={Boolean(r.rating||r.verdict)} onClick={()=>{setSelected(r.id);location.hash=`/review/${r.id}`;}}><strong>{r.styleLabel||'Earlier generation'}</strong><span>{new Date(r.createdAt).toLocaleString()}</span><small>{r.verdict==='approved'?'✅ ':r.verdict==='rejected'?'❌ ':''}{likenessLabels[r.rating?.likeness]||'Not rated'} · {r.status}</small></button>)}{!visible.length&&<p>No matching generations.</p>}</aside>
      {record?<ReviewDetail key={record.id} record={record} token={token} onSaved={onSaved}/>:<p>{selected ? 'This generation was not found in this review archive.' : 'No generations yet.'}</p>}</div>}
    </>}
  </main>;
}
