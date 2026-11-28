import {lazy,Suspense,useState} from 'react';
import PlainEditor from './PlainEditor.jsx';
const CodeEditor=lazy(()=>import('./CodeEditor.jsx'));

export default function SharedEditor({doc,onCursor}){
  const [plain,setPlain]=useState(()=>matchMedia('(max-width: 700px)').matches);
  return <div className="shared-editor">
    <div className="editor-label"><span>main.py <span className="subtle">· shared with your nest</span></span><button className="text-button" onClick={()=>setPlain(!plain)}>{plain?'Use code editor':'Use plain editor'}</button></div>
    {plain?<PlainEditor doc={doc}/>:<Suspense fallback={<p className="waiting">Loading code editor… You can switch to the plain editor above.</p>}><CodeEditor doc={doc} onCursor={onCursor}/></Suspense>}
  </div>;
}
