import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {writeFile} from 'node:fs/promises';
// Compare an exported local test database with its isolated restored copy.
// Never modifies the running database or a remote database.
const tables=['learners','sessions','memberships','progress','personal_work'];
const query=tables.map(t=>`SELECT * FROM ${t} ORDER BY 1,2;`).join(' ');
function rows(restored){
  const args=['node_modules/wrangler/bin/wrangler.js','d1','execute','DB','--local',...(restored?['--persist-to','test-results/restore-state']:[]),'--command',query,'--json'];
  return JSON.parse(execFileSync(process.execPath,args,{encoding:'utf8',maxBuffer:4*1024*1024})).map(x=>x.results);
}
const original=rows(false),restored=rows(true);
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const results=tables.map((table,i)=>({table,rows:original[i].length,sourceHash:digest(original[i]),restoredHash:digest(restored[i]),passed:digest(original[i])===digest(restored[i])}));
const report={at:new Date().toISOString(),scope:'Local D1 export restored to isolated test-results/restore-state; no production data overwritten',results};
await writeFile('test-results/restore.json',JSON.stringify(report,null,2));
console.log(JSON.stringify(report,null,2));
if(results.some(r=>!r.passed))process.exitCode=1;
