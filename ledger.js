'use strict'
const fs=require('fs'),p=require('path'),os=require('os')
const {parentPort}=require('worker_threads')
function clock(ms){return new Date(ms+28800000).toISOString().slice(0,19).replace('T',' ')}
// CNY per million tokens: uncached input, read, output. Append new schedules, never rewrite old ones.
const rates=[
 ['2026-10-01','deepseek-flash',1,.02,4,true],
 ['2026-10-01','deepseek-v4-flash',1,.02,4,true],
 ['2026-10-01','deepseek-v4-pro',4.5,.15,13.5,true],
 ['2026-11-01','qwen3.8-flash',.8,.1,2.7],
 ['2026-11-01','qwen3.8-max',12,1.5,36],
 ['2026-11-01','qwen4-max',10,.5,30]
]
function price(o,options={}){
 const d=o.time.slice(0,10),h=Number(o.time.slice(11,13)),weekday=new Date(d).getUTCDay()
 const name=String(o.model||'').split('/').pop().replace(/\[[^\]]*\]$/,'')
 let rule
 for(const r of [...rates,...(options.prices||[])])if(Array.isArray(r)&&r.length>=5&&(r[1]===o.model||r[1]===name)&&r[0]<=d&&(!rule||r[0]>=rule[0])&&r.slice(2,5).every(v=>Number.isFinite(v)&&v>=0))rule=r
 const peak=rule?.[5]&&weekday>=1&&weekday<=5&&!options.holidays?.includes(d)&&((h>=9&&h<12)||(h>=14&&h<18))
 const k=peak?2:1
 o.rate=rule?rule.slice(2,5).map(v=>k*v).join(' / '):'unpriced'
 o.cost=rule?(o.input*rule[2]+o.hit*rule[3]+o.output*rule[4])*k/1e6:null
}
function parse(x,kind){
 const q=kind==='Qwen',m=x.message,u=q?x:m?.usage
 if(!q&&(x.type!=='assistant'||!u||m.model==='<synthetic>'))return
 const id=q?(x.executionId||x.id):(x.requestId||m.id||x.uuid)
 const model=q?x.model:m.model,ms=Date.parse(x.timestamp)
 const hit=(q?u.cachedTokens:u.cache_read_input_tokens)??0,output=q?u.outputTokens:u.output_tokens
 const input=q?u.inputTokens-hit:u.input_tokens+(u.cache_creation_input_tokens??0)
 if(!id||typeof model!=='string'||!Number.isFinite(ms)||![hit,input,output].every(v=>Number.isSafeInteger(v)&&v>=0))throw Error('invalid')
 return {key:kind+':'+(x.sessionId||'')+':'+id,kind,model,time:clock(ms),ms,input,hit,output,session:String(x.sessionId||'Unknown'),project:q?'':x.cwd||''}
}
function parseMagpie(x,seq){
 if(!x||x.provider!=='deepseek')return
 const ms=Date.parse(x.t),model=x.req||x.model
 const hit=x.cache_read??0,output=x.out??0,input=(x.in??0)+(x.cache_write??0)
 if(typeof model!=='string'||!model||!Number.isFinite(ms)||![hit,input,output].every(v=>Number.isSafeInteger(v)&&v>=0))throw Error('invalid')
 const session=String(x.session||x.native_session||'')
 return {key:'Claude:magpie:'+seq,kind:'Claude',model,time:clock(ms),ms,input,hit,output,session:session||'Unknown',project:''}
}
function deepseekKey(home=os.homedir()){
 const official='https://api.deepseek.com/anthropic',sk=/^sk-[A-Za-z0-9_-]{20,}$/,norm=u=>String(u||'').replace(/\/+$/,'')
 try{
  const prefs=JSON.parse(fs.readFileSync(p.join(home,'.claude','settings.json'),'utf8')).env||{}
  const base=norm(prefs.ANTHROPIC_BASE_URL),tok=String(prefs.ANTHROPIC_AUTH_TOKEN||'')
  if(base===official&&sk.test(tok))return tok
  const cfg=p.join(home,'.config','magpie')
  let gw=''
  try{const g=JSON.parse(fs.readFileSync(p.join(cfg,'gateway.json'),'utf8'));if(g?.addr)gw=/^https?:\/\//.test(g.addr)?g.addr:'http://'+g.addr}catch{}
  if(!gw||base===norm(gw)){
   const ps=JSON.parse(fs.readFileSync(p.join(cfg,'providers.json'),'utf8')).providers||[]
   const pr=ps.find(x=>x&&(x.id==='deepseek'||norm(x.anthropic)===official))
   if(pr&&sk.test(pr.key||''))return pr.key
  }
 }catch{}
 return ''
}
function collector(home=os.homedir()){
 const files=new Map(),base=p.join(home,'.qwen'),root=p.join(home,'.claude','projects'),magpieFile=p.join(home,'.config','magpie','usage.jsonl'),cwds=new Map()
 function walk(path,type,set){
  if(!fs.existsSync(path))return
  for(const e of fs.readdirSync(path,{withFileTypes:true})){
   const f=p.join(path,e.name)
   if(e.isDirectory())walk(f,type,set)
   else if(e.isFile()&&e.name.endsWith('.jsonl'))set.set(f,type)
  }
 }
 function read(f,type){
  const st=fs.statSync(f)
  let a=files.get(f)
  if(a&&a.size===st.size&&a.mtime===st.mtimeMs)return false
  if(!a||a.size>=st.size||a.ino!==st.ino)a={rows:new Map(),offset:0,ino:st.ino,errors:0,seq:0}
  const fd=fs.openSync(f,'r'),buf=Buffer.alloc(512*1024)
  let pos=a.offset,pending=Buffer.alloc(0)
  function line(b,tail){
   try{
    if(!b.length)return
    if(type==='Claude'&&!b.includes('"usage"'))return
    const x=JSON.parse(b.toString('utf8'))
    if(type==='project'){if(x.sessionId&&typeof x.cwd==='string')a.rows.set(x.sessionId,x.cwd);return}if(type==='map'){if(x.sessionId&&typeof x.project==='string')a.rows.set(x.sessionId,x.project);return}
    if(type==='magpie'){const row=parseMagpie(x,++a.seq);if(row)a.rows.set(row.key,row);return}
    if(type==='Claude'&&x.sessionId&&typeof x.cwd==='string')cwds.set(x.sessionId,x.cwd)
    const row=parse(x,type)
    if(row)a.rows.set(row.key,row)
   }catch{if(!tail)a.errors++}
  }
  try{
   while(pos<st.size){
    const n=fs.readSync(fd,buf,0,Math.min(buf.length,st.size-pos),pos)
    if(!n)throw Error('short read')
    pos+=n
    const b=Buffer.concat([pending,buf.subarray(0,n)])
    let at=0,j
    while((j=b.indexOf(10,at))>=0){line(b.subarray(at,j),false);at=j+1}
    pending=b.subarray(at)
   }
   if(pending.length)line(pending,true)
  }finally{fs.closeSync(fd)}
  Object.assign(a,{offset:pos-pending.length,mtime:st.mtimeMs,size:st.size,type})
  files.set(f,a);return true
 }
 return function scan(options={},force=false){
  const wanted=new Map(),mapFile=p.join(base,'usage_record.jsonl')
  if(fs.existsSync(mapFile))wanted.set(mapFile,'map')
  if(fs.existsSync(magpieFile))wanted.set(magpieFile,'magpie')
  walk(p.join(base,'projects'),'project',wanted);walk(p.join(base,'usage'),'Qwen',wanted);walk(root,'Claude',wanted)
  let changed=force,errors=0
  for(const f of files.keys())if(!wanted.has(f)){files.delete(f);changed=true}
  for(const [f,t] of wanted)try{if(read(f,t))changed=true}catch{errors++;changed=true}
  if(!changed)return
  const projects=new Map(files.get(mapFile)?.rows),all=new Map();for(const a of files.values())if(a.type==='project')for(const [k,v] of a.rows)projects.set(k,v)
  let magpieStart=Infinity;for(const a of files.values())if(a.type==='magpie')for(const x of a.rows.values())magpieStart=Math.min(magpieStart,x.ms)
  for(const a of files.values()){
   errors+=a.errors
   if(a.type==='map'||a.type==='project')continue
   for(const x of a.rows.values()){
    if(a.type==='Claude'&&x.ms>=magpieStart&&/^deepseek\//.test(x.model))continue
    const o={...x}
    if(o.kind==='Qwen')o.project=projects?.get(o.session)||''
    if(a.type==='magpie')o.project=cwds.get(o.session)||''
    o.project=o.project||'Unattributed'
    price(o,options)
    if(!all.has(o.key)||all.get(o.key).ms<=o.ms)all.set(o.key,o)
   }
  }
  return {rows:[...all.values()].sort((a,b)=>b.ms-a.ms),errors}
 }
}
module.exports={collector,clock,price,parse,parseMagpie,deepseekKey}
if(parentPort){
 const scan=collector()
 let options={},lastDay=''
 function tick(force){
  try{
   const day=clock(Date.now()).slice(0,10),res=scan(options,force||day!==lastDay)
   if(res)parentPort.postMessage({...res,day})
   lastDay=day
  }catch{parentPort.postMessage({failed:true})}
 }
 parentPort.on('message',v=>{options=v;tick(true)})
 setInterval(()=>tick(false),4000)
}
