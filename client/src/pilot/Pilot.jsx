import {createContext,useContext,useEffect,useRef,useState} from 'react';
import {Routes,Route,Link,useNavigate,useParams} from 'react-router-dom';
import {missions,getMission} from '../../../shared/missions.mjs';
import {api,connectRoom} from './collaboration.js';
import {createRunner} from './runner.js';
import SharedEditor from './SharedEditor.jsx';
import Tutor from './Tutor.jsx';
import './pilot.css';

const Profile=createContext();
function download(name,text){const url=URL.createObjectURL(new Blob([text],{type:'text/plain'}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function Header(){return <header className="pilot-header"><Link className="brand" to="/"><b>&lt;/&gt;</b> CodeNest <span>PILOT</span></Link><Link to="/">Missions & progress</Link></header>;}
function NameGate(){const {refresh}=useContext(Profile),[name,setName]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);return <main className="onboarding"><span className="eyebrow">PYTHON · TEN SHORT MISSIONS</span><h1>Understand the code.<br/>Make it work.</h1><p>Find the bug in a small AI-written program. Start alone, invite up to two friends, then try a variation on your own.</p><form className="onboarding-form" onSubmit={async e=>{e.preventDefault();setBusy(true);setError('');try{await api('/session',{name});await refresh();}catch(e){setError(e.message);}finally{setBusy(false);}}}><label htmlFor="learner-name">What should your nest call you?</label><input id="learner-name" autoComplete="nickname" maxLength={32} required value={name} onChange={e=>setName(e.target.value)} placeholder="Your first name"/><button disabled={busy}>{busy?'Preparing your nest…':'Start learning'}</button>{error&&<p role="alert" className="error">{error}</p>}</form><p className="small">No email or AI download needed. This pilot keeps your progress with this browser for a 30-day session. Clearing its cookies or using another device starts a new profile. Export your work whenever you need it.</p></main>;}

function Home(){const {data}=useContext(Profile),navigate=useNavigate(),[busy,setBusy]=useState(''),[error,setError]=useState('');
  const start=async mission=>{setBusy(mission.id);setError('');try{const res=await api('/rooms',{missionId:mission.id});navigate(`/nest/${res.roomId}#${res.invite}`);}catch(e){setError(e.message);}finally{setBusy('');}};
  const passed=data.progress.filter(p=>p.check_passed).length;
  return <main className="mission-home"><div className="home-intro"><div><span className="eyebrow">YOUR PYTHON PATH</span><h1>Welcome, {data.user.name}.</h1><p>Predict. Debug together. Prove it to yourself.</p></div><div className="progress-count"><strong>{passed}<span>/10</span></strong><span>individual checks passed</span><progress max="10" value={passed}/></div></div>
  {error&&<p role="alert" className="error">{error}</p>}
  <div className="mission-grid">{missions.map(m=>{const progress=data.progress.find(p=>p.mission_id===m.id),room=data.rooms.find(r=>r.mission_id===m.id);return <article className="mission-card" key={m.id}><div className="mission-top"><span className="mission-number">{m.id.padStart(2,'0')}</span><span>{m.minutes} min</span></div><span className="eyebrow">{m.concept}</span><h2>{m.title}</h2><p>{m.brief}</p><div className="card-status">{progress?.check_passed?'✓ Individual check passed':progress?.team_passed?'✓ Shared fix passed · try your check':'Ready to investigate'}</div><div className="card-actions">{room?<button onClick={()=>navigate(`/nest/${room.room_id}`)}>Resume mission</button>:<button disabled={!!busy} onClick={()=>start(m)}>{busy===m.id?'Opening…':'Start solo'}</button>}{room&&<button className="secondary" disabled={!!busy} onClick={()=>start(m)}>New nest</button>}</div></article>;})}</div>
  <p className="small">Your shared fix and individual understanding are tracked separately. These are browser-based practice checks, not certified assessments. Free pilot quotas may pause saving; keep a downloaded copy of important work.</p></main>;
}

function Nest(){
  const {roomId}=useParams(),{data,refresh}=useContext(Profile),navigate=useNavigate();
  const [room,setRoom]=useState(),[error,setError]=useState(''),[connection,setConnection]=useState('Connecting…'),[saveState,setSaveState]=useState('Syncing…');
  const [chat,setChat]=useState([]),[participants,setParticipants]=useState([]),[message,setMessage]=useState(''),[invite,setInvite]=useState(location.hash.slice(1)),[tab,setTab]=useState('mission');
  const [hint,setHint]=useState(0),[personal,setPersonal]=useState(''),[output,setOutput]=useState([]),[checks,setChecks]=useState([]),[runtime,setRuntime]=useState('idle'),[notice,setNotice]=useState('');
  const [prediction,setPrediction]=useState(null),[predictionDone,setPredictionDone]=useState(false),[personalSaved,setPersonalSaved]=useState('');
  const collab=useRef(),runner=useRef(),saveTimer=useRef(),lastCursor=useRef(0),initialPersonal=useRef('');
  const mission=getMission(room?.missionId),myProgress=data.progress.find(p=>p.mission_id===mission?.id),owner=participants.find(p=>p.id===data.user.id)?.role==='owner';
  useEffect(()=>{
    runner.current=createRunner(m=>{if(m.type==='loading')setRuntime('loading');if(m.type==='ready')setRuntime('running');if(m.type==='output')setOutput(o=>[...o,m]);if(m.type==='error'){setOutput(o=>[...o,{kind:'err',text:m.text}]);setRuntime('idle');}if(m.type==='done'||m.type==='stopped')setRuntime('idle');});
    return()=>runner.current.stop();
  },[]);
  useEffect(()=>{
    let active=true;
    (async()=>{try{
      const invitation=location.hash.slice(1);await api(`/rooms/${roomId}/join`,{invite:invitation});
      const state=await api(`/rooms/${roomId}/state`);if(!active)return;
      const m=getMission(state.missionId);if(!m)throw new Error('This mission is unavailable.');
      setRoom(state);setChat(state.chat);setParticipants(state.participants);
      const serverDraft=data.work.find(w=>w.mission_id===m.id);
      let localDraft;try{localDraft=JSON.parse(localStorage.getItem(`cn-check:${data.user.id}:${m.id}`)||'null');}catch{}
      const privateCode=typeof localDraft?.code==='string'&&localDraft.at>(serverDraft?.updated_at||0)?localDraft.code:serverDraft?.code??m.check.starter;
      initialPersonal.current=serverDraft?.code??m.check.starter;setPersonal(privateCode);
      setPrediction(data.progress.find(p=>p.mission_id===m.id)?.prediction??null);
      collab.current=connectRoom(roomId,data.user.id,event=>{
        if(event.type==='connection')setConnection(event.state);
        if(event.type==='save-state')setSaveState(event.state);
        if(event.type==='sync'){setChat(event.chat);setParticipants(event.participants);setRoom({...state,doc:collab.current.doc});}
        if(event.type==='presence')setParticipants(event.participants);
        if(event.type==='chat')setChat(c=>[...c.slice(-59),event.message]);
        if(event.type==='error')setError(event.error);
        if(event.type==='removed'){setConnection('Access ended');setError('You were removed from this nest. Export your device copy before leaving.');}
      });
      await refresh();
    }catch(e){if(active)setError(e.message);}})();
    return()=>{active=false;collab.current?.close();clearTimeout(saveTimer.current);};
  },[roomId,data.user.id]);
  useEffect(()=>{
    if(!mission||personal===initialPersonal.current)return;
    try{localStorage.setItem(`cn-check:${data.user.id}:${mission.id}`,JSON.stringify({code:personal,at:Date.now()}));}catch{}
    setPersonalSaved('Saving private draft…');clearTimeout(saveTimer.current);
    saveTimer.current=setTimeout(()=>api('/progress',{missionId:mission.id,code:personal}).then(()=>setPersonalSaved('Private draft saved')).catch(()=>setPersonalSaved('Draft kept on this device; server save failed')),1200);
  },[personal,mission?.id]);
  const run=async testing=>{
    if(!mission||!collab.current)return;setError('');setNotice('');setChecks([]);setOutput([]);
    const individual=tab==='check',code=individual?personal:collab.current.doc.getText('code').toString();
    try{
      const res=await runner.current.run(code,testing?(individual?mission.check.tests:mission.tests):[]);
      if(res.type!=='done')return;
      setChecks(res.checks||[]);
      if(testing){const passed=res.checks.length>0&&res.checks.every(c=>c.passed);await api('/progress',{missionId:mission.id,attempt:true,...(individual?{checkPassed:passed,code}:{teamPassed:passed})});await refresh();setNotice(passed?(individual?'You solved the individual variation. Your progress is saved.':'Your shared fix passes. Each learner can now try the individual check.'):'Some checks need attention. Compare the expected and actual results.');}
    }catch(e){setError(e.message);setRuntime('idle');}
  };
  if(!mission)return <main className="waiting"><h1>Opening your nest</h1><p role={error?'alert':'status'}>{error||'Loading your saved mission…'}</p><Link to="/">Back to missions</Link></main>;
  return <main className="nest"><div className="nest-heading"><div><span className="eyebrow">MISSION {mission.id.padStart(2,'0')} · {mission.concept}</span><h1>{mission.title}</h1></div><div className="save-status" role="status">{connection}<br/><span>{saveState}</span></div></div>
    {error&&<div role="alert" className="error">{error}<button className="text-button" onClick={()=>setError('')}>Dismiss</button></div>}
    <div className="nest-toolbar"><div className="members">{participants.map((p,i)=><span className={`member member-${i}`} key={p.id}>{p.name}{p.online?'':' · offline'}{p.role==='owner'?' · host':''}{owner&&p.id!==data.user.id&&<button aria-label={`Remove ${p.name}`} onClick={async()=>{try{await api(`/rooms/${roomId}/kick`,{id:p.id});}catch(e){setError(e.message);}}}>×</button>}</span>)}</div><div className="invite-controls">{owner&&<button className="secondary" onClick={async()=>{try{const res=await api(`/rooms/${roomId}/invite`,{});setInvite(res.invite);setNotice('A new invitation is ready. Previous unused invitations no longer work.');}catch(e){setError(e.message);}}}>Invite friends</button>}<button className="secondary" onClick={()=>download(`codenest-${mission.id}.py`,collab.current?.doc.getText('code').toString()||'')}>Export code</button></div></div>
    {owner&&invite&&<div className="invite-box"><label htmlFor="invite-link">Invitation · up to two friends</label><input id="invite-link" readOnly value={`${location.origin}/nest/${roomId}#${invite}`} onFocus={e=>e.target.select()}/><button className="secondary" onClick={()=>navigator.clipboard.writeText(`${location.origin}/nest/${roomId}#${invite}`).then(()=>setNotice('Invitation copied.')).catch(()=>setNotice('Select the invitation above and copy it.'))}>Copy</button></div>}
    <div className="nest-layout"><section className="workspace"><nav className="workspace-tabs" aria-label="Mission view"><button aria-pressed={tab==='mission'} onClick={()=>{runner.current.stop();setTab('mission');setChecks([]);}}>Shared mission</button><button aria-pressed={tab==='check'} onClick={()=>{runner.current.stop();setTab('check');setChecks([]);}}>Individual check {myProgress?.check_passed?'✓':''}</button></nav>
      <div className="brief"><h2>{tab==='check'?'Your turn, on your own':'Investigate the bug'}</h2><p>{tab==='check'?mission.check.brief:mission.brief}</p>{tab==='check'?<p className="small">Only you can see this draft. Hints and tutor are hidden for your check. {personalSaved}</p>:<details><summary>Before editing: predict the output</summary><p>{mission.prediction.question}</p><fieldset>{mission.prediction.choices.map((choice,i)=><label key={i}><input type="radio" name="prediction" checked={prediction===i} onChange={()=>{setPrediction(i);setPredictionDone(false);}}/>{choice}</label>)}</fieldset><button className="secondary" disabled={prediction===null} onClick={async()=>{try{await api('/progress',{missionId:mission.id,prediction});setPredictionDone(true);}catch(e){setError(e.message);}}}>Check prediction</button>{predictionDone&&<p>{prediction===mission.prediction.answer?'Correct. ': 'Try tracing it again. '}{mission.prediction.why}</p>}</details>}</div>
      {tab==='check'?<textarea className="code-area private-code" aria-label="Individual Python code" spellCheck="false" value={personal} onChange={e=>setPersonal(e.target.value)}/>:room.doc?<SharedEditor doc={room.doc} onCursor={line=>{if(Date.now()-lastCursor.current>250){lastCursor.current=Date.now();collab.current.send({type:'cursor',line});}}}/>:<p className="waiting">Synchronizing editor…</p>}
      <div className="run-bar"><button disabled={runtime!=='idle'||!room.doc} onClick={()=>run(false)}>Run Python</button><button disabled={runtime!=='idle'||!room.doc} onClick={()=>run(true)}>{tab==='check'?'Check my understanding':'Test the fix'}</button><button className="secondary" disabled={runtime==='idle'} onClick={()=>runner.current.stop()}>Stop</button><span>{runtime==='loading'?'Loading Python…':runtime==='running'?'Running…':'Python runs on your device'}</span></div>
      <div className="console" role="log" aria-label="Python output">{output.length?output.map((line,i)=><pre className={line.kind==='err'?'error-text':''} key={i}>{line.text}</pre>):<p>Run the program to see its output. First run downloads about 14 MB of Python files.</p>}</div>
      {!!checks.length&&<div className="checks" aria-label="Test results">{checks.map((c,i)=><p key={i} className={c.passed?'success':'error-text'}>{c.passed?'✓':'×'} Check {i+1}: {c.passed?'passed':`expected ${c.expected}; got ${c.actual}`}</p>)}</div>}
      {notice&&<p className="notice" role="status">{notice}</p>}
      {myProgress?.check_passed&&<button className="next-mission" onClick={()=>navigate('/')}>Choose your next mission →</button>}
    </section><aside className="learning-sidebar">{tab==='mission'&&<><section className="guidance"><h2>Understand the idea</h2><p>{mission.notes}</p><h3>Reviewed hints</h3>{mission.hints.slice(0,hint).map((h,i)=><p className="hint" key={i}><b>{i+1}.</b> {h}</p>)}<button className="secondary" disabled={hint>=mission.hints.length} onClick={()=>setHint(h=>h+1)}>{hint===0?'Give me a small hint':hint<3?'Show the next hint':'All hints shown'}</button></section><Tutor mission={mission} getCode={()=>collab.current?.doc.getText('code').toString()||''}/></>}
      <section className="team-chat"><h2>Team conversation</h2><p className="small">Take turns predicting, coding and reviewing.</p><div className="chat-messages" role="log" aria-label="Team chat">{chat.length?chat.map(c=><p key={c.id}><b>{c.name}</b><span>{c.text}</span></p>):<p className="small">Start solo, or invite a friend and talk through the bug.</p>}</div><form onSubmit={e=>{e.preventDefault();if(!message.trim())return;collab.current.send({type:'chat',text:message});setMessage('');}}><label className="sr-only" htmlFor="chat-message">Message your team</label><input id="chat-message" value={message} maxLength={500} onChange={e=>setMessage(e.target.value)} placeholder="What do you think is happening?"/><button disabled={connection!=='Connected'}>Send</button></form></section>
    </aside></div></main>;
}
function NestRoute(){const {roomId}=useParams();return <Nest key={roomId}/>;}
export default function Pilot(){
  const [data,setData]=useState(),[loaded,setLoaded]=useState(false),[error,setError]=useState('');
  const refresh=async()=>{try{setData(await api('/me'));setError('');}catch(e){if(e.status===401)setData(null);else setError(e.message);}finally{setLoaded(true);}};
  useEffect(()=>{refresh();},[]);
  return <Profile.Provider value={{data,refresh}}><div className="pilot"><Header/>{!loaded?<main className="waiting">Loading your progress…</main>:error?<main className="waiting"><p role="alert">{error}</p><button onClick={refresh}>Retry</button></main>:!data?<NameGate/>:<Routes><Route path="/nest/:roomId" element={<NestRoute/>}/><Route path="*" element={<Home/>}/></Routes>}</div></Profile.Provider>;
}
