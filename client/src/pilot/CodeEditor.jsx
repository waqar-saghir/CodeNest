import {useEffect,useRef} from 'react';
import Editor,{loader} from '@monaco-editor/react';
import * as monaco from 'monaco-editor/esm/vs/editor/editor.api';
import 'monaco-editor/esm/vs/basic-languages/python/python.contribution';
import EditorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker';
import {MonacoBinding} from 'y-monaco';
self.MonacoEnvironment={getWorker:()=>new EditorWorker()};
loader.config({monaco});

export default function CodeEditor({doc,onCursor,height='390px',readOnly=false}){
  const binding=useRef(),instance=useRef();
  useEffect(()=>()=>binding.current?.destroy(),[doc]);
  useEffect(()=>{instance.current?.updateOptions({readOnly});},[readOnly]);
  return <Editor height={height} theme="vs-dark" language="python" defaultValue={doc.getText('code').toString()} onMount={editor=>{
    instance.current=editor;
    binding.current?.destroy();binding.current=new MonacoBinding(doc.getText('code'),editor.getModel(),new Set([editor]));
    editor.onDidChangeCursorPosition(e=>onCursor?.(e.position.lineNumber));
  }} options={{fontSize:14,lineHeight:23,padding:{top:20},readOnly,minimap:{enabled:false},scrollBeyondLastLine:false,automaticLayout:true,tabSize:4,wordWrap:'on',accessibilitySupport:'on',ariaLabel:'Shared Python code'}}/>;
}
