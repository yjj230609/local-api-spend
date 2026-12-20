const v=require('vscode'),fs=require('fs'),p=require('path'),https=require('https'),{Worker}=require('worker_threads'),{excel}=require('./archive'),{deepseekKey}=require('./ledger')
function activate(ctx){
 const bar=v.window.createStatusBarItem('localApiSpend',v.StatusBarAlignment.Left,9998)
 let panel,last,filter=[],busy=false
 const worker=new Worker(p.join(__dirname,'ledger.js'))
 const config=()=>v.workspace.getConfiguration('localSpend')
 let key='',bs=ctx.globalState.get('dsBalance')||null,actual=null,timer=null,polling=false
 const dayOf=ms=>new Date(ms+28800000).toISOString().slice(0,10)
 const localToday=k=>!last?0:last.rows.filter(x=>x.time.startsWith(last.day)&&x.kind===k).reduce((n,x)=>n+(x.cost??0),0)
 function getKey(){return deepseekKey()}
 function balance(k){return new Promise((res,rej)=>{
  const req=https.request('https://api.deepseek.com/user/balance',{headers:{Authorization:'Bearer '+k,Accept:'application/json'}},r=>{
   let b='';r.on('data',c=>b+=c);r.on('end',()=>{try{const j=JSON.parse(b),c=(j.balance_infos||[]).find(x=>x.currency==='CNY')||(j.balance_infos||[])[0];res(Number(c?.total_balance))}catch(e){rej(e)}})
  })
  req.on('error',rej);req.setTimeout(15000,()=>req.destroy(Error('timeout')));req.end()
 })}
 async function poll(){
  if(polling)return
  key=getKey();if(!key)return
  polling=true
  try{
   const b=await balance(key);if(!Number.isFinite(b))return
   const now=Date.now(),day=dayOf(now)
   if(!bs||bs.day!==day){
    const local=localToday('Claude')
    let start=b,topup=0,exact=false
    if(bs&&bs.lastMs&&(now-bs.lastMs)<6*3600*1000&&dayOf(bs.lastMs)!==day){start=bs.last;exact=true;if(b>start)topup=b-start}
    if(!exact)start=b+local
    bs={day,start,topup,last:b,lastMs:now,exact,today:Math.max(0,start+topup-b)}
    await ctx.globalState.update('dsBalance',bs)
   }else{
    if(b>bs.last+0.005)bs.topup+=b-bs.last
    bs.last=b;bs.lastMs=now;bs.today=Math.max(0,bs.start+bs.topup-b)
    await ctx.globalState.update('dsBalance',bs)
   }
   actual={day:bs.day,ds:bs.today,qw:localToday('Qwen'),source:bs.exact?'balance':'local+balance'}
   render();send()
  }catch{}finally{polling=false}
 }
 function startBalance(){if(timer||!getKey())return;poll();timer=setInterval(poll,60000)}
 function effective(){
  if(!actual||!last||actual.day!==last.day)return null
  const local=localToday('Claude'),bal=actual.ds
  return local>bal+1e-9?{...actual,ds:local,qw:localToday('Qwen'),source:'local'}:{...actual,qw:localToday('Qwen')}
 }
 function render(){
  if(!last)return
  const {rows,day,errors}=last,total=a=>a.reduce((n,x)=>n+(x.cost??0),0)
  const today=rows.filter(x=>x.time.startsWith(day)),month=rows.filter(x=>x.time.startsWith(day.slice(0,7)))
  const missing=today.filter(x=>x.cost===null).length
  const localDS=total(today.filter(x=>x.kind==='Claude')),qw=total(today.filter(x=>x.kind==='Qwen'))
  const eff=effective(),useActual=eff&&Number.isFinite(eff.ds)
  const ds=useActual?eff.ds:localDS,note=useActual?(eff.source==='local'?'local ledger':eff.source==='balance'?'balance':'local + balance'):'local'
  bar.text='$(graph) Claude ¥'+ds.toFixed(3)+'  Qwen ¥'+qw.toFixed(3)+(missing||errors?' ⚠':'')
  bar.tooltip='Today (DeepSeek '+note+') ¥'+(ds+qw).toFixed(5)+' · This month ¥'+total(month).toFixed(4)+'\nUnpriced today '+missing+' · read errors '+errors+'\nClick for CNY details'
  for(const [name,date,amount] of [['dailyBudget',day,ds+qw],['monthlyBudget',day.slice(0,7),total(month)]]){
   const cap=config().get(name)
   if(cap>0&&amount>=cap&&ctx.globalState.get(name)!==date){ctx.globalState.update(name,date);v.window.showWarningMessage('API '+(name==='dailyBudget'?'daily':'monthly')+' spend estimate reached ¥'+amount.toFixed(3)+' (budget ¥'+cap+')')}
  }
 }
 function send(){if(panel&&last)panel.webview.postMessage({...last,daily:config().get('dailyBudget'),monthly:config().get('monthlyBudget'),actual:effective()})}
 function refresh(){worker.postMessage({prices:config().get('prices'),holidays:config().get('holidays')})}
 function fail(){bar.text='$(warning) API stats error';bar.tooltip='Click to check or refresh local logs';if(panel)panel.webview.postMessage({failed:true})}
 worker.on('error',fail)
 worker.on('message',msg=>{if(msg.failed)return fail();last=msg;startBalance();render();send()})
 function open(){
  if(panel)return panel.reveal()
  panel=v.window.createWebviewPanel('localApiSpend','API Spend · Local Estimate',v.ViewColumn.Active,{enableScripts:true,localResourceRoots:[],retainContextWhenHidden:true})
  panel.onDidDispose(()=>{panel=null})
  panel.webview.onDidReceiveMessage(async m=>{
   if(m==='ready')send()
   if(m==='refresh')refresh()
   if(m==='settings')v.commands.executeCommand('workbench.action.openSettings','@ext:local.local-api-spend')
   if(m?.export&&last&&!busy){
    busy=true
    try{
     const keys=new Set(m.export),data=last.rows.filter(x=>keys.has(x.key))
     if(!data.length)return
     const dest=await v.window.showSaveDialog({filters:{Excel:['xlsx']},saveLabel:'Export filtered rows'})
     if(dest&&dest.fsPath.toLowerCase().endsWith('.xlsx')){await v.workspace.fs.writeFile(dest,excel(data));v.window.showInformationMessage('Exported '+data.length+' spend rows')}
    }catch(e){v.window.showErrorMessage('Export failed: '+e.message)}finally{busy=false}
   }
  })
  panel.webview.html=fs.readFileSync(p.join(__dirname,'panel.html'),'utf8')
 }
 bar.name='API Spend Estimate';bar.command='localSpend.open';bar.text='$(sync~spin) Loading API usage';bar.show()
 ctx.subscriptions.push(bar,{dispose(){worker.terminate();panel?.dispose();if(timer)clearInterval(timer)}},v.commands.registerCommand('localSpend.open',open),v.commands.registerCommand('localSpend.refresh',refresh),v.workspace.onDidChangeConfiguration(e=>{if(e.affectsConfiguration('localSpend'))refresh()}))
 refresh()
}
module.exports={activate}
