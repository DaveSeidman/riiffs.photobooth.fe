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
  const figure=useRef(null);
  const [nearby,setNearby]=useState(false);
  useEffect(()=>{
    const observer=new IntersectionObserver(entries=>{
      if(entries.some(entry=>entry.isIntersecting)){setNearby(true);observer.disconnect();}
    },{rootMargin:'400px'});
    observer.observe(figure.current);
    return()=>observer.disconnect();
  },[]);
  const {url,imageError}=useThumbnail(record,token,kind,nearby);
  return <figure ref={figure}>
    {url?<img src={url} alt={label} decoding="async"/>:
      <div className="review-client-placeholder">{imageError?'Photo unavailable':'Loading photo…'}</div>}
    <figcaption>{label}</figcaption>
  </figure>;
}

const feedbackLabels={
  'people-added':'People added',
  'people-missing':'People missing',
  'likeness-changed':'Likeness changed',
  'visual-artifact':'Visual artifact',
  other:'Other',
};
const eventDay=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
const displayDay=new Intl.DateTimeFormat('en-US',{dateStyle:'medium',timeZone:'UTC'});
function captureDay(record) {
  const parts=eventDay.formatToParts(new Date(record.createdAt||Number(record.id.split('-')[0])));
  return ['year','month','day'].map(type=>parts.find(part=>part.type===type).value).join('-');
}
const didFail=record=>['failed','composition_failed','interrupted'].includes(record.status);

function ClientFeedback({record,token,onSaved}) {
  const [issues,setIssues]=useState([]),[notes,setNotes]=useState('');
  const [saving,setSaving]=useState(false),[message,setMessage]=useState('');
  const submissionId=useRef(null);
  const feedback=record.feedback??[];
  async function submit(event) {
    event.preventDefault();
    if(saving)return;
    setSaving(true);setMessage('');
    submissionId.current??=crypto.randomUUID();
    try {
      const response=await api(`/${record.id}/feedback`,token,{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({submissionId:submissionId.current,issues,notes}),
      });
      onSaved(await response.json());
      submissionId.current=null;setIssues([]);setNotes('');setMessage('Feedback saved.');
    } catch(error) {setMessage(error.message);}
    finally {setSaving(false);}
  }
  return <details className="review-client-feedback">
    <summary>{feedback.length?`Feedback · ${feedback.length} ${feedback.length===1?'report':'reports'}`:'Report an issue'}</summary>
    {feedback.length>0&&<ul>{feedback.map(item=><li key={item.submissionId}>
      {item.issues.map(issue=>feedbackLabels[issue]).join(', ')}
      {item.notes&&<p>{item.notes}</p>}
    </li>)}</ul>}
    <form onSubmit={submit}>
      <fieldset disabled={saving}>
        <legend>What changed unexpectedly?</legend>
        {Object.entries(feedbackLabels).map(([value,label])=><label key={value}>
          <input type="checkbox" checked={issues.includes(value)} onChange={event=>{
            const checked=event.target.checked;
            submissionId.current=null;
            setIssues(current=>checked?[...current,value]:current.filter(issue=>issue!==value));
          }}/>{label}
        </label>)}
        <label className="review-feedback-notes">What did you notice?
          <textarea rows={2} maxLength={1000} value={notes} onChange={event=>{
            submissionId.current=null;setNotes(event.target.value);
          }} placeholder="For example, the person on the left was missing."/>
        </label>
        <button disabled={(!issues.length||issues.includes('other'))&&!notes.trim()}>Save feedback</button>
      </fieldset>
      <p role="status">{message}</p>
    </form>
  </details>;
}

export function ClientContactSheet({records,token,onSaved}) {
  const [requestedPage,setPage]=useState(1);
  const controls=useRef(null);
  const changePage=page=>{
    setPage(page);
    controls.current?.scrollIntoView({block:"start"});
  };
  const [selectedDay,setDay]=useState('latest');
  const [outcome,setOutcome]=useState('finished');
  const available=records.filter(record=>
    (record.status==='completed'&&!record.compositionPending&&(!record.legacy||record.hasSource))||didFail(record));
  const days=[...new Set(available.map(captureDay))].sort().reverse();
  const day=selectedDay==='latest'?days[0]:selectedDay;
  const session=available.filter(record=>day==='all'||captureDay(record)===day);
  const failed=session.filter(didFail);
  const finished=session.filter(record=>!didFail(record));
  const visible=outcome==='failed'?failed:outcome==='reported'?session.filter(record=>record.feedback?.length):finished;
  const issueCounts=Object.entries(feedbackLabels).map(([issue,label])=>[
    label,session.filter(record=>record.feedback?.some(item=>item.issues.includes(issue))).length,
  ]).filter(([,count])=>count);
  const [pageSize,setPageSize]=useState(20);
  const pages=Math.max(1,Math.ceil(visible.length/pageSize));
  const page=Math.min(requestedPage,pages);
  const start=(page-1)*pageSize;
  return <section aria-label="Before and after contact sheet">
    <div className="review-client-controls" ref={controls}>
      <label>Session date <select value={day||'all'} onChange={event=>{setDay(event.target.value);setPage(1);}}>
        {days.map(value=><option key={value} value={value}>{displayDay.format(new Date(value+'T00:00:00Z'))}</option>)}
        <option value="all">All dates</option>
      </select></label>
      <label>Show <select value={outcome} onChange={event=>{setOutcome(event.target.value);setPage(1);}}>
        <option value="finished">Finished portraits ({finished.length})</option>
        <option value="failed">Unfinished attempts ({failed.length})</option>
        <option value="reported">With feedback ({session.filter(record=>record.feedback?.length).length})</option>
      </select></label>
    </div>
    {issueCounts.length>0&&<p className="review-client-issue-counts">{issueCounts.map(([label,count])=>`${label} ${count}`).join(' · ')}</p>}
    <div className="review-client-grid">
      {visible.slice(start,start+pageSize).map(record=><article key={record.id} className="review-client-card">
        <div className="review-client-pair">
          <ClientPortrait record={record} token={token} kind="input" label="Before"/>
          {didFail(record)?<figure><div className="review-client-placeholder">{{
            failed:'Generation did not finish',
            composition_failed:'Final artwork did not finish',
            interrupted:'Session interrupted',
          }[record.status]}</div><figcaption>After</figcaption></figure>:
            <ClientPortrait record={record} token={token} kind={record.compositionVersion?'composition':'output'} label="After"/>}
        </div>
        <div className="review-client-caption">
          <strong>{record.styleLabel||'Lunar portrait'}</strong>
          <time dateTime={record.createdAt}>{new Date(record.createdAt).toLocaleString(undefined,{timeZone:'America/New_York'})} ET</time>
        </div>
        <ClientFeedback record={record} token={token} onSaved={onSaved}/>
      </article>)}
      {!visible.length&&<p>No matching portraits for this date.</p>}
    </div>
    {visible.length>0&&<nav className="review-client-pagination" aria-label="Contact sheet pages">
      <button disabled={page===1} onClick={()=>changePage(page-1)}>Previous</button>
      <span aria-live="polite">Page {page} of {pages} · {visible.length} records</span>
      <button disabled={page===pages} onClick={()=>changePage(page+1)}>Next</button>
      <label>Per page <select value={pageSize} onChange={event=>{setPageSize(Number(event.target.value));changePage(1);}}>
        {[20,40,80].map(size=><option key={size}>{size}</option>)}
      </select></label>
    </nav>}
  </section>;
}
