const $=(s,r=document)=>r.querySelector(s);
const h=(t,p={},...k)=>{const e=document.createElement(t);for(const[a,v]of Object.entries(p)){if(a==='class')e.className=v;else if(a==='html')e.innerHTML=v;else if(a.startsWith('on'))e[a]=v;else if(v!==false&&v!=null)e.setAttribute(a,v===true?'':v)}k.flat(9).forEach(c=>{if(c!=null&&c!==false)e.append(c.nodeType?c:document.createTextNode(c))});return e};
const api=async(p,o={})=>{const r=await fetch('/api/'+p,{...o,headers:{'Content-Type':'application/json'},body:o.body?JSON.stringify(o.body):undefined});if(!r.ok)throw new Error((await r.text()).slice(0,300));return r.json()};
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const esc=s=>s.replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
let S,chat,streaming=false,lastAct=Date.now(),ctxDirty=false,iceCol='#7fe0ee',showFilters=false,openProj=new Set();

function md(s){return s.split('```').map((p,i)=>{
  if(i%2){const n=p.indexOf('\n'),lang=n>-1?p.slice(0,n).trim():'',code=n>-1?p.slice(n+1):p;
    return `<div class="code"><div class="codehead"><span>${esc(lang||'code')}</span><button data-copy>Copy</button></div><pre>${esc(code)}</pre></div>`}
  return esc(p).replace(/`([^`\n]+)`/g,'<code>$1</code>').replace(/\*\*([^*\n]+)\*\*/g,'<b>$1</b>').replace(/\n/g,'<br>')}).join('')}
function copyText(t){if(navigator.clipboard&&isSecureContext)return navigator.clipboard.writeText(t);const a=h('textarea');a.value=t;document.body.append(a);a.select();document.execCommand('copy');a.remove()}

/* ---------- popups & toasts ---------- */
function popup(title,...content){
  const scrim=h('div',{class:'scrim'});const close=()=>{close.hook?.();close.hook=null;scrim.classList.add('out');setTimeout(()=>scrim.remove(),250)};
  scrim.onclick=e=>{if(e.target===scrim)close()};
  scrim.append(h('div',{class:'pop'},h('h3',{},title),content));$('#layer').append(scrim);return close}
function toast(m){const t=h('div',{class:'toast'},m);$('#toasts').append(t);setTimeout(()=>t.remove(),3300)}

/* ---------- living background ---------- */
function bubbles(){const c=$('#bubbles'),x=c.getContext('2d');let w,H;const rs=()=>{w=c.width=innerWidth;H=c.height=innerHeight};rs();addEventListener('resize',rs);
  const mk=i=>({x:Math.random()*w,y:i?Math.random()*H:H+30,r:3+Math.random()*15,s:.15+Math.random()*.45,p:Math.random()*6.28,a:.15+Math.random()*.3});
  const B=Array.from({length:30},()=>mk(1));
  (function f(t){x.clearRect(0,0,w,H);
    if(S&&S.settings.bg==='living'&&S.settings.anim){x.strokeStyle=iceCol;x.fillStyle=iceCol;
      for(const b of B){b.y-=b.s;b.x+=Math.sin(t/1600+b.p)*.45;if(b.y<-30)Object.assign(b,mk(0));
        x.globalAlpha=b.a*S.settings.bg_opacity;x.lineWidth=1.5;x.beginPath();x.arc(b.x,b.y,b.r,0,6.28);x.stroke();
        x.globalAlpha=b.a*S.settings.bg_opacity*.6;x.beginPath();x.arc(b.x-b.r*.35,b.y-b.r*.35,b.r*.2,0,6.28);x.fill()}}
    requestAnimationFrame(f)})(0)}

function bgcss(t){return t.grad?`linear-gradient(${t.angle||160}deg,${t.bg},${t.bg2})`:t.bg}
function lum(x){const n=parseInt(x.slice(1),16),f=v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4};return .2126*f(n>>16)+.7152*f(n>>8&255)+.0722*f(n&255)}
const onCol=c=>lum(c)>.4?'#0b1220':'#fff8ec';
function applyTheme(t){const d=document.documentElement.style;
  Object.entries({'--bg':t.bg,'--bgfill':bgcss(t),'--panel':t.panel,'--ink':t.ink,'--ice':t.ice,'--amber':t.amber,'--onice':onCol(t.ice),'--onamber':onCol(t.amber)}).forEach(([k,v])=>d.setProperty(k,v));iceCol=t.ice}
function applySettings(){const s=S.settings,d=document.documentElement;
  const th=(S.themes||[]).find(x=>x.id===s.theme)||(S.themes||[])[0];if(th)applyTheme(th);
  d.style.setProperty('--glass',(s.glass??80)+'%');d.dataset.bg=s.bg;d.dataset.anim=s.anim?'on':'off';d.style.setProperty('--bgop',s.bg_opacity);
  d.style.setProperty('--bgimg',`url(/api/background?v=${S.bg_v||0})`);
  iceCol=getComputedStyle(d).getPropertyValue('--ice').trim()||iceCol}
async function setSetting(k,v){S.settings[k]=v;applySettings();try{await api('settings',{method:'POST',body:{[k]:v}})}catch(e){toast(e.message)}}

/* ---------- data ---------- */
async function refresh(){S.chats=await api('chats');S.projects=(await api('state')).projects;renderSide()}
const prov=id=>S.providers.find(p=>p.id===id)||S.providers[0];
async function saveChat(){if(!chat.messages.length)return;await api('chats/'+chat.id,{method:'PUT',body:chat})}

function newChat(project=''){
  const p=S.providers.find(p=>p.has_key)||S.providers[0];
  chat={id:uid(),title:'New chat',project,mode:chat?.mode||'writing',messages:[],provider:p.id,model:p.models[0],filters:[],context:null};
  ctxDirty=false;showFilters=false;renderSide();renderMain()}
async function openChat(id){chat=await api('chats/'+id);ctxDirty=false;renderSide();renderMain()}
async function delChat(id){if(!confirm('Delete this chat? Its context file stays on disk.'))return;await api('chats/'+id,{method:'DELETE'});if(chat?.id===id)newChat();refresh()}
function newProject(){const i=h('input',{class:'inp',placeholder:'Project name'});
  const close=popup('New project',h('p',{class:'empty'},'A project gets its own context folder. Every chat inside it saves context there.'),i,
    h('div',{class:'row',style:'margin-top:14px'},h('button',{class:'btn amber',onclick:async()=>{if(!i.value.trim())return;await api('projects',{method:'POST',body:{name:i.value}});openProj.add(i.value.trim());close();refresh()}},'Create')));
  setTimeout(()=>i.focus(),300)}

/* ---------- sidebar ---------- */
function chatRow(c){return h('div',{class:'item'+(chat&&chat.id===c.id?' on':''),onclick:()=>openChat(c.id)},
  c.ctx==='missing'&&h('i',{class:'dot',title:'Context file missing or nearly empty. Save context.'}),
  h('span',{},c.title),h('button',{class:'x',title:'Delete chat',onclick:e=>{e.stopPropagation();delChat(c.id)}},'×'))}
function renderSide(){const side=$('#side');side.innerHTML='';
  const loose=S.chats.filter(c=>!c.project);
  side.append(h('div',{class:'brand'},h('i',{class:'logo'}),h('div',{},h('b',{},'G.U.L.P'),h('small',{},'Project Hail Coding'))),
    h('button',{class:'btn amber',onclick:()=>newChat()},'+ New chat'),
    h('div',{class:'sec'},'Chats'),
    h('div',{class:'list'},loose.length?loose.map(chatRow):h('p',{class:'empty'},'No chats yet. Start one above.')),
    h('div',{class:'sec'},'Projects',h('button',{class:'mini',title:'New project',onclick:newProject},'+')),
    h('div',{class:'list'},S.projects.length?S.projects.map(n=>{const open=openProj.has(n);
      return h('div',{},h('div',{class:'item',onclick:()=>{open?openProj.delete(n):openProj.add(n);renderSide()}},h('span',{},(open?'▾ ':'▸ ')+n)),
        open&&h('div',{class:'sub'},S.chats.filter(c=>c.project===n).map(chatRow),h('div',{class:'item',onclick:()=>newChat(n)},h('span',{},'+ Chat in '+n))))}):h('p',{class:'empty'},'No projects yet.')),
    h('button',{class:'btn ghost foot',onclick:openSettings},'Settings'))}

/* ---------- main view ---------- */
function renderMain(){const m=$('#main');m.innerHTML='';
  const body=h('section',{id:'body'});body.onscroll=()=>document.documentElement.style.setProperty('--sy',body.scrollTop);
  body.onclick=e=>{if(e.target.dataset.copy!==undefined){copyText(e.target.closest('.code').querySelector('pre').textContent);e.target.textContent='Copied'}};
  m.append(h('header',{id:'top'}),body,h('footer',{id:'composer'}));
  renderTop();renderBody();renderComposer();renderFilters()}

function renderTop(){const t=$('#top');t.innerHTML='';const p=prov(chat.provider),dl=h('datalist',{id:'models'},p.models.map(x=>h('option',{value:x})));
  const mode=(k,l)=>h('button',{class:chat.mode===k?'on':'',onclick:()=>{chat.mode=k;showFilters=false;saveChat();renderTop();renderBody();renderComposer();renderFilters()}},l);
  const sel=h('select',{class:'sel',onchange:e=>{chat.provider=e.target.value;chat.model=prov(chat.provider).models[0];saveChat();renderTop()}},
    S.providers.map(x=>h('option',{value:x.id,selected:x.id===chat.provider},x.name+(x.has_key?'':' (no key)'))));
  const mod=h('input',{class:'inp',list:'models',value:chat.model,style:'width:190px',onchange:e=>{chat.model=e.target.value;saveChat()}});
  [h('div',{class:'seg'},mode('writing','Writing'),mode('code','Code')),sel,mod,dl,h('span',{class:'grow'}),
    chat.mode==='writing'&&h('button',{class:'btn',onclick:()=>{showFilters=!showFilters;renderFilters()}},'Filters'+(chat.filters.length?` (${chat.filters.length})`:'')),
    h('button',{class:'btn',onclick:openImport},'Import context'),
    h('button',{class:'btn',id:'savebtn',onclick:()=>saveContext(false)},'Save context')].filter(Boolean).forEach(k=>t.append(k))}

function msgEl(m,i){const live=streaming&&i===chat.messages.length-1&&m.role==='assistant';
  const d=h('div',{class:'msg '+m.role+(live?' live':''),'data-i':i});fillMsg(d,m);return d}
function fillMsg(d,m){d.innerHTML='';
  d.append(h('div',{class:'who'},m.role==='user'?'You':(m.model||'AI')),h('div',{html:m.role==='user'?esc(m.content).replace(/\n/g,'<br>'):md(m.content||'…')}));
  if(m.error)d.append(h('div',{class:'err'},m.error));
  if(m.handoff)d.append(handoffCard(m))}
function renderBody(){const b=$('#body');b.innerHTML='';
  if(!chat.messages.length){b.append(h('div',{class:'hero'},
    h('h2',{},chat.mode==='code'?'What are we building?':'What are we writing?'),
    h('p',{},chat.mode==='code'?'Code mode writes the code first and explains after. If a model runs out of tokens, it leaves a handoff file for the next one.':'Pick filters for tone and voice, or import context from an earlier chat.'),
    h('button',{class:'btn amber',onclick:openImport},'Import context')));return}
  chat.messages.forEach((m,i)=>b.append(msgEl(m,i)));b.scrollTop=b.scrollHeight}
function renderComposer(){const f=$('#composer');f.innerHTML='';
  const ta=h('textarea',{rows:1,placeholder:chat.mode==='code'?'Describe the code you need…':'Write a message…'});
  ta.oninput=()=>{lastAct=Date.now();ta.style.height='auto';ta.style.height=Math.min(ta.scrollHeight,200)+'px'};
  ta.onkeydown=e=>{lastAct=Date.now();if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();const v=ta.value;ta.value='';ta.style.height='auto';send(v)}};
  f.append(h('div',{class:'chips'},chat.context&&h('span',{class:'chip'},'Context: '+chat.context.name,h('button',{onclick:()=>{chat.context=null;saveChat();renderComposer()}},'×'))),
    h('div',{class:'compose'},ta,h('button',{class:'btn amber',onclick:()=>{const v=ta.value;ta.value='';send(v)}},'Send')));
  setTimeout(()=>ta.focus(),50)}

/* ---------- filters ---------- */
function renderFilters(){let el=$('#filters');el?.remove();if(!showFilters||chat.mode!=='writing')return;
  el=h('div',{id:'filters'},h('h3',{style:'margin:0 0 8px'},'Writing filters'),
    S.filters.map(f=>h('div',{class:'frow'},
      h('input',{type:'checkbox',checked:chat.filters.includes(f.id),onchange:e=>{chat.filters=e.target.checked?[...chat.filters,f.id]:chat.filters.filter(x=>x!==f.id);saveChat();renderTop()}}),
      h('span',{},f.name,h('small',{},f.text.slice(0,70))),
      h('button',{class:'x',style:'opacity:1',title:'Edit',onclick:()=>editFilter(f)},'✎'))),
    h('button',{class:'btn',style:'margin-top:10px',onclick:()=>editFilter()},'+ New filter'));
  $('#main').append(el)}
function editFilter(f={}){const n=h('input',{class:'inp',value:f.name||'',placeholder:'e.g. Noir narrator'}),t=h('textarea',{rows:5,class:'inp',style:'width:100%',placeholder:'The rule or context the AI should follow'});t.value=f.text||'';
  const close=popup(f.id?'Edit filter':'New filter',h('label',{},'Name'),n,h('label',{},'Instruction and context'),t,
    h('div',{class:'row',style:'margin-top:14px'},h('button',{class:'btn amber',onclick:async()=>{if(!n.value.trim()||!t.value.trim())return toast('Add a name and an instruction');
      S.filters=await api('filters',{method:'POST',body:{id:f.id,name:n.value.trim(),text:t.value.trim()}});close();renderFilters()}},'Save filter'),
      f.id&&h('button',{class:'btn',onclick:async()=>{S.filters=await api('filters/'+f.id,{method:'DELETE'});chat.filters=chat.filters.filter(x=>x!==f.id);close();renderFilters();renderTop()}},'Delete')))}

/* ---------- context ---------- */
async function saveContext(auto){const b=$('#savebtn');
  if(streaming||!chat||chat.messages.filter(m=>m.content).length<2)return auto?0:toast('Chat a little first, then save context');
  b?.classList.add('saving');
  try{await saveChat();const r=await api('context/save',{method:'POST',body:{chat_id:chat.id}});ctxDirty=false;
    toast(r.skipped?'Context is already up to date':(auto?'Context auto-saved':'Context saved'));refresh()}
  catch(e){toast('Context failed: '+e.message.slice(0,120))}finally{b?.classList.remove('saving')}}
async function openImport(){let list=[];try{list=await api('contexts')}catch(e){}
  const pick=(name,text)=>{chat.context={name,text};saveChat();renderComposer();toast('Context imported')};
  const file=h('input',{type:'file',accept:'.txt',style:'display:none',onchange:async e=>{const f=e.target.files[0];if(f){pick(f.name,await f.text());close()}}});
  const groups={};list.forEach(c=>(groups[c.folder]??=[]).push(c));
  const close=popup('Import context',
    Object.keys(groups).length?Object.entries(groups).map(([g,rows])=>h('div',{},h('div',{class:'sec'},g),rows.map(c=>h('div',{class:'ctxrow',onclick:async()=>{pick(c.name,(await api('context/read?path='+encodeURIComponent(c.path))).text);close()}},
      h('span',{class:'grow'},c.name),h('small',{},Math.round(c.size/100)/10+' KB'),
      h('button',{class:'x',style:'opacity:1',title:'Delete context file',onclick:async e=>{e.stopPropagation();if(confirm('Delete this context file?')){await api('context?path='+encodeURIComponent(c.path),{method:'DELETE'});close();refresh()}}},'×'))))):h('p',{class:'empty'},'No saved contexts yet. Press Save context in a chat to make one.'),
    h('div',{class:'row',style:'margin-top:16px'},h('button',{class:'btn',onclick:()=>file.click()},'Open from files…'),file))}

/* ---------- sending ---------- */
function handoffCard(m){const sel=h('select',{class:'sel'},S.providers.map(p=>h('option',{value:p.id},p.name)));
  return h('div',{class:'handoff'},h('b',{},'Out of tokens before the code was finished.'),h('p',{},'Handoff file saved to '+m.handoff.path),
    h('details',{},h('summary',{},'Read handoff'),h('pre',{},m.handoff.text.slice(0,6000))),
    !m.handoff.used&&h('div',{class:'row'},'Continue with',sel,h('button',{class:'btn amber',onclick:()=>{m.handoff.used=true;chat.provider=sel.value;chat.model=prov(sel.value).models[0];renderTop();send('Continue the unfinished work using the handoff file.',{handoff:m.handoff.text})}},'Continue')))}

async function send(text,extra={}){
  if(streaming||!text.trim())return;
  const p=prov(chat.provider);if(!p.has_key){toast(`Add a ${p.name} key in Settings first`);return openSettings()}
  chat.messages.push({role:'user',content:text});
  const a={role:'assistant',content:'',model:p.name+' · '+chat.model};chat.messages.push(a);
  if(chat.title==='New chat')chat.title=text.slice(0,40);
  streaming=true;lastAct=Date.now();renderBody();
  const el=$('#body').lastChild;let raf=0;
  const paint=()=>{raf=0;const b=$('#body'),near=b.scrollHeight-b.scrollTop-b.clientHeight<140;fillMsg(el,a);if(near)b.scrollTop=b.scrollHeight};
  try{
    const res=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
      provider:chat.provider,model:chat.model,mode:chat.mode,title:chat.title,filters:chat.filters,context:chat.context?.text||'',handoff:extra.handoff||'',
      max_tokens:S.settings.max_tokens,messages:chat.messages.slice(0,-1).filter(m=>m.content).map(({role,content})=>({role,content}))})});
    if(!res.ok)throw new Error((await res.json().catch(()=>({}))).detail||'Request failed');
    const rd=res.body.getReader(),dec=new TextDecoder();let buf='';
    for(;;){const{done,value}=await rd.read();if(done)break;buf+=dec.decode(value,{stream:true});
      let i;while((i=buf.indexOf('\n\n'))>-1){const line=buf.slice(0,i);buf=buf.slice(i+2);if(!line.startsWith('data:'))continue;
        const ev=JSON.parse(line.slice(5));
        if(ev.t==='text')a.content+=ev.v;else if(ev.t==='error')a.error=ev.v;else if(ev.t==='handoff')a.handoff={path:ev.path,text:ev.text};
        if(!raf)raf=requestAnimationFrame(paint)}}
  }catch(e){a.error=e.message}
  streaming=false;el.classList.remove('live');fillMsg(el,a);
  if(a.content||a.handoff){ctxDirty=true}else if(!a.error)chat.messages.pop();
  lastAct=Date.now();await saveChat();refresh()}

/* ---------- settings ---------- */
async function openSettings(){
  try{const st=await api('state');S.providers=st.providers;S.bg_v=st.bg_v;S.themes=st.themes}catch(e){}
  const s=S.settings;let close=()=>{};const again=()=>{close();setTimeout(openSettings,300)};
  const file=h('input',{type:'file',accept:'image/*',style:'display:none',onchange:async e=>{const f=e.target.files[0];if(!f)return;
    const r=await fetch('/api/background?ext='+((f.name.split('.').pop()||'png').toLowerCase()),{method:'POST',body:f});
    if(!r.ok)return toast('Could not use that image: '+(await r.text()).slice(0,100));
    S.bg_v=(await r.json()).v;if(s.bg!=='image'){await setSetting('bg_opacity',.9);await setSetting('glass',40)}await setSetting('bg','image');toast('Background set');again()}});
  const seg=(k,opts)=>h('div',{class:'seg'},opts.map(([v,l])=>h('button',{class:s[k]===v?'on':'',onclick:e=>{
    if(k==='bg'&&v==='image'&&!S.bg_v){file.click();return}
    setSetting(k,v);[...e.target.parentNode.children].forEach(c=>c.classList.remove('on'));e.target.classList.add('on')}},l)));
  const key=(id,label)=>{const i=h('input',{class:'inp',type:'password',style:'flex:1',placeholder:prov(id).has_key?'Saved. Paste a new key to replace it':'Paste your key'});
    const save=async()=>{if(!i.value.trim())return toast('Paste a key first');await api('keys',{method:'POST',body:{[id]:i.value}});i.value='';
      S.providers=(await api('state')).providers;i.placeholder='Saved. Paste a new key to replace it';toast(label+' key saved');if(chat)renderTop()};
    i.onkeydown=e=>{if(e.key==='Enter')save()};
    return h('div',{},h('label',{},label+' API key'),h('div',{class:'row'},i,h('button',{class:'btn',onclick:save},'Save')))};
  const bgp=h('select',{class:'sel',onchange:e=>setSetting('bg_provider',e.target.value)},h('option',{value:''},'Automatic (first AI with a key)'),S.providers.map(p=>h('option',{value:p.id,selected:s.bg_provider===p.id},p.name+(p.has_key?'':' (no key)'))));
  const bgm=h('input',{class:'inp',value:s.bg_model,placeholder:'Empty = cheapest model of that AI',onchange:e=>setSetting('bg_model',e.target.value.trim())});
  const num=(k,min,max)=>h('input',{class:'inp',type:'number',min,max,value:s[k],onchange:e=>setSetting(k,Math.max(min,Math.min(max,+e.target.value||min)))});
  const chk=(k,l)=>h('label',{style:'display:flex;gap:8px;align-items:center;color:var(--ink)'},h('input',{type:'checkbox',checked:!!s[k],onchange:e=>setSetting(k,e.target.checked)}),l);
  const cn=h('input',{class:'inp',placeholder:'Name, e.g. Carlsen AI'}),ck=h('input',{class:'inp',type:'password',placeholder:'API key'}),cu=h('input',{class:'inp',placeholder:'URL (optional, OpenAI-style, e.g. https://api.x.com/v1)'}),cm=h('input',{class:'inp',placeholder:'Model name (optional)'});
  const addCustom=async()=>{try{await api('custom',{method:'POST',body:{name:cn.value,key:ck.value,url:cu.value,model:cm.value}});toast('AI added');again()}catch(e){toast('Add the name and key first')}};
  close=popup('Settings',
    h('label',{},'Theme'),h('div',{class:'themes'},S.themes.map(t=>h('button',{class:'tsw'+(t.id===(S.themes.find(x=>x.id===s.theme)||S.themes[0]).id?' on':''),title:t.name,onclick:e=>{setSetting('theme',t.id);document.querySelectorAll('.tsw').forEach(b=>b.classList.remove('on'));e.currentTarget.classList.add('on')}},
      h('i',{style:'background:'+bgcss(t)},h('u',{style:'background:'+t.ice}),h('u',{style:'background:'+t.amber})),t.name))),
    h('div',{class:'row',style:'margin-top:8px'},h('button',{class:'btn',onclick:()=>{close();editTheme(false)}},'Edit this theme'),h('button',{class:'btn',onclick:()=>{close();editTheme(true)}},'New theme'),
      S.themes.length>1&&h('button',{class:'btn',onclick:async()=>{const cur=S.themes.find(x=>x.id===s.theme)||S.themes[0];if(!confirm('Delete theme "'+cur.name+'"?'))return;S.themes=await api('themes/'+cur.id,{method:'DELETE'});await setSetting('theme',S.themes[0].id);again()}},'Delete this theme')),
    h('label',{},'Background'),seg('bg',[['living','Living'],['still','Still'],['image','My image'],['off','Off']]),
    h('div',{class:'row',style:'margin-top:8px'},h('button',{class:'btn',onclick:()=>file.click()},S.bg_v?'Change image…':'Choose image…'),
      !!S.bg_v&&h('button',{class:'btn',onclick:async()=>{await api('background',{method:'DELETE'});S.bg_v=0;if(s.bg==='image')await setSetting('bg','living');again()}},'Remove image'),file),
    h('label',{},'Background opacity'),h('input',{type:'range',min:0,max:1,step:.05,value:s.bg_opacity,oninput:e=>{S.settings.bg_opacity=+e.target.value;applySettings()},onchange:e=>setSetting('bg_opacity',+e.target.value)}),
    h('label',{},'Panel opacity (lower shows more of your image)'),h('input',{type:'range',min:10,max:100,step:5,value:s.glass??80,oninput:e=>{S.settings.glass=+e.target.value;applySettings()},onchange:e=>setSetting('glass',+e.target.value)}),
    h('label',{},''),chk('anim','Animations'),
    key('anthropic','Claude'),key('openai','ChatGPT'),
    h('label',{},'Add another AI'),cn,h('div',{style:'height:6px'}),ck,h('div',{style:'height:6px'}),cu,h('div',{style:'height:6px'}),cm,
    h('div',{class:'row',style:'margin-top:8px'},h('button',{class:'btn',onclick:addCustom},'Add AI')),
    h('p',{class:'empty'},'This writes to "Custom API keys.txt" in the app folder. You can also edit that file by hand.'),
    h('label',{},'Background AI (writes context files)'),bgp,h('div',{style:'height:6px'}),bgm,
    h('label',{},'Auto-save context'),chk('idle_save','Save context when the chat has been idle'),
    h('label',{},'Idle seconds'),num('idle_seconds',5,600),
    h('label',{},'Code mode: max tokens per reply (lower = hand off sooner)'),num('max_tokens',256,64000),
    h('label',{},'Wi-Fi'),chk('lan','Allow other devices on my Wi-Fi (restart G.U.L.P to apply)'))}

function themeFromImage(){return new Promise((ok,no)=>{const im=new Image();im.onerror=no;im.onload=()=>{
  const c=document.createElement('canvas');c.width=c.height=48;const x=c.getContext('2d');x.drawImage(im,0,0,48,48);const px=x.getImageData(0,0,48,48).data,bins={};let r=0,g=0,b=0,n=0;
  for(let i=0;i<px.length;i+=4){const R=px[i],G=px[i+1],B=px[i+2];r+=R;g+=G;b+=B;n++;const mx=Math.max(R,G,B),mn=Math.min(R,G,B),sat=mx?(mx-mn)/mx:0,k=(R>>5)+','+(G>>5)+','+(B>>5),o=bins[k]||(bins[k]={w:0,R:0,G:0,B:0,n:0});o.w+=sat*(mx>70?1:.2);o.R+=R;o.G+=G;o.B+=B;o.n++}
  const list=Object.values(bins).map(o=>({w:o.w,c:[o.R/o.n,o.G/o.n,o.B/o.n]})).sort((p,q)=>q.w-p.w);
  const hue=c=>{const[R,G,B]=c.map(v=>v/255),mx=Math.max(R,G,B),d=mx-Math.min(R,G,B);if(!d)return 0;const q=mx===R?((G-B)/d)%6:mx===G?(B-R)/d+2:(R-G)/d+4;return(q*60+360)%360};
  const A=list[0].c,hA=hue(A),B2=(list.find(o=>{const d=Math.abs(hue(o.c)-hA);return Math.min(d,360-d)>50})||list[1]||list[0]).c;
  const hex=c=>'#'+c.map(v=>Math.round(Math.max(0,Math.min(255,v))).toString(16).padStart(2,'0')).join('');
  const mix=(c,t)=>c.map(v=>v*(1-t)),bright=c=>{const m=Math.max(...c,1);return m<170?c.map(v=>v*170/m):c},avg=[r/n,g/n,b/n];
  ok({bg:hex(mix(avg,.82)),bg2:hex(mix(A,.86)),grad:true,angle:160,panel:hex(mix(avg,.68)),ink:'#f1f5fa',amber:hex(bright(A)),ice:hex(bright(B2))})};
  im.src='/api/background?v='+(S.bg_v||0)})}
function editTheme(isNew){
  const cur=S.themes.find(x=>x.id===S.settings.theme)||S.themes[0],t={...cur},inputs={};
  if(isNew){t.id='t'+Date.now().toString(36);t.name=cur.name+' copy'}
  const live=()=>applyTheme(t);
  const col=(k,label)=>{const i=h('input',{type:'color',value:t[k],oninput:e=>{t[k]=e.target.value;live()}});inputs[k]=i;return h('div',{class:'colr'},i,h('span',{},label))};
  const g2=h('div',{class:'row',style:'margin-top:8px;display:'+(t.grad?'flex':'none')},col('bg2','Gradient end'),h('span',{style:'color:var(--mute)'},'Angle'),h('input',{type:'range',min:0,max:360,value:t.angle||160,style:'flex:1',oninput:e=>{t.angle=+e.target.value;live()}}));
  const gc=h('input',{type:'checkbox',checked:!!t.grad,onchange:e=>{t.grad=e.target.checked;g2.style.display=t.grad?'flex':'none';live()}});
  const name=h('input',{class:'inp',value:t.name,oninput:e=>t.name=e.target.value});
  const close=popup(isNew?'New theme':'Edit theme',h('label',{},'Name'),name,
    h('div',{class:'colgrid'},col('bg','Background'),col('panel','Panels'),col('ink','Text'),col('ice','Cool accent'),col('amber','Warm accent')),
    h('label',{style:'display:flex;gap:8px;align-items:center;color:var(--ink);margin-top:12px'},gc,'Background is a gradient'),g2,
    h('div',{class:'row',style:'margin-top:16px'},
      !!S.bg_v&&h('button',{class:'btn',onclick:async()=>{try{Object.assign(t,await themeFromImage());for(const k in inputs)inputs[k].value=t[k];gc.checked=true;g2.style.display='flex';live();toast('Colors taken from your image')}catch(e){toast('Could not read the image')}}},'Match my background image'),
      h('button',{class:'btn amber',onclick:async()=>{if(!t.name.trim())return toast('Give the theme a name');S.themes=await api('themes',{method:'POST',body:t});close.hook=()=>setTimeout(openSettings,300);await setSetting('theme',t.id);close()}},'Save theme')));
  close.hook=()=>{applySettings();setTimeout(openSettings,300)}}

/* ---------- boot ---------- */
setInterval(()=>{if(S?.settings.idle_save&&chat&&ctxDirty&&!streaming&&Date.now()-lastAct>S.settings.idle_seconds*1000){ctxDirty=false;saveContext(true)}},1000);
addEventListener('keydown',()=>lastAct=Date.now());addEventListener('pointerdown',()=>lastAct=Date.now());
(async()=>{S=await api('state');S.bg_v=S.bg_v||0;applySettings();bubbles();newChat()
  if(!S.providers.some(p=>p.has_key))setTimeout(openSettings,500)})();
