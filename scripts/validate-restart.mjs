import {chromium,expect} from '@playwright/test';
import {spawn,execFileSync} from 'node:child_process';
import {openSync,closeSync} from 'node:fs';
import {writeFile} from 'node:fs/promises';
const base='http://127.0.0.1:8790',persist='.wrangler/restart-test';
const cli='node_modules/wrangler/bin/wrangler.js';
execFileSync(process.execPath,[cli,'d1','migrations','apply','DB','--local','--persist-to',persist],{stdio:'pipe',windowsHide:true});
const log=openSync('test-results/restart-worker.log','a');let server,browser;const contexts=[];
const report={at:new Date().toISOString(),scope:'Isolated local Worker restart with actual Chrome sessions',checks:[]};
async function start(){
  server=spawn(process.execPath,[cli,'dev','--local','--ip','127.0.0.1','--port','8790','--persist-to',persist,'--assets','client/.wrangler/release-assets'],{stdio:['ignore',log,log],windowsHide:true});
  for(let i=0;i<120;i++){
    if(server.exitCode!==null)throw Error('Test Worker stopped during startup');
    try{if((await fetch(base+'/api/health')).ok)return;}catch{}
    await new Promise(resolve=>setTimeout(resolve,250));
  }throw Error('Test Worker startup timed out');
}
function stop(){if(server){execFileSync('taskkill',['/PID',String(server.pid),'/T','/F'],{stdio:'pipe',windowsHide:true});server=null;}}
const post=(c,path,data)=>c.request.post(base+'/api'+path,{headers:{Origin:base},data});
try{
  await start();browser=await chromium.launch({channel:'chrome',headless:true});
  const clients=[];let room;
  for(const name of ['Restart owner','Restart partner']){
    const context=await browser.newContext({viewport:{width:640,height:900}});contexts.push(context);
    expect((await post(context,'/session',{name})).status()).toBe(201);
    if(!room)room=await post(context,'/rooms',{missionId:'6'}).then(r=>r.json());
    const page=await context.newPage();await page.goto(`${base}/nest/${room.roomId}#${room.invite}`);
    await expect(page.locator('.save-status')).toContainText('Connected');
    clients.push({page,context,editor:page.getByRole('textbox',{name:'Shared Python code',exact:true})});
  }
  const [owner,partner]=clients;
  await owner.editor.fill((await owner.editor.inputValue())+'\n# persisted-before-restart');
  await expect(owner.page.locator('.save-status')).toContainText('Saved');
  await expect(partner.editor).toHaveValue(/persisted-before-restart/);
  stop();await expect(partner.page.locator('.save-status')).toContainText(/Offline|Connecting|interrupted/);
  await partner.editor.fill((await partner.editor.inputValue())+'\n# during-restart');
  await start();
  for(const client of clients){await expect(client.page.locator('.save-status')).toContainText('Connected',{timeout:30000});await expect(client.editor).toHaveValue(/persisted-before-restart/);await expect(client.editor).toHaveValue(/during-restart/);}
  report.checks.push({name:'Durable snapshot and pending edit survive server replacement',passed:true});
  await owner.context.close();await partner.editor.fill((await partner.editor.inputValue())+'\n# host-left');
  await expect(partner.page.locator('.save-status')).toContainText('Saved');await partner.page.reload();
  await expect(partner.page.locator('.save-status')).toContainText('Connected');await expect(partner.editor).toHaveValue(/host-left/);
  report.checks.push({name:'Remaining member edits, saves and reloads after host exits',passed:true});
}catch(e){report.error=e.message;process.exitCode=1;}finally{
  await Promise.all(contexts.map(c=>c.close().catch(()=>{})));await browser?.close();stop();closeSync(log);
  await writeFile('test-results/restart.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
}
