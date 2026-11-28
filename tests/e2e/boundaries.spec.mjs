import {test,expect} from '@playwright/test';
import {execFileSync} from 'node:child_process';

const post=(context,base,path,data)=>context.request.post(base+'/api'+path,{data,headers:{Origin:new URL(base).origin}});
async function identity(browser,base,name){
  const context=await browser.newContext({viewport:{width:640,height:900}});
  const response=await post(context,base,'/session',{name});expect(response.status()).toBe(201);
  return {context,user:(await response.json()).user};
}

test('room boundaries, rotated invitations and expired sessions reject access',async({browser,baseURL})=>{
  const clients=[];
  try{
    for(const name of ['Boundary host','Other-room host','Expired guest'])clients.push(await identity(browser,baseURL,name));
    const [a,b,expired]=clients;
    const room=await post(a.context,baseURL,'/rooms',{missionId:'3'}).then(r=>r.json());expect(room.roomId).toBeTruthy();
    expect((await post(b.context,baseURL,'/rooms',{missionId:'4'})).status()).toBe(201);
    for(const path of ['state','socket'])expect((await b.context.request.get(`${baseURL}/api/rooms/${room.roomId}/${path}`)).status()).toBe(403);
    expect((await post(b.context,baseURL,`/rooms/${room.roomId}/join`,{role:'owner',userId:a.user.id})).status()).toBe(403);
    const rotation=await post(a.context,baseURL,`/rooms/${room.roomId}/invite`,{}).then(r=>r.json());expect(rotation.invite).toBeTruthy();
    expect((await post(b.context,baseURL,`/rooms/${room.roomId}/join`,{invite:room.invite})).status()).toBe(403);
    expect((await post(b.context,baseURL,`/rooms/${room.roomId}/join`,{invite:rotation.invite,role:'owner'})).status()).toBe(200);
    expect((await post(b.context,baseURL,`/rooms/${room.roomId}/invite`,{})).status()).toBe(403);
    const fresh=await browser.newContext();try{expect((await fresh.request.get(baseURL+'/api/me')).status()).toBe(401);}finally{await fresh.close();}
    const cookie=(await a.context.cookies()).find(c=>c.name==='cn_session');expect(cookie.httpOnly).toBe(true);expect(cookie.sameSite).toBe('Strict');if(baseURL.startsWith('https:'))expect(cookie.secure).toBe(true);
    expect((await a.context.request.post(baseURL+'/api/rooms',{headers:{Origin:'https://other.invalid'},data:{missionId:'1'}})).status()).toBe(403);
    if(['localhost','127.0.0.1'].includes(new URL(baseURL).hostname)){
      expect(expired.user.id).toMatch(/^[a-f0-9-]{36}$/);
      // Expire only this synthetic local test identity, never a remote learner.
      execFileSync(process.execPath,['node_modules/wrangler/bin/wrangler.js','d1','execute','DB','--local',...(process.env.CODENEST_TEST_PERSIST?['--persist-to',process.env.CODENEST_TEST_PERSIST]:[]),'--command',`UPDATE sessions SET expires_at=1 WHERE learner_id='${expired.user.id}';`],{stdio:'pipe'});
      expect((await expired.context.request.get(baseURL+'/api/me')).status()).toBe(401);
      expect((await post(expired.context,baseURL,'/rooms',{missionId:'1'})).status()).toBe(401);

      // A real, already-open socket must also close at its original expiry.
      const expiry=Date.now()+10000;
      execFileSync(process.execPath,['node_modules/wrangler/bin/wrangler.js','d1','execute','DB','--local',...(process.env.CODENEST_TEST_PERSIST?['--persist-to',process.env.CODENEST_TEST_PERSIST]:[]),'--command',`UPDATE sessions SET expires_at=${expiry} WHERE learner_id='${expired.user.id}';`],{stdio:'pipe'});
      expect((await post(expired.context,baseURL,`/rooms/${room.roomId}/join`,{invite:rotation.invite})).status()).toBe(200);
      const page=await expired.context.newPage();await page.goto(baseURL);
      await page.evaluate(url=>{
        window.__expiryProbe={opened:false,closed:null};const socket=new WebSocket(url);
        socket.onmessage=()=>{window.__expiryProbe.opened=true;};
        socket.onclose=e=>{window.__expiryProbe.closed=e.code;};
      },`${baseURL.replace(/^http/,'ws')}/api/rooms/${room.roomId}/socket`);
      await expect.poll(()=>page.evaluate(()=>window.__expiryProbe.opened)).toBe(true);
      await expect.poll(()=>page.evaluate(()=>window.__expiryProbe.closed),{timeout:15000}).toBe(4001);
    }
  }finally{await Promise.all(clients.map(c=>c.context.close()));}
});

test('keyboard onboarding and a newer offline private draft survive returning',async({browser,baseURL})=>{
  const context=await browser.newContext({viewport:{width:390,height:844}}),page=await context.newPage();
  try{
    await page.goto(baseURL);
    await page.keyboard.press('Tab');await expect(page.getByRole('link',{name:/CodeNest/})).toBeFocused();
    await page.keyboard.press('Tab');await page.keyboard.press('Tab');
    await expect(page.getByRole('textbox',{name:'What should your nest call you?'})).toBeFocused();
    await page.keyboard.type('Keyboard learner');await page.keyboard.press('Tab');await page.keyboard.press('Enter');
    await expect(page.locator('.mission-card')).toHaveCount(10);
    await page.locator('.mission-card').first().getByRole('button',{name:'Start solo'}).click();
    await expect(page.locator('.save-status')).toContainText('Connected');
    await page.getByRole('button',{name:/Individual check/}).click();
    await context.setOffline(true);
    const code='def solve(name):\n    return "offline private draft"';
    await page.getByRole('textbox',{name:'Individual Python code'}).fill(code);
    await expect(page.getByText('Draft kept on this device; server save failed',{exact:false})).toBeVisible();
    await context.setOffline(false);await page.reload();
    await expect(page.locator('.save-status')).toContainText('Connected');await page.getByRole('button',{name:/Individual check/}).click();
    await expect(page.getByRole('textbox',{name:'Individual Python code'})).toHaveValue(code);
    await expect(page.getByText('Private draft saved',{exact:false})).toBeVisible();
    const me=await context.request.get(baseURL+'/api/me').then(r=>r.json());expect(me.work.find(w=>w.mission_id==='1')?.code).toBe(code);
  }finally{await context.close();}
});

test('unsupported GPU adapters and failed model downloads leave reviewed hints usable',async({browser,baseURL})=>{
  for(const mode of ['no-adapter','no-f16','network-failure']){
    const {context}=await identity(browser,baseURL,`AI fallback ${mode}`);const page=await context.newPage();const downloads=[];
    try{
      if(mode!=='network-failure')await context.addInitScript(mode=>Object.defineProperty(navigator,'gpu',{value:{requestAdapter:async()=>mode==='no-adapter'?null:{features:new Set()}},configurable:true}),mode);
      await page.route(/https:\/\/(.*huggingface\.co|.*hf\.co|raw\.githubusercontent\.com)\//,route=>{downloads.push(route.request().url());return route.abort();});
      const room=await post(context,baseURL,'/rooms',{missionId:'2'}).then(r=>r.json());
      await page.goto(`${baseURL}/nest/${room.roomId}#${room.invite}`);await expect(page.locator('.save-status')).toContainText('Connected');
      expect(downloads).toHaveLength(0);
      const enable=page.getByRole('button',{name:/Enable local AI/});
      if(await enable.isEnabled()){
        await enable.click();await expect(page.locator('.local-tutor')).toContainText(/Local AI is unavailable|Use reviewed hints/,{timeout:30000});
      }
      await page.getByRole('button',{name:'Give me a small hint'}).click();await expect(page.locator('.hint')).toHaveCount(1);
      await expect(page.getByRole('textbox',{name:'Shared Python code',exact:true})).toBeEditable();
      if(mode!=='network-failure')expect(downloads).toHaveLength(0);
    }finally{await context.close();}
  }
});
