import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const pkg=JSON.parse(fs.readFileSync('package.json','utf8'));
const checks=[['typecheck',['node_modules/typescript/bin/tsc','-p','tsconfig.json']],['build',['scripts/build.mjs']]];
for(const s of pkg.scripts.test.split(' && '))checks.push([path.basename(s.split(' ')[1],'.mjs'),[s.split(' ')[1]]]);
checks.push(['browser-ui',['scripts/test-ui.mjs']],['browser-queue-ui',['scripts/test-queue-ui.mjs']]);
if(process.argv[2])checks.push(['real-artboards',['scripts/test-real-artboards.mjs',process.argv[2]]],['real-text',['scripts/test-real-text.mjs',process.argv[2]]],['real-files',['scripts/test-real-files.mjs',process.argv[2]]]);
const result={version:pkg.version,checkedAt:new Date().toISOString(),checks:[],sourceHashes:{},realFigmaVerified:false};
fs.mkdirSync('test-output',{recursive:true});
for(const [name,args] of checks){
  const r=spawnSync(process.execPath,args,{encoding:'utf8',env:process.env});
  fs.writeFileSync(`test-output/final-${name}-019.log`,(r.stdout||'')+(r.stderr||'')+(r.error?.stack||''));
  result.checks.push({name,passed:r.status===0});console.log(name,r.status===0?'PASS':'FAIL');
  if(r.status!==0){console.error((r.stdout||'')+(r.stderr||'')+(r.error?.stack||''));break;}
}
for(const file of fs.readdirSync('src')){const p='src/'+file;result.sourceHashes[p]=createHash('sha256').update(fs.readFileSync(p)).digest('hex');}
result.passed=result.checks.length===checks.length&&result.checks.every(c=>c.passed);
fs.writeFileSync('test-output/final-validation-019.json',JSON.stringify(result,null,2));
if(!result.passed)process.exitCode=1;
