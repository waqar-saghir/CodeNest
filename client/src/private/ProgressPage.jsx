import {useEffect,useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {CheckCircle2,LockKeyhole} from 'lucide-react';
import {missions} from '../../../shared/missions.mjs';
import {useApp} from './App.jsx';
import {readProgress} from './progress.js';
import {createRoom} from './rooms.js';
import {Page,Button,Alert} from './components.jsx';
import {IndividualDialog} from './MissionDialog.jsx';
export function ProgressPage(){
  const {data,refresh}=useApp(),navigate=useNavigate(),[progress,setProgress]=useState({}),[error,setError]=useState(''),[busy,setBusy]=useState(false),[individual,setIndividual]=useState();
  useEffect(()=>{readProgress(data.user,data.progress).then(setProgress).catch(e=>setError(e.message));},[data.progress]);
  async function start(mission){setBusy(true);setError('');try{const room=await createRoom(data.user,mission.title,[mission.starter]);await refresh();sessionStorage.setItem('cn-mission:'+room.roomId,mission.id);navigate(`/room/${room.roomId}#${room.fragment}`);}catch(e){setError(e.message);}finally{setBusy(false);}}
  const complete=Object.values(progress).filter(p=>p.checkPassed).length;
  return <Page wide eyebrow="YOUR PYTHON PATH" title="Your progress, your pace." intro="Learn with your team. Check what you understand for yourself."><div className="cn-progress-summary"><span><LockKeyhole size={16}/>Your personal learning progress</span><b>{complete} / 10 individual checks</b><progress value={complete} max={10}/></div><Alert>{error}</Alert><div className="cn-curriculum">{missions.map(m=><article key={m.id}><div className="cn-mission-top"><span>{m.id.padStart(2,'0')}</span><span>{m.minutes} min</span></div><div className="cn-eyebrow">{m.concept}</div><h2>{m.title}</h2><p>{m.brief}</p><div className="cn-mission-result">{progress[m.id]?.checkPassed?<><CheckCircle2 size={15}/>Individual check passed</>:progress[m.id]?.teamPassed?'Shared fix passed · try your check':'Ready when you are'}</div><div className="cn-inline"><Button primary disabled={busy} onClick={()=>start(m)}>Practise</Button><Button onClick={()=>setIndividual(m)}>Individual check</Button></div></article>)}</div>{individual&&<IndividualDialog mission={individual} onClose={()=>setIndividual(null)}/>}</Page>;
}
