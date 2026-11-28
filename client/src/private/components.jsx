import {useEffect,useRef} from 'react';
import {Link} from 'react-router-dom';
import {CodeXml,X,ArrowLeft,ShieldCheck} from 'lucide-react';
export function Brand(){return <Link className="cn-brand" to="/rooms"><CodeXml/><span>CodeNest</span></Link>;}
export function Button({children,primary=false,className='',...props}){return <button className={`cn-button ${primary?'primary':''} ${className}`} {...props}>{children}</button>;}
export function Alert({children}){return children?<div className="cn-alert" role="alert">{children}</div>:null;}
export function PageHeader({children}){return <header className="cn-page-header"><Brand/><div>{children}</div></header>;}
export function Page({eyebrow,title,intro,children,back='/rooms',wide=false}){return <><PageHeader><Link className="cn-muted-link" to={back}><ArrowLeft size={14}/>Back to rooms</Link></PageHeader><main className={`cn-page ${wide?'wide':''}`}><div className="cn-eyebrow">{eyebrow}</div><h1>{title}</h1><p className="cn-intro">{intro}</p>{children}</main></>;}
export function PrivacyNote(){return <p className="cn-privacy-note"><ShieldCheck size={13}/><Link to="/privacy">Private rooms. AI on your device. · Privacy details</Link></p>;}
export function Modal({title,eyebrow,children,onClose,wide=false}){
  const ref=useRef();
  useEffect(()=>{const dialog=ref.current,prior=document.activeElement;dialog.showModal();return()=>{dialog.close();prior?.focus?.();};},[]);
  return <dialog ref={ref} className={`cn-modal ${wide?'wide':''}`} onCancel={e=>{e.preventDefault();onClose();}} onClick={e=>{if(e.target===e.currentTarget)onClose();}}><button className="cn-icon-button cn-close" aria-label="Close dialog" onClick={onClose}><X/></button>{eyebrow&&<div className="cn-eyebrow">{eyebrow}</div>}<h2>{title}</h2>{children}</dialog>;
}
export function download(name,value,type='text/plain'){const url=URL.createObjectURL(new Blob([value],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
