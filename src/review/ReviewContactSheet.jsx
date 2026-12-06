import {useEffect,useRef,useState} from 'react';
import {reviewRequest as api} from './reviewApi.js';

const verdictLabel={approved:'✅ Approved',rejected:'❌ Rejected'};

function useThumbnail(record,token,kind,nearby=true) {
  const [url,setUrl]=useState(''),[imageError,setImageError]=useState('');
  useEffect(()=>{
    if(!nearby)return;
    const controller=new AbortController();let objectUrl;
    setUrl('');setImageError('');
    api(`/${record.id}/assets/${kind}?thumbnail=1`,token,{signal:controller.signal})
      .then(response=>response.blob()).then(blob=>{
        if(controller.signal.aborted)return;
        objectUrl=URL.createObjectURL(blob);setUrl(objectUrl);
      }).catch(error=>{if(!controller.signal.aborted)setImageError(error.message);});
    return()=>{controller.abort();if(objectUrl)URL.revokeObjectURL(objectUrl);};
  },[nearby,record.id,record.status,record.compositionPending,kind,token]);
  return {url,imageError};
}

function ContactCard({record,token,kind,onSaved}) {
  const [nearby,setNearby]=useState(false),[error,setError]=useState('');
  const [intent,setIntent]=useState(null),[saving,setSaving]=useState(false);
  const card=useRef(null),timer=useRef(null),sequence=useRef(0),queue=useRef(Promise.resolve());
  const saveRef=useRef(null);
  const hasComposition=record.compositionVersion && !record.compositionPending && record.status==='completed';
  const actualKind=kind==='composition' && !hasComposition ? 'output' : kind;
  const verdict=intent ?? record.verdict ?? '';

  useEffect(()=>{
    const observer=new IntersectionObserver(entries=>{
      if(entries.some(entry=>entry.isIntersecting)){setNearby(true);observer.disconnect();}
    },{rootMargin:'400px'});
    observer.observe(card.current);
    return()=>observer.disconnect();
  },[]);
  const {url,imageError}=useThumbnail(record,token,actualKind,nearby);

  const persist=value=>{
    clearTimeout(timer.current);timer.current=null;
    const version=++sequence.current;
    setIntent(value);setSaving(true);setError('');
    // Serialize edits to this generation so a slow approval cannot overwrite
    // a subsequent rejection. Other cards can save independently.
    queue.current=queue.current.catch(()=>{}).then(async()=>{
      try {
        const updated=await (await api(`/${record.id}/verdict`,token,{
          method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({verdict:value}),
        })).json();
        if(version===sequence.current){onSaved(updated);setIntent(null);}
      } catch(error) {
        if(version===sequence.current){setIntent(null);setError(error.message);}
      } finally {if(version===sequence.current)setSaving(false);}
    });
  };
  saveRef.current=persist;
  useEffect(()=>()=>{
    // Preserve a single-click vote if the user opens details before its short
    // double-click window ends.
    if(timer.current){clearTimeout(timer.current);timer.current=null;saveRef.current('approved');}
  },[]);
  const click=event=>{
    if(event.detail>1)return;
    if(event.detail===0){persist('approved');return;}
    clearTimeout(timer.current);
    setIntent('approved');setError('');
    timer.current=setTimeout(()=>persist('approved'),500);
  };
  return <article ref={card} className="review-contact-card" data-verdict={verdict} aria-busy={saving}>
    <button className="review-contact-photo" onClick={click} onDoubleClick={()=>persist('rejected')}
      aria-label={`Approve ${record.id}; double-click to reject`}>
      {url?<img src={url} alt={`${record.styleLabel||'Generated portrait'} ${record.id}`} decoding="async" draggable="false"/>:
        <span className="review-contact-placeholder">{imageError ? 'Image unavailable' : record.status==='processing'?'Generating…':'Loading portrait…'}</span>}
      {verdict && <span className="review-contact-verdict">{verdictLabel[verdict]}</span>}
      {saving && <span className="review-contact-saving">Saving…</span>}
    </button>
    <div className="review-contact-caption">
      <strong>{record.styleLabel||'Earlier generation'}</strong>
      <time dateTime={record.createdAt}>{new Date(record.createdAt).toLocaleString()}</time>
      <span className="review-contact-id">{record.id}</span>
      {record.rating?.likeness && <small>{{
        'clearly-me':'Everyone recognizable',
        'mostly-me':'Some likeness drift',
        'not-me':'One or more unrecognizable',
      }[record.rating.likeness]}</small>}
      {record.status!=='completed' && <small>{record.compositionPending?'Finishing…':record.status.replaceAll('_',' ')}</small>}
      <div className="review-contact-actions">
        <button aria-label={`Approve ${record.id}`} aria-pressed={verdict==='approved'} onClick={()=>persist('approved')}>✅</button>
        <button aria-label={`Reject ${record.id}`} aria-pressed={verdict==='rejected'} onClick={()=>persist('rejected')}>❌</button>
        {verdict && <button className="review-contact-clear" aria-label={`Clear verdict for ${record.id}`} onClick={()=>persist('')}>Undo</button>}
        <a href={`#/review/${record.id}`}>Details ↗</a>
      </div>
      {(error||imageError) && <p className="review-contact-error" role="alert">{error||imageError}</p>}
    </div>
  </article>;
}

export default function ReviewContactSheet({records,token,kind,onSaved}) {
  return <div className="review-contact-grid" aria-label="Generation contact sheet">
    {records.map(record=><ContactCard key={record.id} record={record} token={token} kind={kind} onSaved={onSaved}/>)}
    {!records.length && <p>No generations match this filter.</p>}
  </div>;
}

function ClientPortrait({record,token,kind,label}) {
  const {url,imageError}=useThumbnail(record,token,kind);
  return <figure>
    {url?<img src={url} alt={label} decoding="async"/>:
      <div className="review-client-placeholder">{imageError?'Photo unavailable':'Loading photo…'}</div>}
    <figcaption>{label}</figcaption>
  </figure>;
}

export function ClientContactSheet({records,token}) {
  const [requestedPage,setPage]=useState(1);
  const finished=records.filter(record=>record.status==='completed' && !record.compositionPending && (!record.legacy || record.hasSource));
  const pageSize=12;
  const pages=Math.max(1,Math.ceil(finished.length/pageSize));
  const page=Math.min(requestedPage,pages);
  const start=(page-1)*pageSize;
  return <section aria-label="Before and after contact sheet">
    {pages>1&&<nav className="review-client-pagination" aria-label="Contact sheet pages">
      <button disabled={page===1} onClick={()=>setPage(page-1)}>Previous</button>
      <span aria-live="polite">Page {page} of {pages} · {finished.length} portraits</span>
      <button disabled={page===pages} onClick={()=>setPage(page+1)}>Next</button>
    </nav>}
    <div className="review-client-grid">
      {finished.slice(start,start+pageSize).map(record=><article key={record.id} className="review-client-card">
        <div className="review-client-pair">
          <ClientPortrait record={record} token={token} kind="input" label="Before"/>
          <ClientPortrait record={record} token={token} kind={record.compositionVersion?'composition':'output'} label="After"/>
        </div>
        <div className="review-client-caption">
          <strong>{record.styleLabel||'Lunar portrait'}</strong>
          <time dateTime={record.createdAt}>{new Date(record.createdAt).toLocaleString()}</time>
        </div>
      </article>)}
      {!finished.length&&<p>No finished before-and-after pairs are available.</p>}
    </div>
  </section>;
}
