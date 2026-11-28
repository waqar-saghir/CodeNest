import {chromium} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
const base=process.env.CODENEST_TEST_URL||'http://127.0.0.1:8787';
const browser=await chromium.launch({channel:'chrome',headless:true});const context=await browser.newContext(),page=await context.newPage();
const requests=[],errors=[],report={at:new Date().toISOString(),base};
page.on('request',r=>{if(/huggingface|hf\.co|raw\.githubusercontent/.test(r.url()))requests.push(r.url());});
page.on('pageerror',e=>errors.push(e.message));
try{
  await context.request.post(base+'/api/session',{headers:{Origin:base},data:{name:'Tutor validation'}});
  const room=await context.request.post(base+'/api/rooms',{headers:{Origin:base},data:{missionId:'1'}}).then(r=>r.json());if(!room.roomId)throw Error(JSON.stringify(room));
  await page.goto(`${base}/nest/${room.roomId}#${room.invite}`);await page.getByRole('button',{name:/Enable local AI/}).waitFor();
  report.disclosure=await page.locator('.local-tutor').innerText();report.noModelRequestBeforeConsent=requests.length===0;
  await mkdir('test-results',{recursive:true});await page.locator('.local-tutor').screenshot({path:'test-results/tutor-disclosure.png'});
  await page.getByRole('button',{name:/Enable local AI/}).click();let last='';
  for(let i=0;i<110;i++){
    await page.waitForTimeout(2000);const status=await page.locator('.local-tutor').innerText();if(status!==last){console.log(status.slice(-450));last=status;}
    if(await page.getByRole('textbox',{name:'Ask about this mission'}).isVisible()){report.loaded=true;break;}
    if(/Local AI is unavailable|Download timed out/.test(status)){report.loaded=false;report.fallback=status;break;}
  }
  if(report.loaded){await page.getByRole('textbox',{name:'Ask about this mission'}).fill('Why are the words joined together?');await page.getByRole('button',{name:'Ask for a hint',exact:true}).click();await page.locator('.tutor-reply').waitFor({timeout:50000});report.reply=await page.locator('.tutor-reply').innerText();}
  report.modelRequestCount=requests.length;report.errors=errors;
  await writeFile('test-results/tutor.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
  if(!report.loaded||!report.reply||!report.noModelRequestBeforeConsent)process.exitCode=1;
}catch(e){report.error=e.message;report.errors=errors;await writeFile('test-results/tutor.json',JSON.stringify(report,null,2));console.error(report);process.exitCode=1;}finally{await browser.close();}
