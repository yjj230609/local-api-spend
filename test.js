const fs=require('fs'),p=require('path'),assert=require('assert/strict'),{collector,price,deepseekKey}=require('./ledger')
new Function(fs.readFileSync('panel.html','utf8').split('<script nonce="localSpend">')[1].split('</script>')[0])
const home=fs.mkdtempSync(p.join(require('os').tmpdir(),'spend-'))
try{
const dir=p.join(home,'.qwen','usage'),c=p.join(home,'.claude','projects')
for(const f of [dir,c])fs.mkdirSync(f,{recursive:true})
const stamp={timestamp:'2026-12-14T01:00:00Z',sessionId:'s'}
const a=JSON.stringify({...stamp,type:'assistant',requestId:'r',message:{model:'deepseek-flash',usage:{input_tokens:100,cache_read_input_tokens:100,output_tokens:10}}})
fs.writeFileSync(p.join(c,'1.jsonl'),a+'\n'+a+'\n')
const q=JSON.stringify({...stamp,executionId:'e',model:'qwen4-max',inputTokens:150,cachedTokens:100,outputTokens:10})
const f=p.join(dir,'a.jsonl')
fs.writeFileSync(f,q.slice(0,20))
fs.writeFileSync(p.join(dir,'../usage_record.jsonl'),JSON.stringify({...stamp,project:'a&b'}))
const scan=collector(home),first=scan()
assert.equal(first.rows.length,1)
assert.equal(first.rows[0].cost,.000284)
assert.equal(scan(),undefined)
fs.appendFileSync(f,q.slice(20)+'\n')
const rows=scan({holidays:['2026-12-14']}).rows
assert.equal(rows.length,2)
assert.equal(rows.find(x=>x.kind==='Claude').cost,.000142)
const x=rows.find(x=>x.kind==='Qwen')
assert.equal(x.cost,.00085);assert.equal(x.project,'a&b')
fs.writeFileSync('sample.xlsx',require('./archive').excel(rows))
price(x,{prices:[['2026-12-14',x.model,1,1,1]]});assert.equal(x.cost,.00016)
x.model='unknown';price(x);assert.equal(x.cost,null)
const base={kind:'Claude',time:'2026-12-14 09:00:00',input:100,hit:100,output:10,model:'deepseek/deepseek-flash'}
price(base,{holidays:['2026-12-14']});assert.equal(base.cost,.000142)
base.model='deepseek/deepseek-flash[1m]';price(base,{holidays:['2026-12-14']});assert.equal(base.cost,.000142)
base.model='deepseek/deepseek-v4-pro';price(base,{holidays:['2026-12-14']});assert.equal(base.cost,(100*4.5+100*.15+10*13.5)/1e6)
const hk=fs.mkdtempSync(p.join(require('os').tmpdir(),'spend-key-'))
try{
 const k='sk-'+'a'.repeat(24)
 fs.mkdirSync(p.join(hk,'.claude'),{recursive:true});fs.mkdirSync(p.join(hk,'.config','magpie'),{recursive:true})
 fs.writeFileSync(p.join(hk,'.claude','settings.json'),JSON.stringify({env:{ANTHROPIC_BASE_URL:'https://api.deepseek.com/anthropic',ANTHROPIC_AUTH_TOKEN:k}}))
 assert.equal(deepseekKey(hk),k)
 fs.writeFileSync(p.join(hk,'.claude','settings.json'),JSON.stringify({env:{ANTHROPIC_BASE_URL:'http://127.0.0.1:3425',ANTHROPIC_AUTH_TOKEN:'magpie'}}))
 fs.writeFileSync(p.join(hk,'.config','magpie','gateway.json'),JSON.stringify({addr:'127.0.0.1:3425'}))
 fs.writeFileSync(p.join(hk,'.config','magpie','providers.json'),JSON.stringify({providers:[{id:'deepseek',anthropic:'https://api.deepseek.com/anthropic/',key:k}]}))
 assert.equal(deepseekKey(hk),k)
}finally{fs.rmSync(hk,{recursive:true})}
const hm=fs.mkdtempSync(p.join(require('os').tmpdir(),'spend-magpie-'))
try{
 const c=p.join(hm,'.claude','projects'),g=p.join(hm,'.config','magpie');fs.mkdirSync(c,{recursive:true});fs.mkdirSync(g,{recursive:true})
 const tr=(stamp,id,model)=>JSON.stringify({...stamp,sessionId:'s1',cwd:'D:\\work',type:'assistant',requestId:id,message:{model,usage:{input_tokens:100,cache_read_input_tokens:100,output_tokens:10}}})
 fs.writeFileSync(p.join(c,'a.jsonl'),tr({timestamp:'2026-12-14T10:00:00Z'},'r0','deepseek-flash')+'\n'+tr({timestamp:'2026-12-14T12:01:00Z'},'r1','deepseek/deepseek-flash')+'\n')
 const entry=(t,o)=>JSON.stringify({t,agent:'claude',provider:'deepseek',model:'deepseek-flash',req:'deepseek/deepseek-flash',in:100,out:10,cache_read:100,cache_write:0,status:200,session:'s1',...o})
 fs.writeFileSync(p.join(g,'usage.jsonl'),[
  entry('2026-12-14T20:00:00+08:00',{}),
  entry('2026-12-14T20:05:00+08:00',{in:0,out:0,cache_read:0,kind:'auto_mode_check_inferred'}),
  entry('2026-12-14T20:06:00+08:00',{in:0,out:0,cache_read:0,kind:'compact'}),
  JSON.stringify({t:'2026-12-14T20:07:00+08:00',agent:'magpie',provider:'codex',model:'gpt-6.3-astra',req:'codex/gpt-6.3-astra',in:999,out:999,cache_read:0,cache_write:0,status:200})
 ].join('\n')+'\n')
 const scanM=collector(hm),res=scanM({holidays:['2026-12-14']},true),opts={holidays:['2026-12-14']}
 assert.equal(res.errors,0)
 assert.equal(res.rows.length,4)
 assert.equal(res.rows.filter(x=>x.key.startsWith('Claude:magpie:')).length,3)
 assert.ok(res.rows.every(x=>!x.key.startsWith('Claude:s1:r1')))
 assert.ok(res.rows.every(x=>x.project==='D:\\work'))
 assert.equal(res.rows.find(x=>x.key.startsWith('Claude:magpie:')&&x.input===100).cost,.000142)
 assert.equal(res.rows.filter(x=>x.cost===null).length,0)
 fs.appendFileSync(p.join(g,'usage.jsonl'),entry('2026-12-14T20:08:00+08:00',{in:10,out:20,cache_read:30,kind:'compact'})+'\n')
 const res2=scanM(opts)
 assert.equal(res2.rows.length,5)
 assert.ok(Math.abs(res2.rows.find(x=>x.input===10&&x.output===20&&x.hit===30).cost-(10+30*.02+20*4)/1e6)<1e-12)
}finally{fs.rmSync(hm,{recursive:true})}
console.log('PASS')
}finally{fs.rmSync(home,{recursive:true})}
