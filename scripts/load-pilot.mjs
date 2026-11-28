import {chromium} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import {networkFault} from '../tests/network-fault.mjs';
const base=process.env.CODENEST_TEST_URL||'http://127.0.0.1:8787',duration=Number(process.env.CODENEST_LOAD_SECONDS||1800);
const browser=await chromium.launch({channel:'chrome',headless:true}),clients=[],rooms=[],latencies=[],failures=[];
const post=async(c,path,data)=>{const r=await c.request.post(base+'/api'+path,{headers:{Origin:new URL(base).origin},data});if(!r.ok())throw Error(`${path}: ${r.status()} ${await r.text()}`);return r.json();};
const started=new Date().toISOString();let completedRounds=0,offlineChecks=0;
try{
  for(let r=0;r<10;r++){
    const group=[];let nest;
    for(let p=0;p<3;p++){
      const context=await browser.newContext({viewport:{width:640,height:900}});clients.push(context);
      await post(context,'/session',{name:`Load ${r+1}-${p+1}`});
      if(p===0)nest=await post(context,'/rooms',{missionId:String(r+1)});
      const page=await context.newPage(),network=await networkFault(page);await page.goto(`${base}/nest/${nest.roomId}#${nest.invite}`);
      await page.waitForFunction(()=>document.querySelector('.save-status')?.textContent.includes('Connected'));
      const editor=page.getByRole('textbox',{name:'Shared Python code',exact:true});await editor.waitFor();group.push({context,page,editor,network});
    }
    rooms.push(group);console.log(`Ready: ${rooms.length} rooms, ${clients.length} independent clients`);
  }
  const begin=Date.now();let round=0;
  while(Date.now()-begin<duration*1000){
    const tick=Date.now(),marker=`\n# load-check-${round}`;
    await Promise.all(rooms.map(async(group,index)=>{
      const sender=group[round%3];
      if(round===40||round===80){
        await sender.context.setOffline(true);await sender.network.disconnect();
        await sender.page.waitForFunction(()=>document.querySelector('.save-status')?.textContent.includes('Offline'));
        await sender.editor.fill(await sender.editor.inputValue()+`\n# offline-${round}-${index}`);await sender.context.setOffline(false);sender.network.reconnect();
        await sender.page.waitForFunction(()=>document.querySelector('.save-status')?.textContent.includes('Connected'));
        for(const peer of group)await peer.page.waitForFunction(m=>document.querySelector('textarea[aria-label="Shared Python code"]')?.value.includes(m),`offline-${round}-${index}`);
        offlineChecks++;
      }
      const then=Date.now();await sender.editor.fill(await sender.editor.inputValue()+marker);
      await Promise.all(group.map(peer=>peer.page.waitForFunction(m=>document.querySelector('textarea[aria-label="Shared Python code"]')?.value.includes(m),`load-check-${round}`,{timeout:10000})));
      latencies.push(Date.now()-then);
      const values=await Promise.all(group.map(peer=>peer.editor.inputValue()));if(new Set(values).size!==1)throw Error(`Room ${index} diverged at round ${round}`);
    }));
    completedRounds++;round++;if(round%4===0)console.log(`Elapsed ${Math.round((Date.now()-begin)/1000)}s; ${completedRounds} rounds; ${latencies.length} converged edits`);
    await new Promise(resolve=>setTimeout(resolve,Math.min(Math.max(0,15000-(Date.now()-tick)),Math.max(0,duration*1000-(Date.now()-begin)))));
  }
}catch(e){failures.push(e.message);console.error(e);}finally{
  await Promise.all(clients.map(c=>c.close()));await browser.close();latencies.sort((a,b)=>a-b);
  const report={started,finished:new Date().toISOString(),base,location:'User Windows workstation, Asia/Karachi; loopback local Worker',roomCount:rooms.length,clientCount:clients.length,targetSeconds:duration,completedRounds,offlineChecks,samples:latencies.length,p50Ms:latencies[Math.floor(latencies.length*.5)],p95Ms:latencies[Math.floor(latencies.length*.95)],maxMs:latencies.at(-1),failures};
  await mkdir('test-results',{recursive:true});await writeFile('test-results/load.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
  if(failures.length||rooms.length!==10||completedRounds<Math.floor(duration/15)||report.p95Ms>500)process.exitCode=1;
}
