import {lazy,Suspense,useEffect,useRef,useState} from 'react';
import {Link,useLocation,useNavigate,useParams} from 'react-router-dom';
import {GraduationCap,Users,Play,Square,Terminal,Trash2,Sprout,CheckCheck,LockKeyhole,Compass,ChartNoAxesColumnIncreasing,ShieldCheck,HelpCircle,SquareCode,Download,Clock,ArrowLeft,CheckCircle2} from 'lucide-react';
import {getMission} from '../../../shared/missions.mjs';
import {createRunner} from '../pilot/runner.js';
import PlainEditor from '../pilot/PlainEditor.jsx';
import {useApp} from './App.jsx';
import {FILES,joinRoom,connectPrivateRoom} from './rooms.js';
import {useAI,aiPreference,restoreAI,stopAI} from './ai.js';
import {readProgress,saveProgress} from './progress.js';
import {evaluateTask} from './learning.js';
import {Brand,Button,Alert,Modal,download} from './components.jsx';
import {TutorPanel} from './TutorPanel.jsx';
import {LearningDialog,ReportDialog} from './LearningDialog.jsx';
import {MissionDialog,IndividualDialog} from './MissionDialog.jsx';
import {AccountDialog} from './AccountDialog.jsx';
const CodeEditor=lazy(()=>import('../pilot/CodeEditor.jsx'));
export function RoomPage({learning=false}){
  const {roomId}=useParams();return <Workspace key={roomId} roomId={roomId} learning={learning}/>;
}
function Workspace({roomId,learning}){
  const {data,refresh}=useApp(),navigate=useNavigate(),location=useLocation(),ai=useAI();
  const [room,setRoom]=useState(),[connection,setConnection]=useState('Connecting…'),[saved,setSaved]=useState('Synchronizing…'),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const [plain,setPlain]=useState(()=>matchMedia('(max-width:700px)').matches),[modal,setModal]=useState(''),[invite,setInvite]=useState(''),[remove,setRemove]=useState(null);
  const [output,setOutput]=useState([]),[runtime,setRuntime]=useState('idle'),[task,setTask]=useState(null),[submission,setSubmission]=useState(null),[report,setReport]=useState(null),[missionId,setMissionId]=useState(null),[clock,setClock]=useState(Date.now()),[reviewing,setReviewing]=useState(false),[cursor,setCursor]=useState('');
  const collab=useRef(),runner=useRef(),reviewAbort=useRef(),lastCursor=useRef(0),taskRef=useRef(),roomRef=useRef();taskRef.current=task;roomRef.current=room;
  const mission=getMission(missionId),owner=room?.members.find(m=>m.id===data.user.id)?.role==='owner',frozen=task?.status==='submitted',editorLocked=learning&&frozen;
  useEffect(()=>{
    runner.current=createRunner(event=>{if(event.type==='loading')setRuntime('loading');if(event.type==='ready')setRuntime('running');if(event.type==='output')setOutput(lines=>[...lines,event]);if(event.type==='error'){setOutput(lines=>[...lines,{kind:'err',text:event.text}]);setRuntime('idle');}if(['done','stopped'].includes(event.type))setRuntime('idle');});
    const timer=setInterval(()=>setClock(Date.now()),1000);return()=>{runner.current.stop();clearInterval(timer);};
  },[]);
  useEffect(()=>{
    let active=true,client;
    (async()=>{try{
      const joined=await joinRoom(roomId,data.user,location.hash.slice(1));if(!active)return;
      if(!aiPreference()&&!sessionStorage.getItem('cn-ai-choice:'+roomId)){navigate(`/room/${roomId}/setup${learning?'?next=learn':''}${location.hash}`,{replace:true});return;}
      client=connectPrivateRoom(roomId,data.user,event=>{
        if(!active)return;
        if(event.type==='connection')setConnection(event.state);
        if(event.type==='save-state')setSaved(event.state);
        if(event.type==='sync')setRoom({...event.state,docs:event.docs});
        if(event.type==='presence')setRoom(current=>current?{...current,members:event.members}:current);
        if(event.type==='task'){setTask(event.task);setSubmission(event.submission);setReport(event.report);}
        if(event.type==='error')setError(event.error);
        if(event.type==='cursor'){const member=roomRef.current?.members?.find(m=>m.id===event.by);setCursor(`${member?.name||'A teammate'} is editing ${FILES[event.file]} · line ${event.line}`);}
      },joined);collab.current=client;
      await client.ready;
      await refresh();
    }catch(e){if(active)setError(e.message);}})();
    return()=>{active=false;client?.close();};
  },[roomId,data.user.id]);
  useEffect(()=>{restoreAI();},[]);
  useEffect(()=>{if(!learning||aiPreference()==='enabled'||['ready','thinking','checking','downloading','loading'].includes(ai.status))return;navigate(`/room/${roomId}/setup?next=learn${location.hash}`,{replace:true});},[learning,ai.status]);
  useEffect(()=>{
    if(!room?.docs)return;
    const lesson=room.docs[0].getMap('lesson');
    const pending=sessionStorage.getItem('cn-mission:'+roomId);
    if(pending&&!lesson.get('missionId')){lesson.set('missionId',pending);sessionStorage.removeItem('cn-mission:'+roomId);}
    const update=()=>setMissionId(lesson.get('missionId')||null);lesson.observe(update);update();return()=>lesson.unobserve(update);
  },[room?.docs]);
  function replaceMain(code,lessonId=null){const doc=collab.current.docs[0],text=doc.getText('code');doc.transact(()=>{text.delete(0,text.length);text.insert(0,code);doc.getMap('lesson').set('missionId',lessonId);});}
  async function safely(work){setError('');try{return await work();}catch(e){setError(e.message);return null;}}
  async function run(testing=false){
    if(!collab.current||runtime!=='idle')return;setError('');setOutput([]);setNotice('');
    await safely(async()=>{
      const files=collab.current.getFiles(),result=await runner.current.run(files,testing?mission?.tests||task?.tests||[]:[],'main.py');
      if(result.type==='done'){setOutput(lines=>[...lines,{kind:'success',text:`Finished in ${result.ms} ms.`},...(result.checks||[]).map((c,i)=>({kind:c.passed?'success':'err',text:`Check ${i+1}: ${c.passed?'passed':`expected ${c.expected}; got ${c.actual}`}`}))]);
        if(testing&&mission){const values=await readProgress(data.user,data.progress),previous=values[mission.id],passed=result.checks.length>0&&result.checks.every(c=>c.passed);await saveProgress(data.user,mission.id,{...previous,teamPassed:!!(previous.teamPassed||passed),attempts:(previous.attempts||0)+1});await refresh();setNotice(passed?'Your shared fix passes. Each learner can try the individual check.':'Some checks need attention. Compare expected and actual results.');}
      }
    });
  }
  async function waitSaved(){for(let i=0;i<50;i++){if(collab.current.saved())return;await new Promise(resolve=>setTimeout(resolve,100));}throw Error('Wait for the room to reconnect and all changes to save.');}
  async function prepare(next){replaceMain(next.starter);await collab.current.task('prepare',{task:next,minutes:next.minutes,update:collab.current.snapshot()});setModal('');setNotice('Your challenge is prepared. The host can start the timer when everyone is ready.');}
  async function submitTask(){if(Object.values(collab.current.getFiles()).reduce((n,code)=>n+code.length,0)>6000)throw Error('For local AI evaluation, shorten your file to 6,000 characters before submitting.');await waitSaved();await collab.current.task('submit');setNotice('The exact saved file is frozen. Evaluate the submission to create your report.');}
  async function evaluate(){if(!submission||!task)return;setReviewing(true);reviewAbort.current=new AbortController();await safely(async()=>{const files=await collab.current.frozenFiles(submission),value=await evaluateTask(task,files,runner.current,setNotice,reviewAbort.current.signal);await collab.current.task('report',{report:value,submissionId:submission.id});setModal('report');});setReviewing(false);}
  const seconds=task?.deadline?Math.max(0,Math.ceil((task.deadline-clock)/1000)):0;
  const timerText=task?.status==='running'?`${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`:task?.status==='draft'?`${task.minutes} min`:'';
  if(!room)return <><header className="cn-page-header"><Brand/><Link to="/rooms">Back to rooms</Link></header><main className="cn-page"><h1>Opening your room.</h1><p role="status">Verifying access and loading your workspace…</p><Alert>{error}</Alert></main></>;
  return <div className="cn-dashboard"><header className="cn-topbar"><Brand/><div className="cn-room-name"><strong>{room.title}</strong><small><LockKeyhole size={11}/>Private room · {learning?'Learning mode':'Practice mode'}</small></div><div className="cn-team-avatars" aria-label={`${room.members.length} room members`}>{room.members.map((member,i)=><span key={member.id} className={`cn-avatar color-${i}`} title={`${member.name}${member.role==='owner'?' · host':''}${member.online?' · online':' · offline'}`}>{member.name?.charAt(0).toUpperCase()}</span>)}</div><Button className="cn-team-button" onClick={()=>setModal('team')}><Users size={15}/>Team {room.members.length}/3</Button>{learning?<Button onClick={()=>navigate('/room/'+roomId)}><ArrowLeft size={15}/>Practice</Button>:<Button primary className="cn-learning-button" onClick={()=>navigate('/room/'+roomId+'/learn')}><GraduationCap size={17}/>Start Learning Mode</Button>}</header>
    {error&&<div className="cn-room-alert"><Alert>{error}</Alert><button onClick={()=>setError('')} aria-label="Dismiss error">×</button></div>}
    <div className="cn-dashboard-body"><nav className="cn-activity" aria-label="Workspace navigation"><button className="active" aria-label="Code workspace" onClick={()=>setModal('')}><SquareCode/></button><button aria-label="Beginner missions" onClick={()=>setModal('missions')}><Compass/></button><Link aria-label="My learning progress" to="/progress"><ChartNoAxesColumnIncreasing/></Link><button className="cn-bottom-action" aria-label="Account and security" onClick={()=>setModal('account')}><ShieldCheck/></button><button aria-label="Getting started" onClick={()=>setModal('help')}><HelpCircle/></button></nav>
    <main className="cn-editor-column"><div className="cn-editor-toolbar"><strong className="cn-single-file">main.py</strong><div className="cn-run-actions"><button className="cn-editor-choice" onClick={()=>setPlain(!plain)}>{plain?'Code editor':'Plain editor'}</button><Button className="cn-run" disabled={runtime!=='idle'||reviewing} onClick={()=>run(false)}><Play size={13}/>Run</Button>{runtime!=='idle'&&<Button onClick={()=>runner.current.stop()}><Square size={12}/>Stop</Button>}</div></div>
    <section className={`cn-brief ${learning?'learning':''}`}><span className="cn-brief-symbol">{learning?<GraduationCap/>:<Sprout/>}</span><div><strong>{learning?(task?.title||'A new challenge starts with curiosity.'):mission?.title||'Small steps. Real skills.'}</strong><p>{learning?(task?.brief||'Choose a topic and let your local tutor build a task for your team.'):mission?.brief||'Try changing a name below, then press Run.'}</p></div>{learning&&timerText&&<span className="cn-timer"><Clock size={14}/>{timerText}</span>}</section>
    {learning&&<div className="cn-challenge-actions">{owner&&!task&&<Button primary onClick={()=>setModal('learning')} disabled={ai.status!=='ready'}><GraduationCap size={15}/>Generate task</Button>}{owner&&task?.status==='draft'&&<Button primary onClick={()=>safely(async()=>{await waitSaved();await collab.current.task('start');})}>Start {task.minutes}-minute challenge</Button>}{owner&&task?.status==='running'&&<Button primary onClick={()=>safely(submitTask)}>Submit team work</Button>}{owner&&frozen&&!report&&<Button primary disabled={reviewing||ai.status!=='ready'} onClick={evaluate}>{reviewing?'Evaluating on your device…':'Evaluate frozen submission'}</Button>}{reviewing&&<Button onClick={()=>{reviewAbort.current?.abort(Error('Evaluation stopped. Your frozen submission is safe.'));runner.current.stop();stopAI('Local AI review stopped. Your frozen submission is safe.');setReviewing(false);setNotice('Evaluation stopped. Reload the saved tutor when you are ready to retry.');}}>Stop review</Button>}{report&&<Button primary onClick={()=>setModal('report')}>View report · {report.score}/10</Button>}{owner&&frozen&&<Button disabled={reviewing} onClick={()=>safely(async()=>{await collab.current.task('practice');navigate('/room/'+roomId);setNotice('Practice Mode is ready. Your editor is unlocked.');})}>Finish & return to practice</Button>}{!owner&&!task&&<p className="cn-small">The host can generate your next team challenge.</p>}{!owner&&frozen&&!report&&<p className="cn-small">Submitted. Your host can generate the local evaluation report.</p>}{task&&<span className="cn-small">{task.status==='submitted'?'Submission frozen':task.status==='running'?'Everyone can edit & run':'Ready when your team is'}</span>}</div>}
    {!learning&&frozen&&<p className="cn-practice-draft" role="status"><CheckCircle2 size={15}/>Practice Mode is editable. Your submitted challenge remains frozen for its report.</p>}
    {mission&&!learning&&<div className="cn-mission-actions"><Button disabled={runtime!=='idle'} onClick={()=>run(true)}>Test the fix</Button><Button onClick={()=>setModal('individual')}>Individual check</Button><details><summary>Predict before running</summary><p>{mission.prediction.question}</p>{mission.prediction.choices.map((choice,i)=><Button key={i} onClick={()=>setNotice(`${i===mission.prediction.answer?'Correct. ':'Trace it again. '}${mission.prediction.why}`)}>{choice}</Button>)}</details></div>}
    <div className="cn-editor-surface">{plain?<PlainEditor doc={room.docs[0]} readOnly={editorLocked}/>:<Suspense fallback={<p className="cn-loading">Opening the editor…</p>}><CodeEditor height="100%" doc={room.docs[0]} readOnly={editorLocked} onCursor={line=>{if(Date.now()-lastCursor.current>350){lastCursor.current=Date.now();collab.current.cursor(line);}}}/></Suspense>}</div>
    <div className="cn-editor-status"><span><CheckCheck size={12}/>{saved==='Saved'?'All changes saved':saved}</span><span>{cursor||'Python 3 · UTF-8'}</span></div>
    <section className="cn-terminal"><div className="cn-terminal-heading"><h2><Terminal size={14}/>Terminal <span>{runtime==='loading'?'Loading Python':runtime==='running'?'Running':'Output'}</span></h2><div><button className="cn-icon-button" aria-label="Export Python file" onClick={()=>download(FILES[0],collab.current.getFiles()[FILES[0]])}><Download size={14}/></button><button className="cn-icon-button" aria-label="Clear terminal" onClick={()=>setOutput([])}><Trash2 size={14}/></button></div></div><div className="cn-terminal-output" role="log" aria-label="Python output">{output.length?output.map((line,i)=><pre className={line.kind==='err'?'error':line.kind==='success'?'success':''} key={i}>{line.text}</pre>):<p>Run your code to see what happens.<br/><span>Python runs in an isolated browser runner. First run loads about 14 MB.</span></p>}</div>{notice&&<p className="cn-run-notice" role="status">{notice}</p>}</section></main>
    <aside className="cn-right-column"><TutorPanel roomId={roomId} mission={mission} getFiles={()=>collab.current.getFiles()}/></aside></div>
    <footer className="cn-bottom-bar"><span><i className={connection==='Connected'?'online':''}/>{connection}</span><span>1 Python file <span>·</span>Room content stored by CodeNest</span></footer>
    {modal==='learning'&&<LearningDialog runner={runner.current} onPrepared={prepare} onClose={()=>setModal('')}/>}{modal==='report'&&report&&<ReportDialog report={report} onClose={()=>setModal('')}/>}{modal==='missions'&&<MissionDialog onChoose={m=>{if(editorLocked){setError('Return to Practice Mode before opening another mission.');return;}replaceMain(m.starter,m.id);setModal('');navigate('/room/'+roomId);}} onClose={()=>setModal('')}/>}{modal==='individual'&&mission&&<IndividualDialog mission={mission} onClose={()=>setModal('')}/>}{modal==='account'&&<AccountDialog onClose={()=>setModal('')}/>}
    {modal==='team'&&<Modal title="Your learning circle" eyebrow="PRIVATE ROOM · THREE MEMBERS MAXIMUM" onClose={()=>{setModal('');setRemove(null);}}><div className="cn-member-list">{room.members.map(member=><div key={member.id}><span className="cn-avatar">{member.name.charAt(0).toUpperCase()}</span><span><b>{member.name}{member.id===data.user.id?' (you)':''}</b><small>{member.role==='owner'?'Host':'Member'} · {member.online?'online':'offline'}</small></span>{owner&&member.id!==data.user.id&&<Button onClick={()=>setRemove(member)}>Remove</Button>}</div>)}</div>{remove&&<div className="cn-remove-warning"><p>Remove {remove.name}? They will lose room access, but may retain copies of work they already saw.</p><Button onClick={()=>safely(async()=>{await collab.current.remove(remove.id,room.members,room.title);setRemove(null);setInvite('');})}>Remove member</Button></div>}{owner&&<><Button primary className="cn-full" onClick={()=>safely(async()=>setInvite(await collab.current.invitation()))}>Create invitation</Button>{invite&&<><label>Invitation link<input readOnly value={invite} onFocus={e=>e.target.select()}/></label><Button onClick={()=>navigator.clipboard.writeText(invite).then(()=>setNotice('Invitation copied.')).catch(()=>setNotice('Select the invitation and copy it.'))}>Copy invitation</Button></>}<p className="cn-small">Share this link only with people you want to invite. Creating a new invitation replaces previous unused invitations.</p></>}</Modal>}
    {modal==='help'&&<Modal title="Your first minute, sorted." eyebrow="WELCOME TO CODENEST" onClose={()=>setModal('')}><ol className="cn-tour"><li><b>Make a small change.</b> Start in main.py. Try changing one of the names.</li><li><b>Run your code.</b> The terminal below shows the result.</li><li><b>Ask for a hint.</b> Your local tutor helps you understand. Reviewed mission hints work without AI.</li><li><b>Learn together.</b> Start Learning Mode for a timed team challenge, then try your individual learning checks.</li></ol><Button primary className="cn-full" onClick={()=>setModal('')}>Let’s try it</Button></Modal>}
  </div>;
}
