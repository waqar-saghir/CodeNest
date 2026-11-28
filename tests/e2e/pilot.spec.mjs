import {test,expect} from '@playwright/test';
import {missions} from '../../shared/missions.mjs';
import {networkFault} from '../network-fault.mjs';

async function post(context,base,path,data){return context.request.post(base+'/api'+path,{data,headers:{Origin:new URL(base).origin}});}
async function learner(browser,base,name){
  const context=await browser.newContext();const page=await context.newPage();
  const network=await networkFault(page);
  const created=await post(context,base,'/session',{name});expect(created.status()).toBe(201);
  return {context,page,network,user:(await created.json()).user};
}
async function plain(page){
  await expect(page.locator('.save-status')).toContainText('Connected');
  const toggle=page.getByRole('button',{name:'Use plain editor'});if(await toggle.isVisible())await toggle.click();
  return page.getByRole('textbox',{name:'Shared Python code',exact:true});
}
async function room(context,base,missionId='1'){
  const response=await post(context,base,'/rooms',{missionId});expect(response.status()).toBe(201);
  const data=await response.json();return {...data,url:`${base}/nest/${data.roomId}#${data.invite}`};
}

test('three independent learners merge edits, reconnect, retain private drafts and enforce owner permissions',async({browser,baseURL})=>{
  const clients=[];
  try{
    for(const name of ['Owner','Partner','Reviewer','Outside'])clients.push(await learner(browser,baseURL,name));
    const [owner,partner,reviewer,outside]=clients,nest=await room(owner.context,baseURL);
    await Promise.all(clients.slice(0,3).map(c=>c.page.goto(nest.url)));
    const editors=await Promise.all(clients.slice(0,3).map(c=>plain(c.page)));
    const baseline=await editors[0].inputValue(),insertions=editors.map((_,i)=>`\n# peer-${i}`);
    await Promise.all(editors.map(e=>e.press('ControlOrMeta+End')));
    // Three real browser sessions type at the same position concurrently.
    // Individual keystrokes can interleave at that exact insertion point.
    // Verify identical documents and every inserted character, without assuming
    // that a sequence of separate keystrokes is one atomic paste operation.
    await Promise.all(editors.map((e,i)=>e.pressSequentially(insertions[i],{delay:25})));
    await expect.poll(async()=>{const values=await Promise.all(editors.map(e=>e.inputValue()));return new Set(values).size===1&&values[0].length===baseline.length+insertions.join('').length;}).toBe(true);
    const merged=await editors[0].inputValue();for(const editor of editors)await expect(editor).toHaveValue(merged);
    expect(merged.startsWith(baseline)).toBe(true);
    expect([...merged.slice(baseline.length)].sort()).toEqual([...insertions.join('')].sort());

    await partner.context.setOffline(true);
    await partner.network.disconnect();
    await expect(partner.page.locator('.save-status')).toContainText('Offline');
    await editors[1].press('ControlOrMeta+End');await editors[1].pressSequentially('\n# offline-preserved');
    await editors[0].press('ControlOrMeta+End');await editors[0].pressSequentially('\n# online-preserved');
    await partner.context.setOffline(false);
    partner.network.reconnect();
    for(const editor of editors){await expect(editor).toHaveValue(/offline-preserved/);await expect(editor).toHaveValue(/online-preserved/);}
    await expect(partner.page.locator('.save-status')).toContainText('Saved');
    const saved=await editors[1].inputValue();await partner.page.reload();await expect(await plain(partner.page)).toHaveValue(saved);

    const fourth=await post(outside.context,baseURL,`/rooms/${nest.roomId}/join`,{invite:nest.invite});expect(fourth.status()).toBe(409);
    expect((await outside.context.request.get(`${baseURL}/api/rooms/${nest.roomId}/state`)).status()).toBe(403);
    expect((await post(partner.context,baseURL,`/rooms/${nest.roomId}/invite`,{role:'owner'})).status()).toBe(403);
    expect((await post(partner.context,baseURL,`/rooms/${nest.roomId}/kick`,{id:owner.user.id,role:'owner'})).status()).toBe(403);
    expect((await owner.context.request.post(`${baseURL}/api/rooms`,{data:{missionId:'2'},headers:{Origin:'https://unrelated.invalid'}})).status()).toBe(403);

    await partner.page.getByRole('button',{name:/Individual check/}).click();
    const privateDraft=partner.page.getByRole('textbox',{name:'Individual Python code'});
    await privateDraft.fill('def solve(name):\n    return "private-test-draft"');
    await expect(partner.page.getByText('Private draft saved',{exact:false})).toBeVisible();
    const ownerData=await owner.context.request.get(baseURL+'/api/me').then(r=>r.json());
    expect(JSON.stringify(ownerData)).not.toContain('private-test-draft');
    await expect(editors[0]).not.toHaveValue(/private-test-draft/);
    await partner.page.reload();await plain(partner.page);await partner.page.getByRole('button',{name:/Individual check/}).click();await expect(privateDraft).toHaveValue(/private-test-draft/);

    await owner.page.getByRole('textbox',{name:'Message your team'}).fill('<img src=x onerror=alert(1)>');await owner.page.getByRole('button',{name:'Send',exact:true}).click();
    await expect(reviewer.page.getByRole('log',{name:'Team chat'})).toContainText('<img src=x onerror=alert(1)>');
    expect(await reviewer.page.getByRole('log',{name:'Team chat'}).locator('img').count()).toBe(0);
    expect((await post(owner.context,baseURL,`/rooms/${nest.roomId}/kick`,{id:reviewer.user.id})).status()).toBe(200);
    await expect(reviewer.page.locator('.save-status')).toContainText('Access ended');
    expect((await post(reviewer.context,baseURL,`/rooms/${nest.roomId}/join`,{invite:nest.invite})).status()).toBe(403);
    await expect(reviewer.page.getByRole('button',{name:'Export code'})).toBeEnabled();
  }finally{await Promise.all(clients.map(c=>c.context.close()));}
});

test('solo onboarding, real Python checks, saved progress and unsupported AI on a narrow screen',async({browser,baseURL})=>{
  const context=await browser.newContext({viewport:{width:390,height:844}});
  await context.addInitScript(()=>Object.defineProperty(navigator,'gpu',{value:undefined,configurable:true}));
  const page=await context.newPage();
  try{
    await page.goto(baseURL);await page.getByRole('textbox',{name:'What should your nest call you?'}).fill('Solo learner');await page.getByRole('button',{name:'Start learning'}).click();
    await expect(page.locator('.mission-card')).toHaveCount(10);await page.locator('.mission-card').first().getByRole('button',{name:'Start solo'}).click();
    const editor=await plain(page);
    await expect(page.getByRole('button',{name:/Enable local AI/})).toBeDisabled();
    await expect(page.getByText('WebGPU is unavailable in this browser.',{exact:false})).toBeVisible();
    await page.getByRole('button',{name:'Give me a small hint'}).click();await expect(page.locator('.hint')).toHaveCount(1);
    await editor.fill(missions[0].solution);await page.getByRole('button',{name:'Test the fix'}).click();await expect(page.getByText('Your shared fix passes.',{exact:false})).toBeVisible({timeout:130000});
    await page.getByRole('button',{name:/Individual check/}).click();await page.getByRole('textbox',{name:'Individual Python code'}).fill(missions[0].check.solution);await page.getByRole('button',{name:'Check my understanding'}).click();
    await expect(page.getByText('You solved the individual variation.',{exact:false})).toBeVisible({timeout:130000});
    await page.reload();await plain(page);await page.getByRole('link',{name:'Missions & progress'}).click();await expect(page.locator('.mission-card').first()).toContainText('Individual check passed');
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  }finally{await context.close();}
});

test('desktop code editor and plain editor exchange real edits without losing text on switching',async({browser,baseURL})=>{
  const clients=[],errors=[];
  try{
    for(const name of ['Code editor learner','Plain editor learner'])clients.push(await learner(browser,baseURL,name));
    const [rich,plainClient]=clients,nest=await room(rich.context,baseURL,'5');
    for(const client of clients)client.page.on('pageerror',e=>errors.push(e.message));
    await Promise.all(clients.map(c=>c.page.goto(nest.url)));
    const plainEditor=await plain(plainClient.page);
    const richInput=rich.page.getByRole('textbox',{name:'Shared Python code',exact:true});
    await expect(rich.page.locator('.monaco-editor').first()).toBeVisible({timeout:15000});
    await richInput.press('ControlOrMeta+End');await richInput.pressSequentially('\n# from-code-editor',{delay:20});
    await expect(plainEditor).toHaveValue(/from-code-editor/);
    await plainEditor.press('ControlOrMeta+End');await plainEditor.pressSequentially('\n# from-plain-editor',{delay:20});
    await rich.page.getByRole('button',{name:'Use plain editor'}).click();
    const switched=rich.page.getByRole('textbox',{name:'Shared Python code',exact:true});
    await expect(switched).toHaveValue(await plainEditor.inputValue());
    await rich.page.getByRole('button',{name:'Use code editor'}).click();
    await expect(rich.page.locator('.monaco-editor').first()).toBeVisible();
    await rich.page.getByRole('button',{name:'Use plain editor'}).click();
    await expect(switched).toHaveValue(/from-code-editor/);await expect(switched).toHaveValue(/from-plain-editor/);
    expect(errors).toEqual([]);
  }finally{await Promise.all(clients.map(c=>c.context.close()));}
});
