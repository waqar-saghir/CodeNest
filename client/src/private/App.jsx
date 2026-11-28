import {createContext,useCallback,useContext,useEffect,useState} from 'react';
import {Routes,Route,useLocation,useNavigate} from 'react-router-dom';
import {api} from './api.js';
import {RoomsPage} from './RoomsPage.jsx';
import {RoomPage} from './RoomPage.jsx';
import {SetupPage} from './SetupPage.jsx';
import {ProgressPage} from './ProgressPage.jsx';
import {PrivacyPage} from './PrivacyPage.jsx';
import {AuthPage} from './AuthPage.jsx';
import {PageHeader,Button,Alert} from './components.jsx';
import './theme.css';
const AppContext=createContext();
export const useApp=()=>useContext(AppContext);
export default function App(){
  const [data,setData]=useState(null),[loaded,setLoaded]=useState(false),[error,setError]=useState('');
  const location=useLocation(),navigate=useNavigate();
  const refresh=useCallback(async()=>{
    try{const next=await api('/me');setData(next);setError('');return next;}
    catch(e){if(e.status===401)setData(null);else setError(e.message);return null;}
    finally{setLoaded(true);}
  },[]);
  useEffect(()=>{refresh();},[refresh]);
  useEffect(()=>{
    if(!data&&/^\/room\//.test(location.pathname)&&location.hash)sessionStorage.setItem('cn-pending-invite',location.pathname+location.hash);
    if(data){const pending=sessionStorage.getItem('cn-pending-invite');if(pending){sessionStorage.removeItem('cn-pending-invite');if(/^\/room\/[a-f0-9-]{36}#/.test(pending))navigate(pending,{replace:true});}}
  },[data,location.pathname,location.hash,navigate]);
  const logout=async(all=false)=>{await api(all?'/auth/logout-all':'/auth/logout',{});setData(null);navigate('/login');};
  return <AppContext.Provider value={{data,refresh,logout}}><div className="cn-app">
    {location.pathname==='/privacy'?<PrivacyPage/>:!loaded?<><PageHeader/><main className="cn-loading" role="status">Opening your workspace…</main></>:error?<><PageHeader/><main className="cn-page"><Alert>{error}</Alert><Button onClick={refresh}>Try again</Button></main></>:!data?<AuthPage/>:<Routes><Route path="/rooms" element={<RoomsPage/>}/><Route path="/room/:roomId/setup" element={<SetupPage/>}/><Route path="/room/:roomId/learn" element={<RoomPage learning/>}/><Route path="/room/:roomId" element={<RoomPage/>}/><Route path="/progress" element={<ProgressPage/>}/><Route path="*" element={<RoomsPage/>}/></Routes>}
  </div></AppContext.Provider>;
}
