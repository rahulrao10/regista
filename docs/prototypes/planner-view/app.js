const $=id=>document.getElementById(id),root=$('root'),modal=$('modal')
const esc=s=>String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]))
const ico=(n,s=17)=>'<svg class="icon" width="'+s+'" height="'+s+'" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(icons[n]||icons.Circle)+'</svg>'
const ib=(a,i,t,c='')=>`<button class="iconbtn ${c}" data-a="${esc(a)}" aria-label="${esc(t)}" title="${esc(t)}">${ico(i)}</button>`
const btn=(a,t,i,c='')=>`<button class="btn ${c}" data-a="${esc(a)}">${i?ico(i,16):''}${esc(t)}</button>`
const guy=['Rwik Dey','Maya Patel','Dev Shah','Noor Ali','Alex Chen','Asha Rao'],skills=['Full stack','Design','Backend','QA','Frontend','Product']
const stat=['To do','In progress','In review','Done','Closed'],prior=['Highest','High','Medium','Low','Lowest'],types=['Task','Story','Bug','Epic'],pts=['—',1,2,3,5,8,13,21],tags=['Design','Frontend','Backend','Research','QA','Product','Content']
const av=(a,size=26)=>a<0?ico('CircleUser',size):`<img class="av" style="width:${size}px;height:${size}px" src="${faces[a]}" alt="${guy[a]}" title="${guy[a]}">`
const state=s=>s<3?'<i class="state s'+s+'"></i>':'<span class="s'+s+'">'+ico(s===3?'CircleCheck':'CheckCheck',17)+'</span>'
const priority=p=>'<span title="'+prior[p]+' priority" aria-label="'+prior[p]+' priority" style="color:'+['#c73e29','#dc6144','#dc9527','#4383b7','#4383b7'][p]+'">'+ico(['ChevronsUp','ArrowUp','Equal','ArrowDown','ChevronsDown'][p],17)+'</span>'
const tag=t=>'<span class="tag t'+esc(t)+'">'+esc(t)+'</span>'
const type=t=>'<span title="'+t+'" style="color:'+['#427bc8','#2f9263','#ce493f','#8455c5'][types.indexOf(t)]+'">'+ico(['SquareCheck','Bookmark','Bug','Zap'][types.indexOf(t)],15)+'</span>'
const opts=(arr,v)=>arr.map((s,i)=>`<option value="${i}" ${i===v?'selected':''}>${esc(s)}</option>`).join('')
const owners=(v,team=guy.map((_,i)=>i))=>'<option value="-1" '+(v===-1?'selected':'')+'>Unassigned</option>'+team.map(i=>'<option value="'+i+'" '+(i===v?'selected':'')+'>'+guy[i]+'</option>').join('')
const pointOpts=p=>pts.map(x=>'<option '+(x===p?'selected':'')+'>'+x+'</option>').join('')
const field=(name,input)=>'<label class="field">'+name+input+'</label>'
const projectIcon=(i,s=15)=>'<span class="project-icon p'+(i%4)+'">'+ico(['Map','Globe','Layers','Rocket'][i%4],s)+'</span>'
const datePlus=d=>{let v=new Date();v.setDate(v.getDate()+d);return v.toLocaleDateString('sv-SE')}
const when=d=>d?new Date(d+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric'}):'No date'
const make=(key,title,s,a,p,sp,tag,type='Task',desc='',due='',dep='',comments=[])=>({key,title,s,a,p,sp,tag,type,desc,due,dep,comments})
const initial=[
['Design onboarding screens',0,1,1,5,'Design','Story','Create a welcoming first-run flow that helps hikers choose their first trail.',2,'',['Can we show a trail preview before asking for location access?','Yes, the first screen can use a featured trail.']],
['Set up offline map caching',0,2,1,8,'Backend','Task','Save downloaded trail tiles for areas without coverage.',4,'ATL-35'],
['Write empty state copy',0,-1,3,2,'Content','Task','Cover saved trails and offline downloads.',6],
['Build trail detail view',1,4,1,5,'Frontend','Story','Show elevation, distance and estimated walking time.',1,'',['The elevation chart is ready.']],
['Integrate location services',1,2,2,5,'Backend','Task','Connect the location provider and handle permission changes.',3],
['Fix route preview flicker',1,0,2,3,'Frontend','Bug','Keep the map in place while the preview is loading.',2],
['Test sign-in flow',2,3,1,3,'QA','Task','Check sign-in, expired sessions and recovery.',1,'',['Recovery flow passes on Android.']],
['Refine map controls',2,1,2,3,'Design','Task','Validate contrast and reachability in one-handed mode.',3],
['Create trail icon set',3,1,2,2,'Design','Task','Supply hiking, biking and accessibility markers.',-1],
['Connect search API',3,2,2,5,'Backend','Task','Connect the search field to the trail catalog.',-2]]
const all=[0,1,2,3,4,5],newData=()=>[{name:'Atlas Mobile',key:'ATL',goal:'Help hikers discover, save and navigate trails, even while offline.',docs:[{name:'Mobile launch brief.md',text:'Build a mobile trail guide. Include onboarding, trail search, offline maps, and location permissions. Test sign-in and recovery on Android and iOS.'}],team:all,issues:initial.map(([t,s,a,p,sp,g,ty,d,day,dep,c],i)=>make('ATL-'+(31+i),t,s,a,p,sp,g,ty,d,datePlus(day),dep,c))},{name:'Web Platform',key:'WEB',goal:'Refresh the web experience for trail discovery.',team:all,docs:[],issues:[make('WEB-1','Design a new homepage',0,1,2,3,'Design'),make('WEB-2','Build search filters',1,0,1,5,'Frontend'),make('WEB-3','Review tablet layout',2,3,2,2,'QA')]},{name:'Design System',key:'DS',goal:'Standardize typography and shared interface controls.',team:[0,1,4],docs:[],issues:[make('DS-1','Audit button variants',0,1,2,2,'Design'),make('DS-2','Document color tokens',1,4,2,3,'Frontend')]}]
let db=JSON.parse(localStorage.getItem('regista-v4')||'null')||newData(),pid=0,page='Board',selected='',back='Board',filter={},chat=innerWidth>830,fold=false,msgs={},draft='',starred=[],eventLog=[],pending=0
const capacity=[16,18,18,13,16,12],P=()=>db[pid],items=()=>P().issues,find=k=>items().find(x=>x.key===k),selectedItem=()=>find(selected)
const save=()=>{try{localStorage.setItem('regista-v4',JSON.stringify(db))}catch{}}
let flow={name:'',goal:'',due:'',docs:[],team:all.slice(),plan:[],step:0},lastUndo,notifTimer
function toast(t,undo=false){$('toast').innerHTML='<div>'+esc(t)+(undo?'<button data-a="undo">Undo</button>':'')+'</div>';clearTimeout(notifTimer);notifTimer=setTimeout(()=>$('toast').innerHTML='',4500)}
function blocked(x){return !!x.dep&&find(x.dep)?.s<3}
function scope(){return page==='New project'?'New project · '+['Brief','Team','Review'][flow.step]:P().name+' · '+(selected||page)}
function visible(){return items().filter(x=>(page!=='My work'||x.a===0)&&(filter.a==null||x.a===filter.a)&&(filter.p==null||x.p===filter.p)&&(filter.s==null||x.s===filter.s)&&(!filter.done||x.s>=3)&&(!filter.block||blocked(x))&&(!filter.q||(x.key+' '+x.title).toLowerCase().includes(filter.q.toLowerCase())))}
function used(a){return db.flatMap(p=>p.issues).filter(i=>i.s<3&&i.a===a)}
function free(a){const work=used(a);return work.some(i=>i.sp==='—')?null:capacity[a]-work.reduce((n,i)=>n+i.sp,0)}
function nav(p){page=p;selected='';filter={};if(innerWidth<=1100)fold=false;if(innerWidth<=830)chat=false;render()}
function rail(){
 let nb=(a,i,t,on,extra='')=>'<button data-a="'+a+'" class="nav '+(on?'active':'')+'">'+ico(i,18)+'<span class="ellipsis">'+t+'</span>'+extra+'</button>'
 return `<div data-a="fold" class="shade"></div><aside class="rail"><div class="logo"><span class="mark"><i></i><i></i><i></i></span>Regista${ib('fold','X','Close menu','closeRail')}</div>
 ${nb('page:My work','SquareCheckBig','My work',page==='My work')}${nb('inbox','Inbox','Inbox',false,'<span class="count">'+(eventLog.length+2)+'</span>')}${nb('projects','Folder','Projects',false)}<hr><label>Projects</label>
 ${db.map((p,i)=>`<button class="nav ${pid===i&&!['New project','My work'].includes(page)?'active':''}" data-a="project:${i}">${projectIcon(i)}<span class="ellipsis">${esc(p.name)}</span></button>`).join('')}
 <button class="nav addproj ${page==='New project'?'active':''}" data-a="newproject">${ico('Plus',18)} New project</button>
 <div style="flex:1;min-height:40px"></div>${nb('help','CircleHelp','Help & shortcuts',false)}${nb('settings','Settings','Settings',false)}
 <button class="user" data-a="profile">${av(0,34)}<div class="grow"><b>Rwik Dey</b><small>Project lead</small></div>${ico('ChevronsUpDown',15)}</button></aside>`
}
function header(){return `<header>${ib('fold','PanelLeft','Toggle sidebar')}<div class="row grow"><button class="crumb hideMob" data-a="projects">Projects</button><span class="muted hideMob">${ico('ChevronRight',14)}</span><span class="ellipsis" style="font-weight:540">${esc(page==='New project'||page==='My work'?page:P().name)}</span></div><button class="btn search" data-a="search" aria-label="Search workspace">${ico('Search',16)}<span>Search</span><kbd class="key">Ctrl K</kbd></button>${page==='New project'?'':btn('create','Create','Plus','primary')}<button class="btn topask ${chat?'tint':''}" data-a="chat" title="Toggle Reggie" aria-label="Toggle assistant">${ico('Sparkles')} Ask Reggie</button></header>`}
const views={Board:'Columns3',List:'List',Overview:'ChartPie',Requirements:'FileText',People:'Users'}
function mast(){return `<div class="mast pad"><div class="between"><div class="row">${projectIcon(pid,23)}<h1>${esc(P().name)}</h1>${ib('star','Star',starred.includes(pid)?'Remove star':'Star project',starred.includes(pid)?'tint':'')}</div><button class="stack" data-a="page:People" title="Project team">${P().team.slice(0,4).map(i=>av(i,32)).join('')}${P().team.length>4?'<span>+'+(P().team.length-4)+'</span>':''}</button></div>
 <nav class="tabs">${Object.entries(views).map(([k,v])=>`<button data-a="page:${k}" class="${page===k?'selected':''}">${ico(v,16)}${k}</button>`).join('')}</nav></div>`}
function toolbar(){let active=Object.keys(filter).length;return `<div class="row tools pad">${ib('find','Search','Search this project',filter.q?'tint':'')}${btn('filter','Filter'+(active?' · '+active:''),'ListFilter',active?'tint':'')}${btn('mine','Only mine',null,filter.a===0?'tint':'')}${active?'<button class="txt" data-a="resetFilter">Clear</button>':''}<div class="grow"></div>${page==='Board'?btn('display','View','SlidersHorizontal'):''}</div>`}
function ticket(x){return `<article class="ticket" draggable="true" tabindex="0" role="button" data-a="open:${x.key}" data-id="${x.key}"><div class="row compact">${type(x.type)}<span class="mono grow">${x.key}</span>${priority(x.p)}</div>${x.key==='ATL-31'?'<img alt="Onboarding design mockup" class="cover" src="'+cover+'">':''}<h3>${esc(x.title)}</h3><div class="row compact wrap">${tag(x.tag)}${blocked(x)?'<span class="tag blocked">Blocked</span>':''}</div><div class="row metadata"><span class="pt" title="Story points">${x.sp} pts</span>${x.due?'<span class="row">'+ico('Calendar',13)+when(x.due)+'</span>':''}${x.comments.length?'<span class="row">'+ico('MessageSquare',13)+x.comments.length+'</span>':''}<span class="grow"></span>${av(x.a,24)}</div></article>`}
let showClosed=false
function board(){let list=visible();return toolbar()+'<div class="board pad">'+stat.map((s,i)=>{let cards=list.filter(x=>x.s===i);if(i===4&&!showClosed&&!cards.length)return '';return `<section class="lane" data-lane="${i}"><div class="lanehead">${state(i)}${s}<span class="num">${cards.length}</span><span class="grow"></span>${ib('lane:'+i,'Ellipsis','Options for '+s)}</div>${cards.map(ticket).join('')}${i===0?'<button class="cardadd" data-a="create">'+ico('Plus',16)+' Add issue</button>':''}</section>`}).join('')+'</div>'}
function table(list){return list.length?`<div class="tablewrap"><table><thead><tr><th>Issue</th><th>Title</th><th>Status</th><th>Owner</th><th>Priority</th><th>Points</th></tr></thead><tbody>${list.map(x=>`<tr data-a="open:${x.key}" tabindex="0"><td>${type(x.type)} <span class="mono">${x.key}</span></td><td class="title">${esc(x.title)}</td><td>${state(x.s)} ${stat[x.s]}</td><td>${av(x.a,23)} ${guy[x.a]?.split(' ')[0]||'Unassigned'}</td><td>${priority(x.p)} ${prior[x.p]}</td><td>${x.sp}</td></tr>`).join('')}</tbody></table></div>`:'<div class="empty">No matching issues.</div>'}
function overview(){let l=items();return `<div class="page"><p>${esc(P().goal)}</p><div class="grid">${['Total issues','In review','Blocked','Completed'].map((t,i)=>'<button class="section col" data-a="metric:'+i+'"><span>'+t+'</span><b class="metric">'+[l.length,l.filter(x=>x.s===2).length,l.filter(blocked).length,l.filter(x=>x.s>=3).length][i]+'</b></button>').join('')}</div><div class="section"><h3>Work by status</h3>${stat.map((s,i)=>{let n=l.filter(x=>x.s===i).length;return '<div class="between" style="margin-top:20px"><span>'+state(i)+' '+s+'</span>'+n+'</div><div class="bar"><i style="width:'+n/Math.max(l.length,1)*100+'%"></i></div>'}).join('')}</div></div>`}
function people(team,choose=false){return team.map(a=>{let n=free(a);return `<label class="listrow">${choose?`<input class="check" type="checkbox" data-team="${a}" ${flow.team.includes(a)?'checked':''}>`:''}${av(a,35)}<div class="grow">${guy[a]}<div class="small">${skills[a]}</div></div><div style="min-width:112px;text-align:right">${n===null?'Unknown capacity':n+' of '+capacity[a]+' pts free'}<div class="bar"><i style="width:${n===null?0:Math.min(100,(capacity[a]-n)*100/capacity[a])}%"></i></div></div>${!choose?ib('owner:'+a,'List','See assigned work'):''}</label>`}).join('')}
function docs(){return `<div class="page"><div class="between"><h2>Project brief</h2>${btn('editbrief','Edit','PencilLine')}</div><p class="pre">${esc(P().goal)}</p><div class="section"><div class="between"><h3>Source documents</h3>${btn('attach','Upload','Upload')}</div>${P().docs.map((f,i)=>'<button class="listrow" data-a="read:'+i+'">'+ico('FileText')+'<span class="grow">'+esc(f.name)+'</span>'+ico('ChevronRight')+'</button>').join('')||'<p class="empty">No documents yet.</p>'}</div><input hidden type="file" id="attach" multiple accept=".txt,.md,.docx,.pdf"></div>`}

const txt=(v,id,ph='')=>`<input id="${id}" value="${esc(v)}" placeholder="${esc(ph)}">`
function issueFields(x){
 return field('Title',txt(x.title,'title','What needs doing?'))+field('Description',`<textarea id="desc" rows="3" placeholder="Describe the outcome…">${esc(x.desc)}</textarea>`)+`<div class="fields">${field('Status','<select id="status">'+opts(stat,x.s)+'</select>')}${field('Assignee','<select id="owner">'+owners(x.a,P().team)+'</select>')}${field('Priority','<select id="priority">'+opts(prior,x.p)+'</select>')}${field('Story points','<select id="sp">'+pointOpts(x.sp)+'</select>')}${field('Issue type','<select id="kind">'+opts(types,types.indexOf(x.type))+'</select>')}${field('Label','<select id="label">'+opts(tags,tags.indexOf(x.tag))+'</select>')}${field('Due date','<input type="date" id="due" value="'+esc(x.due)+'">')}${field('Depends on','<select id="dep"><option value="">None</option>'+items().filter(i=>i.key!==x.key).map(i=>'<option value="'+i.key+'" '+(i.key===x.dep?'selected':'')+'>'+i.key+' · '+esc(i.title)+'</option>').join('')+'</select>')}</div>`
}
function issueVal(){
 let v=id=>$(id).value
 return make(selected,v('title').trim(),+v('status'),+v('owner'),+v('priority'),+v('sp')||'—',tags[v('label')],types[v('kind')],v('desc'),v('due'),v('dep'),selectedItem()?.comments||[])
}
let edits=null,comment=''
function detail(x){
 return `<div class="page detail"><div class="between">${btn('back',back,'ChevronLeft','txt')}<div class="row">${type(x.type)} ${x.key} ${tag(x.tag)}</div></div><h2>${esc(x.title)}</h2>${blocked(x)?'<div class="notice">Waiting on <button class="txt" data-a="open:'+x.dep+'">'+x.dep+'</button>'+esc(find(x.dep).title)+'</div>':''}<div class="section">${issueFields(edits||x)}<div class="actions"><span class="small">Changes are local to this preview.</span>${btn('saveissue','Save changes','Check','primary')}</div></div><div class="section"><h3>Comments</h3>${x.comments.map((c,i)=>'<div class="listrow">'+av(c.author??[1,0][i%2])+'<div class="pre">'+esc(c.text??c)+'</div></div>').join('')}<div style="margin-top:16px" class="row"><input id="comment" value="${esc(comment)}" placeholder="Leave a comment…">${btn('comment','Post')}</div></div></div>`
}
const sample=()=>({name:'Trail Journal',goal:'Let hikers record a trip, add photos offline and share the finished story with friends.',due:datePlus(21),docs:[{name:'Journal requirements.md',text:'Design the journal entry screen\nBuild a photo picker with offline support\nCreate an API to sync journal entries\nWrite sharing and privacy copy\nTest offline uploads and recovery'}],team:all.slice(),step:0,plan:[]})
function infer(t){
 let s=/test|verify|qa\b/i.test(t)?'QA':/design|wireframe|prototype/i.test(t)?'Design':/api\b|data|storage|server|auth|sync/i.test(t)?'Backend':/copy|write|document|brief|scope/i.test(t)?'Product':'Frontend'
 return make('',t,0,-1,/urgent|critical/i.test(t)?0:/must|required|api|design/i.test(t)?1:2,s==='Product'?2:s==='QA'?3:5,s)
}
function balance(){
 const left=all.map(free)
 flow.plan.slice().sort((a,b)=>a.p-b.p).forEach(x=>{
 let matches=flow.team.filter(a=>left[a]!=null&&left[a]>=x.sp&&(skills[a]===x.tag||a===0&&['Backend','Frontend'].includes(x.tag)))
 matches.sort((a,b)=>Number(skills[b]===x.tag)-Number(skills[a]===x.tag)||left[b]-left[a])
 x.a=matches[0]??-1
 if(x.a>=0)left[x.a]-=x.sp
 })
}
function plan(){
 let lines=(flow.docs.map(f=>f.text).join('\n')||flow.goal).split(/[\n•;]+|(?<=[.!?])\s+/).map(x=>x.replace(/^\s*[-*#\d.)\s]+/,'').trim()).filter(x=>x.length>5)
 let names=[...new Set(lines)].slice(0,12).map(t=>t.slice(0,115))
 if(names.length<2)names=['Design the main flow for '+flow.name,names[0]||'Build the first version of '+flow.name,'Test the main flow against the brief']
 flow.plan=names.map(infer);balance()
}
function loadCheck(){
 let busy=flow.team.filter(a=>flow.plan.some(x=>x.a===a)&&(free(a)==null||flow.plan.reduce((n,x)=>n+(x.a===a?x.sp:0),0)>free(a)))
 return busy.length?'Check capacity for '+busy.map(a=>guy[a]).join(', ')+'. Adjust points or choose another owner.':''
}
const uploadInput='<input hidden type="file" id="attach" multiple accept=".txt,.md,.docx,.pdf">'
function wizard(){
 let f=flow
 let first=`<div class="between wrap"><h2>What are we building?</h2>${btn('sample','Try a sample brief','WandSparkles','txt')}</div><p>Start with a few lines or a document. Reggie will suggest a first pass at the work.</p><div class="fields">${field('Project name',txt(f.name,'name','e.g. Trail Journal'))}${field('Target date <small> · Optional</small>','<input type="date" id="target" value="'+f.due+'">')}</div>${field('Project brief','<textarea id="goal" rows="4" placeholder="Who is it for? What should they be able to do?">'+esc(f.goal)+'</textarea>')}<div class="field">Requirements documents</div><button class="drop" data-a="attach">${ico('CloudUpload',28)}<span>${pending?'Reading documents…':'Drop files here or browse'}</span><small>PDF, DOCX, MD or TXT · 5 MB each</small></button><p class="small">Text is extracted in this browser. Use sample files for this preview.</p>`
 let second=`<h2>Who’s on the team?</h2><p>I’ll match tasks to skills and available story points across projects.</p><div class="between"><b>${f.team.length} selected</b>${btn('toggleall',f.team.length===all.length?'Clear all':'Select all',null,'txt')}</div>${people(all,true)}`
 let third=`<div class="between wrap"><h2>Review the plan</h2>${btn('balance','Rebalance','Sparkles','tint')}</div><p>${f.plan.length} issues · ${f.plan.reduce((n,x)=>n+x.sp,0)} story points · ${f.plan.filter(x=>x.a<0).length} unassigned</p><div class="notice">${esc(loadCheck()||'Review these suggestions before creating the project. Tasks without a match can stay unassigned.')}</div><div class="issuegrid labels"><small>Issue</small><small>Priority</small><small>Points</small><small>Assignee</small></div><div class="col">${f.plan.map((x,i)=>`<div class="issuegrid" data-i="${i}"><input aria-label="Issue title" data-k="title" value="${esc(x.title)}" placeholder="Issue title"><select aria-label="Priority" data-k="p">${opts(prior,x.p)}</select><select aria-label="Story points" data-k="sp">${pointOpts(x.sp).replace('<option >—</option>','')}</select><select aria-label="Assignee" data-k="a">${owners(x.a,f.team)}</select>${ib('remove:'+i,'X','Remove task')}</div>`).join('')}</div>${btn('addtask','Add issue','Plus','txt')}`
 return `<div class="page wizard"><div class="between"><h1>${f.step?esc(f.name):'New project'}</h1>${ib('exit','X','Return to board')}</div><div class="stepper">${['Brief','Team','Review'].map((s,i)=>`<button class="${i===f.step?'now':''}" data-a="step:${i}" ${i>f.step?'disabled':''}><b>${i<f.step?ico('Check',14):i+1}</b>${s}</button>`).join('<i></i>')}</div><div class="section">${[first,second,third][f.step]}${uploadInput}${f.docs.map((d,i)=>`<div class="row file"><button class="grow txt ellipsis" data-a="read:${i}">${ico('FileText')} ${esc(d.name)}</button>${!f.step?ib('deletefile:'+i,'X','Remove file'):''}</div>`).join('')}</div><div class="actions">${btn(f.step?'step:'+(f.step-1):'exit',f.step?'Back':'Cancel',null,'txt')}${btn('next',['Choose team','Draft plan','Create project'][f.step],f.step===1?'Sparkles':'ChevronRight','primary')}</div></div>`
}


const isNew=()=>page==='New project',threadKey=()=>isNew()?'new':pid
function suggestions(){
 let x=selectedItem(),list=visible(),b=list.filter(blocked),u=list.find(x=>x.a===-1),mine=list.filter(x=>x.a===0)
 if(isNew())return [
 ['Tell me what you’re planning. A rough idea is plenty to get us started.',['Try a sample brief','What should I include?','Read the brief']],
 ['Let’s find the right people. I’ll keep an eye on what’s already on their plates.',['Who has room?','Select everyone','Draft the plan']],
 ['How does this split feel? Try “Assign task 2 to me” or change any estimate before we start.',['Rebalance the work','Show unassigned','Explain the plan']]][flow.step]
 if(x)return [blocked(x)?'This one is waiting on '+x.dep+'. We can still tidy up the details.':'Let’s work on '+x.key+' together. What would you like to change?',['Summarize this issue','Set priority to high','Assign to me']]
 if(page==='People')return ['Let’s see how the work is split across the team.',['Who has room?','Show unassigned','Summarize the project']]
 if(page==='Requirements')return ['I can read the project brief with you or help you find the work it describes.',['Read the brief','Show blocked issues','Summarize the project']]
 return [b.length?'I spotted '+(b.length===1?'one blocker':b.length+' blockers')+' on '+P().name+'. Want a hand getting things moving?':'You’ve got '+list.filter(x=>x.s<3).length+' open issues here. Where should we start?',[
 'Summarize '+(page==='Board'?'this board':'this view'),b.length?'Show blocked issues':'Who has room?',u&&P().team.includes(5)?'Assign '+u.key+' to Asha':filter.a===0?'Clear filters':'Show my work']]
}
function assistant(){
 let [g,q]=suggestions(),arr=msgs[threadKey()]||[]
 return `<aside class="chat"><div class="row chathead"><span class="logoicon">${ico('Sparkles',21)}</span><strong class="grow">Reggie</strong>${ib('newchat','SquarePen','Start a new chat')}${ib('chat','X','Close assistant')}</div><div class="thread" id="thread">${arr.length?'':`<img class="landscape" src="${art}" alt=""><div class="greet"><h2>Hey Rwik!</h2><p>${esc(g)}</p></div>`}${arr.map(m=>`<div class="bubble me">${esc(m.q)}</div><div class="bubble reply"><div class="row logoicon">${ico('Sparkles',15)}<b>Reggie</b></div>${esc(m.r)}${m.key?btn('open:'+m.key,m.key,'ArrowUpRight','txt'):''}${m.undo&&m.undo===lastUndo?btn('undo','Undo change','Undo2','txt'):''}</div>`).join('')}<div class="quick col">${q.map((t,i)=>`<button data-a="say:${esc(t)}">${ico(['AlignLeft','CircleAlert','UserRoundPlus'][i],16)}${esc(t)}</button>`).join('')}</div></div><div class="write"><span class="context">${ico('PanelsTopLeft',14)}<span class="ellipsis">${esc(scope())}</span></span><textarea id="prompt" placeholder="Ask Reggie anything…" aria-label="Message Reggie">${esc(draft)}</textarea><div class="row">${ib('paper','Paperclip','Attach a requirements document')}<small class="muted grow">Local demo</small>${ib('send','ArrowUp','Send message','send')}</div></div></aside>`
}
function render(keep=false){
 let pos=['.content','.board'].map(k=>{let n=document.querySelector(k);return [n?.scrollLeft||0,n?.scrollTop||0]})
 let center=isNew()?wizard():selected?detail(selectedItem()):(page==='My work'?'<div class="page"><h1>My work</h1><p>'+esc(P().name)+'</p>'+table(visible())+'</div>':mast()+({Board:board,List:()=>toolbar()+table(visible()),Overview:overview,Requirements:docs,People:()=>'<div class="page"><h2>Team capacity</h2><p>Remaining story points across all active projects</p>'+people(P().team)+'</div>'}[page]()))
 root.className=(fold?'fold ':'')+(chat?'':'nochat')
 root.innerHTML=rail()+'<div class="workspace">'+header()+'<div class="shell"><main class="content">'+center+'</main>'+(chat?assistant():'')+'</div></div>'
 if(chat){let t=$('thread'),last=[...t.querySelectorAll('.me')].pop();if(last)t.scrollTop=last.getBoundingClientRect().top-t.getBoundingClientRect().top-14}
 if(keep)['.content','.board'].forEach((k,i)=>document.querySelector(k)?.scrollTo(...pos[i]))
}
function verify(x){
 if(!x.title)return 'Give the issue a title.'
 let k=x.dep,seen=new Set([x.key])
 while(k){if(seen.has(k))return 'That dependency would create a loop.';seen.add(k);k=find(k)?.dep}
 if(blocked(x)&&x.s>0)return 'Finish '+x.dep+' before moving '+(x.key||'this issue')+' forward.'
 if(x.s<3&&items().some(y=>y.dep===x.key&&y.s>0))return 'Move dependent work back to To do first.'
}
function record(x,patch,note){
 let err=verify({...x,...patch})
 if(err)return err
 lastUndo={x,old:{...x}};Object.assign(x,patch);eventLog.unshift(note);save();toast(note,true)
}
function ask(q){
 q=q.trim();if(!q)return
 draft=''
 const reply=(r,key,undo)=>{(msgs[threadKey()]??=[]).push({q,r,key,undo});render(true);$('prompt')?.focus()}
 let s=q.toLowerCase(),docs=isNew()?flow.docs:P().docs
 if(/read|summari[sz]e/.test(s)&&/brief|document/.test(s))return reply(((isNew()?flow.goal:P().goal)+'\n'+docs.map(f=>f.name+'\n'+f.text.slice(0,390)).join('\n')).trim()||'Add a brief or drop a file here first.')
 if(/who has room|capacity|available/.test(s))return reply((isNew()?flow.team:P().team).map(i=>guy[i]+' · '+(free(i)===null?'Estimate needed':free(i)+' points free')).join('\n')||'Select a teammate first.')
 if(isNew()){
 if(s.includes('sample')&&flow.step===0){if(flow.name||flow.goal||flow.docs.length)return act('sample');flow=sample();return reply('I filled in a sample hiking journal project. Have a look at the five requirements, then choose the team.')}
 if(flow.step===0){
 if(/include/.test(s))return reply('Who are we building for? Tell me one thing they should be able to do, then list the must-haves, one per line.')
 if(/^(call it|name it|project name|rename to) /.test(s)){flow.name=q.split(' ').slice(2).join(' ');flow.plan=[];return reply('I’ve updated the project name.')}
 flow.goal+=(flow.goal?'\n':'')+q;flow.plan=[];return reply('I added that to your brief. Tell me more, or choose the team when you’re ready.')}
 if(flow.step===1){if(s.includes('everyone')){flow.team=all.slice();flow.plan=[];return reply('Everyone’s on the team.')}if(s.includes('draft')&&flow.team.length){if(!flow.plan.length)plan();flow.step=2;return reply('Here’s a first pass. Check the titles, estimates and owners before creating the project.')}return reply('Choose people on the team page, then ask me to draft the plan.')}
 let ix=s.match(/\b(?:task|issue|row)\s*#?(\d+)\b/)?.[1],task=ix?flow.plan[ix-1]:flow.plan.find(t=>t.title.length>4&&s.includes(t.title.toLowerCase()))
 if(task){
 let a=guy.findIndex(n=>new RegExp('\\b'+n.split(' ')[0]+'\\b','i').test(q)),p=prior.findIndex(n=>new RegExp('\\b'+n+'\\b','i').test(q)),sp=+s.match(/(\d+)\s*(?:story )?(?:points?|pts)\b/)?.[1]
 if(/why|explain/.test(s))return reply(task.title+' · '+task.tag+' · '+task.sp+' points.\n'+(task.a<0?'Choose someone with enough free points or lower the estimate.':guy[task.a]+' works in '+skills[task.a]+' and had '+free(task.a)+' points free before this plan.'))
 if(/\bme\b/.test(s))a=0
 if(a>=0&&!flow.team.includes(a))return reply('Add '+guy[a]+' in Team first.')
 if(sp&&!pts.includes(sp))return reply('Choose '+pts.slice(1).join(', ')+' points.')
 if(a>=0)task.a=a
 if(s.includes('unassign'))task.a=-1
 if(p>=0)task.p=p
 if(sp)task.sp=sp
 return reply(task.title+'\n'+(guy[task.a]||'Unassigned')+' · '+prior[task.p]+' · '+task.sp+' pts.\n'+loadCheck())
 }
 if(s.includes('rebalanc')){balance();return reply('I matched the highest priorities first and kept each assignment within available points.')}
 if(s.startsWith('add ')){flow.plan.push(infer(q.replace(/^add (a )?(task )?/i,'')));return reply('Added a new issue. Choose an owner or ask me to rebalance.')}
 if(s.includes('unassigned'))return reply(flow.plan.filter(x=>x.a<0).map(x=>x.title).join('\n')||'Every issue has an owner.')
 return reply('I use lines from your document or brief, up to 12, and match skills and remaining points. These are rough estimates. Ask “Why task 1?” or “Assign task 2 to me” to refine the plan.')
 }
 if(/^(undo|undo that|revert|undo change)[.!]?$/.test(s)){if(!lastUndo||!items().includes(lastUndo.x))return reply('No issue changes to undo here.');act('undo');return reply('I restored the previous values.')}
 if(/^(hi|hello|hey)( reggie)?[!. ]*$/.test(s))return reply('Hey Rwik! '+suggestions()[0])
 if(/(?:don't|don’t|do not|never|avoid|should i|what if|could we)\b/.test(s))return reply('I’ve left everything as it is. Ask me to summarize this view or give me one specific change.')
 let prev=msgs[threadKey()]?.at(-1)?.key
 const l=visible(),id=q.match(/\b[A-Z]+[0-9]*-\d+\b/i)?.[0]?.toUpperCase(),x=id?find(id):selectedItem()||items().find(x=>s.includes(x.title.toLowerCase())&&x.title.length>4)||(/\b(it|that|this one|same issue)\b/.test(s)&&find(prev))
 if(id&&!x)return reply('I couldn’t find '+id+' in this project.')
 if(/clear filters|reset filters/.test(s)){filter={};return reply('All filters cleared.')}
 if(/show (my|blocked|unassigned)/.test(s)){
 if(edits)return reply('Save your draft before leaving this issue.')
 filter=s.includes('my work')?{a:0}:s.includes('unassigned')?{a:-1}:{block:true}
 if(!['Board','List'].includes(page))page='List'
 selected='';edits=null
 let results=visible()
 return reply(results.length?results.map(i=>i.key+' · '+i.title+(blocked(i)?'\nWaiting on '+i.dep+' · '+find(i.dep).title:'')).join('\n')+'\n\nClear filters to see everything again.':'No issues match. Clear filters to return to all work.',results[0]?.key)}
 if(/(?:what|why|which|any|show|find).*(?:block|stuck|waiting)/.test(s)){
 let blockedList=(x?[x]:l).filter(blocked)
 return reply(blockedList.length?blockedList.map(t=>t.key+' needs '+t.dep+' · '+find(t.dep).title+' to finish first. '+(guy[find(t.dep).a]||'Nobody')+' owns that work.').join('\n'):'No open dependencies here.',blockedList[0]?.key)
 }
 if(/summari|overview|what.s|status update/.test(s)||x&&/^show|^explain/.test(s))return x?reply(x.title+' · '+stat[x.s]+'\n'+(guy[x.a]||'Unassigned')+' · '+prior[x.p]+' · '+x.sp+' points\n'+x.desc+(blocked(x)?'\nWaiting on '+x.dep:''),x.key):reply(l.length+' issues in view. '+l.filter(x=>x.s>=3).length+' finished, '+l.filter(x=>x.s===1).length+' in progress and '+l.filter(x=>x.s===2).length+' ready for review.\n'+(l.filter(blocked).map(x=>x.key+' is waiting on '+x.dep+'.').join('\n')||'No blocked work here.'))
 if(!x)return reply('Open an issue or give me its key. Try “Set '+(items()[0]?.key||P().key+'-1')+' to high priority” or “Show my work”.')
 if(edits)return reply('Save your edits first so I can work from the latest version.')
 if(/^(what|why|who|when)\b/.test(s)||s.includes('?')&&!/^(can|could|would) you /.test(s))return reply(x.key+' · '+stat[x.s]+' · '+prior[x.p]+' priority · '+x.sp+' pts · '+(guy[x.a]||'Unassigned'),x.key)
 let a=guy.findIndex(n=>new RegExp('\\b'+n.split(' ')[0]+'\\b','i').test(q)),p=prior.findIndex(n=>new RegExp('\\b'+n+'\\b','i').test(q)),st=stat.findIndex(n=>s.includes(n.toLowerCase())),points=s.match(/(\d+)\s*(?:story )?(?:points?|pts)\b/),patch={},out=[]
 let rename=q.match(/^(?:rename|retitle) .+? to (.+)$/i),due=s.match(/(?:due|deadline)(?: date)?(?: to| on| for)? (today|tomorrow|\d{4}-\d{2}-\d{2})/),comm=q.match(/^(?:add (?:a )?comment|comment)(?: on [\w-]+)?[: ]+(.+)/i)
 if(rename||comm||due){
 if(rename){patch.title=rename[1].trim();out.push('renamed to '+patch.title)}
 else if(comm){patch.comments=[...x.comments,{author:0,text:comm[1]}];out.push('comment added')}
 else{let d=due[1]==='today'?datePlus(0):due[1]==='tomorrow'?datePlus(1):due[1];if(!Number.isFinite(Date.parse(d))||new Date(d).toISOString().slice(0,10)!==d)return reply('Use a date like 2027-01-25.');patch.due=d;out.push('due '+when(d))}
 }else{
 if(/assign|give|hand/.test(s)){
 if(s.includes('unassign'))a=-1
 else if(/\bme\b/.test(s))a=0
 else if(!P().team.includes(a))return reply('Choose a project teammate. '+P().team.map(i=>guy[i]).join(', ')+'.')
 patch.a=a;out.push(guy[a]||'Unassigned')}
 if(p>=0){patch.p=p;out.push(prior[p]+' priority')}
 if(st>=0){patch.s=st;out.push(stat[st])}
 if(points){if(!pts.includes(+points[1]))return reply('Choose '+pts.slice(1).join(', ')+' points.');patch.sp=+points[1];out.push(points[1]+' points')}
 }
 if(!out.length)return reply('I can change the owner, status, priority or story points. Try “Move '+x.key+' to in progress”.')
 let note=x.key+' · '+out.join(' · '),err=record(x,patch,note)
 return err?reply(err,x.key):reply((patch.a>=0&&out.length===1?guy[patch.a]+' now owns '+x.key+' · '+x.title:'Updated '+note)+'.'+(x.a>=0&&free(x.a)<0?' This puts '+guy[x.a]+' over capacity.':''),x.key,lastUndo)
}


async function extract(f){
 if(f.size>5242880)throw Error('Too large')
 if(/\.(txt|md)$/i.test(f.name))return f.text()
 if(/\.pdf$/i.test(f.name)){
 let pdf=await import('./pdf.min.mjs');pdf.GlobalWorkerOptions.workerSrc='./pdf.worker.min.mjs'
 let doc=await pdf.getDocument({data:await f.arrayBuffer(),isEvalSupported:false}).promise,t=''
 for(let n=1;n<=doc.numPages&&t.length<35000;n++){let p=await doc.getPage(n);t+=(await p.getTextContent()).items.map(i=>i.str+(i.hasEOL?'\n':' ')).join('')+'\n'}
 await doc.destroy();return t
 }
 if(/\.docx$/i.test(f.name)){
 let b=await f.arrayBuffer(),d=new DataView(b),u=i=>d.getUint16(i,true),l=i=>d.getUint32(i,true),end=b.byteLength-22
 while(end>=0&&l(end)!==0x06054b50)end--
 let p=l(end+16),dec=new TextDecoder()
 while(l(p)===0x02014b50){
 if(dec.decode(b.slice(p+46,p+46+u(p+28)))==='word/document.xml'){
 if(l(p+24)>8000000)throw Error('Too large')
 let loc=l(p+42),start=loc+30+u(loc+26)+u(loc+28),blob=new Blob([b.slice(start,start+l(p+20))])
 let stream=u(p+10)===0?blob.stream():blob.stream().pipeThrough(new DecompressionStream('deflate-raw'))
 let xml='',count=0
 for await(let chunk of stream){count+=chunk.length;if(count>8000000)throw Error();xml+=dec.decode(chunk,{stream:true})}
 let tree=new DOMParser().parseFromString(xml+dec.decode(),'application/xml')
 return [...tree.getElementsByTagNameNS('*','p')].map(p=>p.textContent).join('\n')
 }
 p+=46+u(p+28)+u(p+30)+u(p+32)
 }
 }
 throw Error()
}
async function upload(files){
 let target=isNew()?flow:P(),list=[...files],fail=[]
 if(!list.length)return
 pending++;render(true)
 for(let f of list){try{let text=(await extract(f)).trim();if(!text)throw Error()
 target.docs.push({name:f.name,text:text.slice(0,35000)})
 if(target===flow)flow.plan=[]
 }catch{fail.push(f.name)}}
 pending--;save();render(true);toast(fail.length?'Couldn’t read '+fail.join(', ')+'. Try a text file under 5 MB.':'Added '+list.length+' document(s) · up to 35,000 characters each')
}
function dialog(t,h,button,cb){
 modal.innerHTML='<div class="between"><h2>'+esc(t)+'</h2>'+ib('close','X','Close dialog')+'</div>'+h+(button?'<div class="actions">'+btn('close','Cancel')+btn('ok',button,null,'primary')+'</div>':'')+'<div id="warn" role="alert" style="color:#a14228"></div>'
 modal.showModal()
 modal.querySelector('input,textarea')?.focus()
 modal.querySelector('[data-a=ok]')?.addEventListener('click',()=>{let err=cb();if(err)$('warn').textContent=err;else modal.close()})
}
function search(){
 dialog('Search workspace',field('Find projects or issues',txt('','query','Search by title or key'))+'<div id="found"></div>')
 let query=$('query')
 query.oninput=()=>{$('found').innerHTML=db.flatMap((p,i)=>[p,...p.issues].filter(x=>(x.key+' '+(x.title||x.name)).toLowerCase().includes(query.value.toLowerCase())).map(x=>`<button class="listrow" data-a="goto:${i}:${x.title?x.key:''}">${x.title?type(x.type):projectIcon(i)}${esc(x.title?x.key+' · '+x.title:x.name)}</button>`)).join('')||'<p>No matches.</p>'};query.oninput()
}
function next(){
 if(pending)return toast('Wait for the documents to finish loading.')
 if(!flow.step){
 if(!flow.name.trim()||!(flow.docs.length||flow.goal.trim()))return toast('Add a project name and a brief or document.')
 if(db.some(p=>p.name.toLowerCase()===flow.name.trim().toLowerCase()))return toast('That project name is taken.')
 flow.step=1
 }else if(flow.step===1){
 if(!flow.team.length)return toast('Choose at least one teammate.')
 if(!flow.plan.length)plan();flow.step=2
 }else{
 if(!flow.plan.length||flow.plan.some(x=>!x.title.trim()))return toast('Add an issue and fill in all titles.')
 if(loadCheck())return toast(loadCheck())
 let base=flow.name.toUpperCase().replace(/[^A-Z]/g,'').slice(0,3)||'PRJ',key=base,n=1
 while(db.some(p=>p.key===key))key=base+(++n)
 db.push({key,name:flow.name.trim(),goal:flow.goal,due:flow.due,team:flow.team,docs:flow.docs,issues:flow.plan.map((x,i)=>({...x,key:key+'-'+(i+1),due:flow.due}))})
 pid=db.length-1;flow={name:'',goal:'',due:'',docs:[],team:all.slice(),plan:[],step:0};delete msgs.new;save();nav('Board');toast('Created '+P().name+' with '+items().length+' issues');return
 }
 render()
}
document.addEventListener('input',e=>{
 let n=e.target,k=n.id
 if(k==='prompt')draft=n.value
 if(k==='comment')comment=n.value
 if(isNew()&&['name','goal','target'].includes(k)){flow[k==='target'?'due':k]=n.value;flow.plan=[]}
 if(n.dataset.k){flow.plan[+n.parentNode.dataset.i][n.dataset.k]=n.dataset.k==='title'?n.value:+n.value}
 if(selected&&n.closest('.detail .section')&&k!=='comment')edits=issueVal()
})
document.addEventListener('change',e=>{
 let n=e.target
 if(n.id==='attach')upload(n.files)
 if(n.dataset.team!=null){let a=+n.dataset.team;flow.team=n.checked?[...flow.team,a]:flow.team.filter(i=>i!==a);flow.plan=[];render(true)}
 if(n.dataset.k&&n.tagName==='SELECT')render(true)
})
let drag=''
document.addEventListener('dragstart',e=>{drag=e.target.closest('.ticket')?.dataset.id||'';if(drag)e.dataTransfer.setData('text/plain',drag)})
document.addEventListener('dragover',e=>{e.preventDefault();e.target.closest('.lane,.drop')?.classList.add('over')})
document.addEventListener('dragleave',e=>e.target.closest('.lane,.drop')?.classList.remove('over'))
document.addEventListener('drop',e=>{
 e.preventDefault();let el=e.target.closest('.lane,.drop');el?.classList.remove('over')
 if(el?.classList.contains('drop'))return upload(e.dataTransfer.files)
 if(el&&drag&&find(drag)){let s=+el.dataset.lane,err=record(find(drag),{s},drag+' moved to '+stat[s]);if(err)toast(err);render(true)}drag=''
})
document.addEventListener('dragend',()=>{drag='';document.querySelectorAll('.over').forEach(e=>e.classList.remove('over'))})
document.addEventListener('keydown',e=>{
 if(modal.open){if(e.key==='Enter'&&e.target.tagName==='INPUT')modal.querySelector('[data-a=ok]')?.click();return}
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();search()}
 if(e.key==='Enter'&&!e.shiftKey){if(e.target.id==='prompt'){e.preventDefault();ask(draft)}else if(e.target.id==='comment')act('comment');else if(e.target.matches('article,tr'))e.target.click()}
 if(e.key==='Escape'){if(innerWidth<=1100)fold=false;if(chat)chat=false;else if(selected)return act('back');render(true)}
})
document.addEventListener('click',e=>{let a=e.target.closest('[data-a]')?.dataset.a;if(!a||a==='ok')return;if(modal.open)modal.close();act(a)})
function act(action){
 const [a,b,c]=action.split(':'),i=+b,x=selectedItem()
 if(['page','project','goto','newproject','exit','open','back'].includes(a)){edits=null;comment='';draft=''}
 switch(a){
 case 'close':return
 case 'fold':fold=!fold;break
 case 'page':return nav(b)
 case 'goto':case 'project':pid=i;nav('Board');if(c)act('open:'+c);return
 case 'projects':return dialog('Projects',db.map((p,j)=>`<button class="listrow" data-a="project:${j}">${projectIcon(j)}<span class="grow">${esc(p.name)}</span>${starred.includes(j)?ico('Star'):''}${p.issues.length} issues</button>`).join('')+btn('newproject','New project','Plus','txt'))
 case 'inbox':return dialog('Inbox',[...eventLog,'Maya commented on ATL-31','Dev started ATL-35'].map(t=>'<div class="listrow">'+ico('Bell')+esc(t)+'</div>').join(''))
 case 'help':return dialog('Help & shortcuts','<p>Ctrl / Cmd + K searches all projects. Drag issues between columns or open one to edit its status.</p><p>Reggie is a scripted preview. Try “Assign ATL-33 to Asha”, “Set ATL-31 to 8 points” or “Show blocked issues”. Start a fresh chat for view-specific suggestions.</p><p>Attachments stay in this browser. Text extraction uses the first 35,000 characters per document. Scanned images need a text version.</p>')
 case 'profile':return dialog('Rwik Dey','<div class="row">'+av(0,46)+'Project lead · Full stack</div><p>'+free(0)+' points free across projects</p>'+btn('page:My work','My work','SquareCheck'))
 case 'settings':return dialog('Workspace settings','<p>Preview data lives in this browser. Resetting removes your local edits and documents.</p>'+btn('reset','Reset demo data','RotateCcw'))
 case 'reset':return dialog('Reset this preview?','<p>This will remove saved projects and restore the sample data.</p>','Reset',()=>{localStorage.removeItem('regista-v4');location.reload()})
 case 'newproject':return nav('New project')
 case 'exit':return nav('Board')
 case 'chat':chat=!chat;break
 case 'newchat':msgs[threadKey()]=[];draft='';break
 case 'say':return ask(action.slice(4))
 case 'send':return ask(draft)
 case 'star':starred=starred.includes(pid)?starred.filter(j=>j!==pid):[...starred,pid];break
 case 'open':if(!x)back=page;selected=b;if(innerWidth<=830)chat=false;return render()
 case 'back':selected='';page=back;return render()
 case 'undo':if(lastUndo){Object.assign(lastUndo.x,lastUndo.old);eventLog.unshift('Undid changes to '+lastUndo.x.key);lastUndo=null;edits=null;save();toast('Change undone')}break
 case 'comment':if(comment.trim()){x.comments.push({author:0,text:comment});comment='';save()}break
 case 'saveissue':{let err=record(x,issueVal(),x.key+' saved');if(err)return toast(err);edits=null;break}
 case 'create':return dialog('Create issue',issueFields(make('','',0,page==='My work'?0:-1,2,3,'Frontend')),'Create issue',()=>{
 let issue=issueVal();issue.key=P().key+'-'+(Math.max(0,...items().map(t=>+t.key.split('-')[1]))+1)
 let err=verify(issue);if(err)return err
 items().unshift(issue);eventLog.unshift('Created '+issue.key);save();nav('Board');toast(issue.key+' created')})
 case 'search':return search()
 case 'find':return dialog('Search this project',field('Title or issue key',txt(filter.q||'','term')),'Search',()=>{filter.q=$('term').value;render()})
 case 'filter':return dialog('Filter issues',field('Assignee','<select id="fa"><option value="">Anyone</option>'+owners(filter.a,P().team)+'</select>')+field('Priority','<select id="fp"><option value="">Any priority</option>'+opts(prior,filter.p)+'</select>')+field('Status','<select id="fs"><option value="">Any status</option>'+opts(stat,filter.s)+'</select>')+btn('resetFilter','Clear filters',null,'txt'),'Apply',()=>{filter={};for(let k of ['a','p','s'])if($('f'+k).value!=='')filter[k]=+$('f'+k).value;render()})
 case 'mine':if(filter.a===0)delete filter.a;else filter.a=0;break
 case 'resetFilter':filter={};break
 case 'lane':return dialog(stat[i],btn('laneonly:'+i,'Show these issues in List','List','txt')+btn('display','Board options','SlidersHorizontal','txt'))
 case 'display':return dialog('Board options','<p>Closed issues appear automatically when present.</p>'+btn('toggleclosed',showClosed?'Hide empty Closed column':'Show Closed column','Columns3'))
 case 'toggleclosed':showClosed=!showClosed;break
 case 'metric':case 'owner':case 'laneonly':page='List';filter=a==='owner'?{a:i}:a==='laneonly'?{s:i}:[{},{s:2},{block:true},{done:true}][i];return render()
 case 'editbrief':return dialog('Project brief',field('Brief','<textarea rows="6" id="about">'+esc(P().goal)+'</textarea>'),'Save',()=>{P().goal=$('about').value;save();render()})
 case 'paper':if(isNew()){flow.step=0;render()}else if(page!=='Requirements'||selected){if(edits)return toast('Save your issue edits first.');nav('Requirements')} $('attach').click();return
 case 'attach':return $('attach').click()
 case 'read':{let f=(isNew()?flow:P()).docs[i];return dialog(f.name,'<p class="pre">'+esc(f.text)+'</p>')}
 case 'deletefile':flow.docs.splice(i,1);flow.plan=[];break
 case 'next':return next()
 case 'step':flow.step=i;return render()
 case 'sample':if(flow.name||flow.docs.length||flow.goal)return dialog('Use the sample brief?','<p>This replaces your current draft.</p>','Use sample',()=>{flow=sample();render()});flow=sample();break
 case 'toggleall':flow.team=flow.team.length===all.length?[]:all.slice();flow.plan=[];break
 case 'balance':balance();toast('Assignments updated');break
 case 'remove':flow.plan.splice(i,1);break
 case 'addtask':flow.plan.push(infer(''));render(true);[...document.querySelectorAll('[data-k=title]')].pop()?.focus();return
 }
 render(true)
}
render()

