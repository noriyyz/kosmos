/* Interface anual do KOSMOS. O estado continua no backup JSON e no SQLite. */
const confidence = ['Acertei com segurança','Acertei com dúvida','Acertei no chute','Errei'];
const banks = ['FUVEST','ENEM','ITA','Geral'];
const lessonStates = ['A iniciar','Em andamento','Concluído'];
const weekdays = ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];
const groupPages = [
  ['Estudar',['Central','Biblioteca','Prática','Lista mista','Registrar estudo']],
  ['Avaliar',['Vestibulares','Correção','Escrita','Erros']],
  ['Acompanhar',['Balanço','Planejamento','Domínio','Revisões','Mnemosyne','Estatísticas','Ascensão','Backup']]
];
let librarySubject='Todas', libraryText='', lessonId='', selectedExam='', writingId='', weekOffset=0;
const keyOK = id => typeof id==='string' && /^[a-zA-Z0-9_-]+$/.test(id);
const localDate = d => typeof d==='string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && dateShift(d,0)===d;
function safeLink(raw) {
  if (!raw) return '';
  try {const u=new URL(raw);return ['https:','http:'].includes(u.protocol)?u.href:'';} catch {return '';}
}
function starterLessons(){
  return [
    ['Matemática','Desvendando a Matemática','Fundamentos aritméticos','F001–F113 · escolha seu próximo módulo'],
    ['Física','Lições de Física','Introdução à cinemática','A01 · Mecânica'],
    ['Química','Bernoulli 6V','Estrutura da matéria','Localize a seção no seu volume'],
    ['Matemática','Lições de Matemática','Álgebra e funções','F0001–F1377 · escolha seu próximo módulo'],
    ['Física','Lições de Física','Temperatura','B01 · Termologia'],
    ['Física','Lições de Física','Carga elétrica e eletrização','C01 · Eletricidade']
  ].map(([subject,book,title,mark],i)=>({id:'trilha'+i,subject,book,title,mark,bank:'Geral',status:'A iniciar',url:'',note:'',prereq:'',updated:''}));
}
function migrateAnnual(){
  if(!s.annual)s.annual={lessons:starterLessons(), marks:[], writing:[], days:{}, intentions:{}, hours:1600, budgets:[0,120,120,120,120,120,120], ankiOnly:false};
}
function validAnnual(v){
  if(v.annual===undefined)return true;
  const a=v.annual, str=x=>typeof x==='string', obj=x=>x && typeof x==='object'&&!Array.isArray(x);
  const fields=(x,keys)=>keys.every(k=>str(x[k]));
  const rows=(xs,fn)=>Array.isArray(xs)&&xs.every(x=>obj(x)&&keyOK(x.id)&&fn(x))&&new Set(xs.map(x=>x.id)).size===xs.length;
  return obj(a)&&Number.isInteger(a.hours)&&a.hours>=1&&a.hours<=8760&&typeof a.ankiOnly==='boolean'
    &&Array.isArray(a.budgets)&&a.budgets.length===7&&a.budgets.every(x=>Number.isInteger(x)&&x>=0&&x<=1440)
    &&obj(a.days)&&Object.entries(a.days).every(([d,x])=>localDate(d)&&obj(x)&&Number.isInteger(x.minutes)&&x.minutes>=0&&x.minutes<=1440&&Array.isArray(x.done)&&x.done.every(k=>['review','lesson','list','log'].includes(k))&&Array.isArray(x.later)&&x.later.every(k=>['review','lesson','list','log'].includes(k)))
    &&(a.phaseNotes===undefined||obj(a.phaseNotes)&&Object.entries(a.phaseNotes).every(([k,t])=>/^[0-5]$/.test(k)&&str(t)))
    &&obj(a.intentions)&&Object.entries(a.intentions).every(([d,t])=>localDate(d)&&str(t))
    &&rows(a.lessons,l=>subjects.includes(l.subject)&&banks.includes(l.bank)&&lessonStates.includes(l.status)&&fields(l,['book','title','mark','url','note','prereq','updated'])&&(!l.url||safeLink(l.url)))
    &&rows(a.marks,m=>keyOK(m.examId)&&Number.isInteger(m.number)&&m.number>0&&confidence.includes(m.verdict)&&subjects.includes(m.subject)&&localDate(m.date)&&fields(m,['topic','question','fix','transfer','answer','errorId','material']))
    &&new Set(a.marks.map(m=>m.examId+'-'+m.number)).size===a.marks.length
    &&rows(a.writing,w=>['Discursiva','Redação','Feynman'].includes(w.kind)&&subjects.includes(w.subject)&&fields(w,['title','prompt'])&&Array.isArray(w.versions)&&w.versions.length&&w.versions.every(z=>obj(z)&&localDate(z.date)&&fields(z,['text','feedback','criterion'])));
}
function panel(title,body){return '<section class="panel annual-panel"><h2>'+esc(title)+'</h2>'+body+'</section>';}
const msg=t=>'<p class="muted">'+esc(t)+'</p>';
const button=(label,action,primary=false)=>'<button type="button" '+(primary?'class="primary" ':'')+'onclick="'+esc(action)+'">'+esc(label)+'</button>';
const gotoPage=(label,p,primary=false)=>button(label,'go('+JSON.stringify(p)+')',primary);
const textField=(label,name,value='',required=false)=>field(label,'<input name="'+name+'" value="'+esc(value)+'" '+(required?'required':'')+'>');
const areaField=(label,name,value='',required=false)=>field(label,'<textarea name="'+name+'" rows="3" '+(required?'required':'')+'>'+esc(value)+'</textarea>');
const selectField=(label,name,options,value)=>field(label,'<select name="'+name+'">'+selection(options,value)+'</select>');
const box=(id,body,submit)=>'<form id="'+id+'" class="annual-form">'+body+'<div><button class="primary">'+esc(submit)+'</button></div></form>';
const tags=t=>'<span class="annual-tag">'+esc(t)+'</span>';
function onForm(id,fn){
  const form=$(id);if(!form)return;
  form.onsubmit=e=>{e.preventDefault();const entries=Object.fromEntries(new FormData(form));for(const k of Object.keys(entries))entries[k]=entries[k].trim();fn(entries,form);};
}
function exportText(name,content,type='text/plain;charset=utf-8'){
  const url=URL.createObjectURL(new Blob([content],{type})),a=document.createElement('a');
  a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function nav2027(){
  return '<label class="nav-mobile">Navegar<select onchange="go(this.value)">'+groupPages.map(([g,ps])=>'<optgroup label="'+g+'">'+selection(ps,page)+'</optgroup>').join('')+'</select></label><div class="nav-desktop">'+groupPages.map(([g,ps])=>'<div class="nav-group">'+g+'</div>'+ps.map(p=>'<button '+(page===p?'aria-current="page" class="active"':'')+' onclick="go(\''+p+'\')">'+p+'</button>').join('')).join('')+'</div>';
}
function dayPlan(day=today()){
  const existing=s.annual.days[day];
  return existing||{minutes:s.annual.budgets[new Date(day+'T12:00:00').getDay()],done:[],later:[]};
}
function changeDay(key,action){
  const now=today(),day=dayPlan(now),origin=now+'-'+key;
  day.done=day.done.filter(k=>k!==key);day.later=day.later.filter(k=>k!==key);
  s.tasks=s.tasks.filter(t=>t.planOrigin!==origin||t.done);
  if(action==='done'||action==='later')day[action].push(key);
  if(action==='later'){
    const l=nextLesson(),r=activePractice()?.items.find(i=>!i.result)||practiceQueue()[0];
    const title={review:'Revisar '+(r?.title||'conceitos'),lesson:'Retomar '+(l?.title||'aula'),list:'Resolver lista de '+(l?.subject||'exercícios'),log:'Registrar e corrigir exercícios'}[key];
    let when=dateShift(now,1);
    for(let i=0;i<6&&!dayPlan(when).minutes;i++)when=dateShift(when,1);
    s.tasks.push({id:uid(),date:when,name:title,done:false,planOrigin:origin,lessonId:l?.id||'',block:key});
  }
  s.annual.days[now]=day;change();
}
function dayWeekly(){
  const names=['Domingo','Segunda','Terça','Quarta','Quinta','Sexta','Sábado'];
  return s.weekly.filter(w=>w.day===names[new Date(today()+'T12:00:00').getDay()]);
}
function nextLesson(){
  const pinned=s.annual.lessons.find(l=>l.id===dayPlan().lesson && l.status!=='Concluído' && (!l.prereq||s.annual.lessons.find(x=>x.id===l.prereq)?.status==='Concluído'));
  if(pinned)return pinned;
  const scheduled=new Set(dayWeekly().map(w=>w.subject));
  return [...s.annual.lessons].filter(x=>x.status!=='Concluído'&&(!x.prereq||s.annual.lessons.find(p=>p.id===x.prereq)?.status==='Concluído'))
    .sort((a,b)=>Number(b.status==='Em andamento')-Number(a.status==='Em andamento')||Number(scheduled.has(b.subject))-Number(scheduled.has(a.subject))||b.updated.localeCompare(a.updated)||banks.indexOf(a.bank)-banks.indexOf(b.bank))[0];
}
function openLesson(id){lessonId=id;go('Biblioteca');}
function allocations(n){
  if(n===0)return [];
  if(n<20)return [['review',n]];
  if(n<50){const r=Math.min(12,Math.floor(n/3));return [['review',r],['lesson',n-r]];}
  const r=Math.min(25,Math.round(n*.15)), log=Math.min(20,Math.round(n*.12)),study=Math.ceil((n-r-log)/2);
  return [['review',r],['lesson',study],['list',n-r-log-study],['log',log]];
}
function annualSeconds(year){
  return s.sessions.filter(x=>x.date?.startsWith(String(year)+'-')).reduce((v,x)=>v+x.seconds,0);
}
function central2027(){
  const d=dayPlan(), lesson=nextLesson(),run=activePractice(),items=run?run.items.filter(i=>!i.result):practiceQueue(),first=items[0];
  const list={
    review:[run?'Retomar prática':first?'Praticar '+first.title:'Escolher um conceito',first?first.reason:'Sua fila está em dia. Explore o domínio. ',first?"startPractice(practiceQueue())":"go('Domínio')"],
    lesson:[lesson?lesson.title:'Escolher material',lesson?lesson.book+' · '+lesson.mark:'Cadastre ou desbloqueie uma etapa da trilha.',lesson?'openLesson('+JSON.stringify(lesson.id)+')':"go('Biblioteca')"],
    list:['Resolver exercícios',lesson?'Use a lista de '+lesson.subject+' vinculada a '+lesson.book+'.':'Escolha uma lista no seu material.',"go('Lista mista')"],
    log:['Registrar e corrigir','Anote o tempo e os acertos da sessão. Para simulados, use Correção.',"go('Registrar estudo')"]
  };
  const blocks=allocations(d.minutes), n=blocks.filter(([k])=>d.done.includes(k)).length;
  const board=blocks.map(([k,t])=>{const [title,why,open]=list[k],done=d.done.includes(k),later=d.later.includes(k);
    return '<article class="agenda-row '+(done||later?'quiet':'')+'"><div class="agenda-time">'+t+'<small>min</small></div><div class="agenda-copy"><strong>'+esc(title)+'</strong><p>'+esc(why)+'</p></div><div class="agenda-actions">'+(done||later?tags(done?'Concluído':'Reagendado')+button('Reabrir',"changeDay('"+k+"','undo')"):button('Abrir',open,true)+button('Concluir',"changeDay('"+k+"','done')")+button('Adiar',"changeDay('"+k+"','later')"))+'</div></article>';}).join('');
  const tasks=s.tasks.filter(x=>x.date===today()||x.planOrigin&&!x.done&&x.date<today());
  return '<section class="year-hero"><div><small>'+esc(new Date(today()+'T12:00:00').toLocaleDateString('pt-BR',{weekday:'long',day:'numeric',month:'long'}))+'</small><h2>Seu estudo de hoje</h2><p>FUVEST · ENEM · ITA</p></div><div class="hero-stat">'+n+' / '+blocks.length+'<small>blocos concluídos</small></div></section>'+
    panel('Roteiro do dia',box('budgetDay',field('Tempo disponível hoje (min)','<input required name="minutes" type="number" min="0" max="1440" value="'+d.minutes+'">'),'Ajustar roteiro')+box('chooseDayLesson',field('Material do dia','<select name="lesson"><option value="">Escolha automática</option>'+s.annual.lessons.filter(l=>l.status!=='Concluído'&&(!l.prereq||s.annual.lessons.find(p=>p.id===l.prereq)?.status==='Concluído')).map(l=>'<option value="'+l.id+'" '+(d.lesson===l.id?'selected':'')+'>'+esc(l.subject+' · '+l.title)+'</option>').join('')+'</select>'),'Trocar material')+(board||msg('Dia livre. Ajuste os minutos acima se quiser estudar.')))+
    '<div class="year-pair">'+panel('Seu ponto de retomada',lesson?'<h3>'+esc(lesson.title)+'</h3><p>'+esc(lesson.book+' · '+lesson.mark)+'</p>'+button('Abrir material','openLesson('+JSON.stringify(lesson.id)+')'):gotoPage('Abrir biblioteca','Biblioteca'))+
    panel('Semana em curso','<p>'+esc(s.annual.intentions[monday(today())]||'Defina uma decisão para orientar seus próximos blocos.')+'</p>'+gotoPage('Ver balanço','Balanço'))+'</div>'+
    (tasks.length?panel('Tarefas e blocos reagendados',tasks.map(t=>taskRow(t)+(t.planOrigin&&!t.done?button('Retomar bloco',t.block==='lesson'&&s.annual.lessons.some(l=>l.id===t.lessonId)?'openLesson('+JSON.stringify(t.lessonId)+')':'go('+JSON.stringify(({review:'Prática',list:'Lista mista',log:'Registrar estudo'})[t.block]||'Biblioteca')+')'):'' )).join('')):'')+
    (dayWeekly().length?panel('Cronograma de hoje',dayWeekly().map(w=>'<p><strong>'+esc(w.subject)+'</strong> · '+esc(w.name)+'</p>').join('')):'')+
    '<details class="panel"><summary>Perfil acadêmico e atividade</summary>'+homeProfile(totals())+dashboardActivity()+insights()+examMini()+'</details>';
}
function lessonOptions(id,omit=''){
  return '<option value="">Nenhum</option>'+s.annual.lessons.filter(l=>l.id!==omit).map(l=>'<option value="'+l.id+'" '+(id===l.id?'selected':'')+'>'+esc(l.subject+' · '+l.title)+'</option>').join('');
}
function lessonForm(l={}){
  return box('lessonForm',textField('Título do módulo','title',l.title,true)+textField('Livro ou curso','book',l.book,true)+selectField('Matéria','subject',subjects,l.subject)+selectField('Vestibular prioritário','bank',banks,l.bank||'Geral')+
    textField('Retomar na página, aula ou minuto','mark',l.mark)+textField('Link do material (opcional)','url',l.url)+field('Pré-requisito','<select name="prereq">'+lessonOptions(l.prereq,l.id)+'</select>')+
    selectField('Andamento','status',lessonStates,l.status)+areaField('Anotação ou lista de exercícios','note',l.note),'Salvar módulo');
}
function libraryRows(){
  const rows=s.annual.lessons.filter(l=>(librarySubject==='Todas'||l.subject===librarySubject)&&mnNorm([l.title,l.book,l.mark,l.note].join(' ')).includes(mnNorm(libraryText)));
  return rows.map(l=>'<article class="catalog-item"><small>'+esc(l.subject)+' · '+esc(l.bank)+'</small><h3>'+esc(l.title)+'</h3><p>'+esc(l.book)+'<br>'+esc(l.mark)+'</p>'+tags(l.status)+button('Abrir módulo','openLesson('+JSON.stringify(l.id)+')')+'</article>').join('')||msg('Nenhum módulo para este filtro.');
}
function libraryPage(){
  const l=s.annual.lessons.find(x=>x.id===lessonId);
  if(l || lessonId==='new'){
    const parent=l&&s.annual.lessons.find(x=>x.id===l.prereq);
    return button('Voltar à biblioteca',"openLesson('')")+panel(l?l.title:'Novo módulo',(l?'<p>'+esc(l.book)+' · '+esc(l.mark)+'</p>':'')+(parent?'<p>Pré-requisito: '+esc(parent.title)+' · '+esc(parent.status)+'</p>':'')+
    (l&&safeLink(l.url)?'<p><a class="origin-link" rel="noopener noreferrer" target="_blank" href="'+esc(safeLink(l.url))+'">Abrir na origem ↗</a></p>':'')+lessonForm(l));
  }
  return panel('Trilhas e materiais','<div class="year-tools">'+selectField('Matéria','libSubject',['Todas',...subjects],librarySubject)+field('Buscar','<input id="libSearch" value="'+esc(libraryText)+'" placeholder="Título, livro ou página">')+button('Adicionar módulo',"openLesson('new')",true)+'</div><div id="libraryRows" class="catalog">'+libraryRows()+'</div>')+
    '<details class="panel"><summary>Cadastrar módulos em lote</summary>'+msg('Uma linha por módulo: matéria | curso ou livro | título | página ou código. Exemplo: Física | Lições de Física | MRU | A02.')+box('bulkForm',areaField('Módulos','lines','',true),'Adicionar à biblioteca')+'</details>';
}
function saveLesson(d){
  if(!d.title||!d.book||d.url&&!safeLink(d.url))return alert('Confira título, material e link HTTP ou HTTPS.');
  let parent=d.prereq,seen=new Set([lessonId]);while(parent){if(seen.has(parent))return alert('Este pré-requisito criaria um ciclo.');seen.add(parent);parent=s.annual.lessons.find(x=>x.id===parent)?.prereq;}
  const l=s.annual.lessons.find(x=>x.id===lessonId);
  if(l)Object.assign(l,d,{updated:new Date().toISOString()});
  else {lessonId=uid();s.annual.lessons.push({...d,id:lessonId,updated:new Date().toISOString()});}
  change();
}
function importLessons(lines){
  const parsed=lines.split(/\r?\n/).filter(l=>l.trim()).map(l=>l.split('|').map(t=>t.trim()));
  const bad=parsed.findIndex(r=>r.length!==4||!subjects.includes(r[0])||!r[1]||!r[2]);
  if(!parsed.length||bad>=0)return alert('Confira os quatro campos e a matéria da linha '+(bad+1)+'.');
  const existing=new Set(s.annual.lessons.map(x=>[x.subject,x.book,x.title,x.mark].join('|')));
  for(const row of parsed){if(existing.has(row.join('|')))continue;existing.add(row.join('|'));const [subject,book,title,mark]=row;s.annual.lessons.push({id:uid(),subject,book,title,mark,status:'A iniciar',url:'',prereq:'',note:'',bank:'Geral',updated:''});}change();
}
let correctionNumber=0;
function openCorrection(id){selectedExam=id;correctionNumber=0;go('Correção');}
function examPicker(){
  return '<label>Prova<select id="correctionExam">'+[...s.exams].sort(dateOrder).reverse().map(e=>'<option value="'+e.id+'" '+(e.id===selectedExam?'selected':'')+'>'+esc(e.exam+' · '+e.name+' · '+e.date)+'</option>').join('')+'</select></label>';
}
function correctionPage(){
  if(!s.exams.length)return panel('Corrigir um simulado',msg('Cadastre o simulado e seu placar em Vestibulares. Depois, indique aqui as questões que quer acompanhar.')+gotoPage('Cadastrar simulado','Vestibulares',true));
  const exam=s.exams.find(e=>e.id===selectedExam)||[...s.exams].sort(dateOrder).at(-1);selectedExam=exam.id;
  const marks=s.annual.marks.filter(m=>m.examId===exam.id).sort((a,b)=>a.number-b.number),m=marks.find(x=>x.number===correctionNumber)||{};
  let next=1;while(marks.some(x=>x.number===next))next++;
  const correct=marks.filter(m=>m.verdict!==confidence[3]).length;
  const list=marks.map(x=>'<div class="year-line"><div><strong>Q'+x.number+' · '+esc(x.topic)+'</strong><small>'+esc(x.verdict)+' · '+esc(x.subject)+'</small></div>'+button('Editar',"editMark("+x.number+")")+'</div>').join('');
  return panel('Correção por questão','<div class="year-tools">'+examPicker()+gotoPage('Abrir vestibulares','Vestibulares')+'</div><p>Placar registrado: '+scoreText(exam)+'. Questões detalhadas: '+correct+' acertos em '+marks.length+'.</p>'+
    msg('A classificação detalha o placar já registrado. Chutes, dúvidas e erros entram na prática. Use a numeração impressa no caderno.')+
    box('markForm',field('Número da questão','<input name="number" type="number" min="1" max="9999" value="'+(m.number||next)+'" '+(m.id?'readonly':'')+' required>')+
      selectField('Resultado','verdict',confidence,m.verdict||confidence[3])+selectField('Matéria','subject',subjects,m.subject)+textField('Tópico','topic',m.topic,true)+
      textField('Questão original ou referência','question',m.question)+field('Material para retomar','<select name="material">'+lessonOptions(m.material)+'</select>')+
      areaField('Correção ou passo decisivo','fix',m.fix)+areaField('Questão diferente para o reteste (enunciado ou referência)','transfer',m.transfer)+areaField('Resposta ou referência da questão diferente','answer',m.answer),m.id?'Atualizar questão':'Salvar questão')+
      (m.id?button('Cancelar edição','editMark(0)')+button('Excluir detalhamento','deleteMark('+JSON.stringify(m.id)+')'):''))+'<details class="panel"><summary>Classificar várias questões de uma vez</summary>'+msg('Use uma matéria e um tópico por lote. Informe números ou intervalos com vírgula, como 1, 4, 8-12.')+box('batchMarks',selectField('Matéria','subject',subjects,'Matemática')+textField('Tópico em comum','topic','',true)+confidence.map((v,i)=>textField(v,'g'+i)).join(''),'Salvar lote')+'</details>'+panel('Questões detalhadas',list||msg('Comece por uma questão em que teve dúvida.'));
}
function editMark(n){correctionNumber=n;render();$('markForm')?.scrollIntoView({block:'start'});}
function saveMark(d,finish=true){
  const exam=s.exams.find(x=>x.id===selectedExam),number=Number(d.number);
  if(!exam||!d.topic||!Number.isInteger(number)||number<1||number>9999)return alert('Confira a prova, o número e o tópico.');
  if(Boolean(d.transfer)!==Boolean(d.answer))return alert('Preencha a questão de transferência e sua referência de correção juntas.');
  const same=s.annual.marks.filter(m=>m.examId===exam.id),old=same.find(m=>m.number===number);
  if(old&&!correctionNumber)return alert('Esta questão já existe. Use Editar na lista.');
  const others=same.filter(m=>m!==old),isRight=d.verdict!==confidence[3];
  const right=others.filter(m=>m.verdict!==confidence[3]).length+Number(isRight);
  if(exam.total && (right>exam.correct || others.length+1-right>exam.total-exam.correct))return alert('O detalhamento ultrapassa o placar desta prova. Confira o resultado ou atualize o placar em Vestibulares.');
  const m={...d,number,id:old?.id||uid(),examId:exam.id,date:old?.date||today(),errorId:old?.errorId||''};
  let error=s.errors.find(e=>e.id===m.errorId);
  if(d.verdict!==confidence[0]){
    const material=s.annual.lessons.find(l=>l.id===d.material);
    const changed=!old||['topic','question','transfer','answer','fix','verdict','subject','material'].some(k=>old[k]!==d[k]);
    if(!error){error={id:uid(),date:today(),done:false};s.errors.push(error);m.errorId=error.id;}
    Object.assign(error,{subject:d.subject,kind:error.kind||'Outro',topic:d.topic,description:'Q'+number+' · '+d.verdict,practiceQuestion:d.question||'Refaça a questão '+number+' de '+exam.name+'.',fix:d.fix,examId:exam.id,
      transfer:d.transfer,transferGuide:d.answer,materialId:d.material,materialName:material?material.book+' · '+material.mark:'',markId:m.id});
    if(changed){error.done=false;error.practiceConfirm=false;error.practiceNext=null;}
  }else if(error){error.done=true;error.practiceConfirm=false;error.practiceNext=null;error.description='Q'+number+' · '+d.verdict;}
  if(old)Object.assign(old,m);else s.annual.marks.push(m);
  correctionNumber=0;if(finish)change();return true;
}
function writingPage(){
  const w=s.annual.writing.find(w=>w.id===writingId);
  if(w){
    const last=w.versions.at(-1);
    return button('Voltar aos textos',"openWriting('')")+panel(w.title,'<p>'+esc(w.kind+' · '+w.subject)+'</p><p class="wrap">'+esc(w.prompt)+'</p>'+
      [...w.versions].reverse().map((v,i)=>'<details '+(!i?'open':'')+'><summary>Versão '+(w.versions.length-i)+' · '+dateLabel(v.date)+'</summary><p class="wrap">'+esc(v.text)+'</p><small>'+esc(v.criterion)+'</small><p class="wrap">'+esc(v.feedback)+'</p></details>').join(''))+
      panel('Registrar nova versão',box('revisionForm',areaField('Reescrita ou nova explicação','text','',true)+textField('Critério observado','criterion',last.criterion)+areaField('Devolutiva ou autoavaliação','feedback'),'Guardar versão'));
  }
  return panel('Caderno de escrita',s.annual.writing.length?[...s.annual.writing].reverse().map(w=>'<div class="year-line"><div><strong>'+esc(w.title)+'</strong><small>'+esc(w.kind)+' · '+w.versions.length+' versão(ões)</small></div>'+button('Ler e reescrever','openWriting('+JSON.stringify(w.id)+')')+'</div>').join(''):msg('Guarde a primeira tentativa para comparar com a reescrita, inclusive nas explicações Feynman.'))+
    panel('Primeira tentativa',box('writingForm',textField('Título','title','',true)+selectField('Tipo','kind',['Discursiva','Redação','Feynman'],'Discursiva')+selectField('Matéria','subject',subjects,'Português')+areaField('Enunciado ou conceito','prompt','',true)+areaField('Primeira versão','text','',true)+textField('Critério observado','criterion')+areaField('Devolutiva, referência ou passo faltante','feedback'),'Guardar texto'));
}
function openWriting(id){writingId=id;go('Escrita');}
function monday(day){return dateShift(day,-((new Date(day+'T12:00:00').getDay()+6)%7));}
function weekData(start){
  const end=dateShift(start,6), inside=d=>d>=start&&d<=end;
  const attempts=s.practiceRuns.flatMap(r=>r.items).filter(i=>inside(i.date)&&['again','good'].includes(i.result));
  const sessions=s.sessions.filter(x=>inside(x.date)),marks=s.annual.marks.filter(m=>inside(m.date));
  const rows=subjects.map(subject=>{
    const records=attempts.filter(i=>i.subject===subject),classed=marks.filter(m=>m.subject===subject);
    const first=records.filter(i=>i.kind==='error'&&!i.transferTest),transfer=records.filter(i=>i.transferTest);
    return {subject, original:first.length, recovered:first.filter(i=>i.result==='good').length, transfer:transfer.length, applied:transfer.filter(i=>i.result==='good').length, again:records.filter(i=>i.result==='again').length, uncertain:classed.filter(m=>[confidence[1],confidence[2]].includes(m.verdict)).length, marks:classed.length,attempts:records.length};
  }).filter(x=>x.marks||x.attempts);
  return {start,end,rows,minutes:Math.round(sessions.reduce((a,x)=>a+x.seconds,0)/60),questions:sessions.reduce((a,x)=>a+x.total,0),attempts:attempts.length};
}
function weeklyPage(){
  const w=weekData(dateShift(monday(today()),weekOffset*7));
  const hardest=[...w.rows].filter(r=>r.again||r.uncertain).sort((a,b)=>(b.again+b.uncertain)-(a.again+a.uncertain))[0];
  return panel('Balanço da semana','<div class="year-tools">'+button('Semana anterior','weekOffset--;render()')+'<strong>'+dateLabel(w.start)+' – '+dateLabel(w.end)+'</strong>'+(weekOffset<0?button('Semana seguinte','weekOffset++;render()'):'')+'</div>'+
    '<div class="grid">'+metric('Estudo registrado',time(w.minutes*60))+metric('Questões em sessões',w.questions)+metric('Tentativas de prática',w.attempts)+'</div>'+
    (w.rows.length?'<div class="scroll"><table><thead><tr><th>Matéria</th><th>Originais refeitas com sucesso</th><th>Aplicação em questão diferente</th><th>Retomar</th><th>Acertos com dúvida ou chute</th></tr></thead><tbody>'+w.rows.map(r=>'<tr><td>'+r.subject+'</td><td>'+r.recovered+' de '+r.original+'</td><td>'+r.applied+' de '+r.transfer+'</td><td>'+r.again+'</td><td>'+r.uncertain+' de '+r.marks+' detalhadas</td></tr>').join('')+'</tbody></table></div>':msg('Nenhuma tentativa ou questão detalhada nesta semana.')))+
    panel('Decisão da semana',msg(hardest?'Sugestão: reserve um bloco de '+hardest.subject+' para conferir os itens que exigiram retomada ou tiveram acerto incerto.':'Escolha uma ação que você consiga verificar no próximo balanço.')+
    box('intentForm',areaField('O que você vai fazer?','intent',s.annual.intentions[w.start]||''),'Guardar decisão'))+
    panel('Ano de 2027',msg(time(annualSeconds(2027))+' de '+s.annual.hours.toLocaleString('pt-BR')+' horas planejadas.')+bar(100*annualSeconds(2027)/(3600*s.annual.hours))+button('Exportar balanço anual','exportAnnual()'));
}
function exportAnnual(){
  const weeks=[];for(let d=monday('2027-01-01');d<='2027-12-31';d=dateShift(d,7)){
    const w=weekData(d); weeks.push({...w,decision:s.annual.intentions[d]||''});
  }
  exportText('KOSMOS-balanco-2027.json',JSON.stringify({ano:2027,horasPlanejadas:s.annual.hours,segundosEm2027:annualSeconds(2027),semanas:weeks,observacao:'As semanas de fronteira incluem os dias adjacentes. O total anual usa apenas 2027.'},null,2),'application/json');
}
function annualPlanning(){
  const perWeek=s.annual.budgets.reduce((a,b)=>a+b,0),targetMinutes=Math.round(s.annual.hours*60/(365/7));
  return seasonPlan()+panel('Disponibilidade para 2027','<p>Semana planejada: <strong>'+time(perWeek*60)+'</strong>. Para a meta anual, a média é '+time(targetMinutes*60)+' por semana.</p>'+msg('Minutos disponíveis por dia da semana. Zero reserva um dia livre. Você pode ajustar um dia específico na Central.')+
    box('weekBudget',weekdays.map((label,i)=>field(label,'<input name="d'+i+'" type="number" min="0" max="1440" required value="'+s.annual.budgets[i]+'">')).join('')+
    field('Meta anual (horas)','<input name="hours" type="number" min="1" max="8760" required value="'+s.annual.hours+'">'),'Salvar disponibilidade'));
}
function exportCards(){
  const chosen=s.concepts.filter(c=>mnSelected.has(c.id));if(!chosen.length)return alert('Selecione os conceitos para exportar.');
  const clean=v=>String(v).replace(/[\r\n\t]+/g,' ').trim();
  const eligible=chosen.filter(c=>c.practiceGuide||practiceExamples.some(e=>e[0]===c.subject&&mnNorm(e[1])===mnNorm(c.topic)&&mnNorm(e[2])===mnNorm(c.name)));
  if(!eligible.length)return alert('Guarde uma pergunta e uma resposta em Domínio antes de exportar.');
  exportText('KOSMOS-Anki.tsv','#separator:Tab\n#html:false\n#tags column:3\n'+eligible.map(c=>[...conceptMaterial(c),['KOSMOS',mnTag(c.subject),mnTag(c.topic)].join(' ')].map(clean).join('\t')).join('\n'));
  if(eligible.length<chosen.length)alert('Exportados '+eligible.length+' de '+chosen.length+' conceitos. Os demais precisam de uma resposta de referência.');
}
function bindAnnual(){
  onForm('chooseDayLesson',d=>{const plan=dayPlan();plan.lesson=d.lesson;s.annual.days[today()]=plan;change();});
  onForm('budgetDay',d=>{const plan=dayPlan();plan.minutes=Number(d.minutes);s.annual.days[today()]=plan;change();});
  onForm('weekBudget',d=>{s.annual.budgets=weekdays.map((_,i)=>Number(d['d'+i]));s.annual.hours=Number(d.hours);change();});
  onForm('batchMarks',d=>saveMarkBatch(d));
  onForm('lessonForm',saveLesson);onForm('bulkForm',d=>importLessons(d.lines));onForm('markForm',saveMark);
  onForm('writingForm',d=>{if(!d.text||!d.title||!d.prompt)return alert('Preencha título, enunciado e texto.');writingId=uid();s.annual.writing.push({id:writingId,title:d.title,subject:d.subject,kind:d.kind,prompt:d.prompt,versions:[{date:today(),text:d.text,criterion:d.criterion,feedback:d.feedback}]});change();});
  onForm('revisionForm',d=>{if(!d.text)return alert('Escreva sua nova versão.');s.annual.writing.find(w=>w.id===writingId).versions.push({...d,date:today()});change();});
  onForm('intentForm',d=>{s.annual.intentions[dateShift(monday(today()),weekOffset*7)]=d.intent;change();});
  writingDraft('writingForm','new');writingDraft('revisionForm','writing-'+writingId);
  const lib=$('libSearch');
  if(lib){lib.oninput=()=>{libraryText=lib.value;$('libraryRows').innerHTML=libraryRows();};const select=lib.closest('.year-tools').querySelector('select');select.onchange=()=>{librarySubject=select.value;$('libraryRows').innerHTML=libraryRows();};}
  if($('correctionExam'))$('correctionExam').onchange=e=>openCorrection(e.target.value);
}
function snapshotPanel(){
  if(location.protocol==='file:')return panel('Cópias datadas',msg('Ao iniciar pelo app.py, o KOSMOS também guarda cópias diárias no disco. Neste modo, use a exportação JSON acima.'));
  return panel('Cópias diárias no disco',msg('O servidor guarda até 30 cópias, uma por dia com gravação. Baixe o JSON de uma data e use Restaurar arquivo JSON acima para recuperar aquele estado.')+
    button('Consultar cópias','showSnapshots()')+'<div id="snapshotList" aria-live="polite"></div>');
}
async function showSnapshots(){
  const target=$('snapshotList');if(!target)return;
  try{const r=await fetch('/api/backups',{cache:'no-store'});if(!r.ok)throw Error();const days=await r.json();
    target.innerHTML=days.filter(localDate).map(d=>'<p><a download="KOSMOS-'+d+'.json" href="/api/backups/'+d+'">'+dateLabel(d)+' · '+d+'</a></p>').join('')||msg('A primeira cópia aparece após uma gravação.');
  }catch{target.textContent='Não foi possível consultar as cópias do servidor.';}
}
const phases2027=[
 ['Janeiro e fevereiro','Fundamentos','Retomar a base de Matemática e iniciar blocos de Física e Química.'],
 ['Março e abril','Diagnóstico','Corrigir simulados e escrever as primeiras soluções discursivas.'],
 ['Maio e junho','Retenção','Alternar listas mistas, explicações Feynman e questões de transferência.'],
 ['Julho e agosto','Recalibração','Rever a cobertura e aprofundar tópicos com evidências de aplicação.'],
 ['Setembro e outubro','Desempenho em prova','Treinar tempo, estratégia de prova e reescrita com critérios.'],
 ['Novembro e dezembro','Revisão e fechamento','Retomar erros recorrentes e ajustar as prioridades às provas.']
];
function seasonPlan(){
  const now=today(),current=now.slice(0,4)==='2027'?Math.floor((Number(now.slice(5,7))-1)/2):-1;
  return '<details class="panel"><summary>Roteiro anual · seis bimestres</summary>'+phases2027.map(([months,name,desc],i)=>'<div class="year-line"><div><small>'+months+(current===i?' · agora':'')+'</small><strong>'+esc(name)+'</strong><p>'+esc(s.annual.phaseNotes?.[i]||desc)+'</p></div>'+button('Ajustar','editPhase('+i+')')+'</div>').join('')+'</details>';
}
function editPhase(i){
  const value=prompt('Foco para '+phases2027[i][0],s.annual.phaseNotes?.[i]||phases2027[i][2]);if(value===null)return;
  s.annual.phaseNotes??={};s.annual.phaseNotes[i]=value.trim();change();
}
function smartList(){
  const lesson=nextLesson(), filters=subject=>lesson&&lesson.subject===subject;
  const marks=[...s.annual.marks].sort((a,b)=>{
    const risk=m=>Number(m.verdict!==confidence[0])*3+Number(filters(m.subject));
    const rank=m=>banks.indexOf(s.exams.find(e=>e.id===m.examId)?.exam??'Geral');
    return risk(b)-risk(a)||rank(a)-rank(b)||b.date.localeCompare(a.date);
  });
  const next=marks.filter(m=>{const err=s.errors.find(e=>e.id===m.errorId);return !err||(!err.done&&(!err.practiceNext||err.practiceNext<=today()));}).slice(0,3);
  return panel('Lista de exercícios',next.map(m=>{const e=s.exams.find(e=>e.id===m.examId),err=s.errors.find(e=>e.id===m.errorId);return '<div class="year-line"><div><small>'+esc(e?.name||'Prova')+' · Q'+m.number+' · '+esc(m.verdict)+'</small><strong>'+esc(m.topic)+'</strong><p>'+esc((err?.practiceConfirm&&err.transfer)||m.question||'Consulte a questão no caderno da prova.')+'</p></div>'+(err?button('Praticar','startPractice([makePracticeItem("error",s.errors.find(e=>e.id==='+JSON.stringify(err.id)+'),"Lista de exercícios")])'):button('Ver classificação','openCorrection('+JSON.stringify(m.examId)+');editMark('+m.number+')'))+'</div>';}).join('')+
    (lesson?'<div class="year-line"><div><small>Material da trilha</small><strong>'+esc(lesson.book)+'</strong><p>'+esc(lesson.note||lesson.mark)+'</p></div>'+button('Abrir módulo','openLesson('+JSON.stringify(lesson.id)+')')+'</div>':'')+
    (!next.length?msg('Detalhe questões em Correção para gerar a parte personalizada da lista.'):'')+gotoPage('Registrar exercícios feitos','Registrar estudo'));
}
function deleteMark(id){
  if(!confirm('Excluir este detalhamento e retirar o item vinculado do caderno de erros? As tentativas históricas continuarão no balanço.'))return;
  const m=s.annual.marks.find(m=>m.id===id);if(!m)return;
  s.errors=s.errors.filter(e=>e.id!==m.errorId);s.annual.marks=s.annual.marks.filter(r=>r!==m);correctionNumber=0;change();
}
function saveMarkBatch(d){
  const exam=s.exams.find(e=>e.id===selectedExam);if(!exam||!d.topic)return alert('Informe a prova e o tópico.');
  const existing=s.annual.marks.filter(m=>m.examId===exam.id);
  const seen=new Set(existing.map(m=>m.number)),add=[];
  for(const [index,verdict] of confidence.entries()){
    const value=d['g'+index]?.trim();if(!value)continue;
    for(const part of value.split(',')){
      const range=part.trim().match(/^(\d{1,4})(?:\s*-\s*(\d{1,4}))?$/);
      if(!range)return alert('Intervalo inválido: '+part);
      const start=Number(range[1]),end=Number(range[2]||start);
      if(start<1||end<start||end-start>500)return alert('Confira o intervalo '+part+'.');
      for(let n=start;n<=end;n++){
        if(seen.has(n))return alert('A questão '+n+' já aparece na prova ou no lote.');
        seen.add(n);add.push({number:n,verdict,subject:d.subject,topic:d.topic,question:'',fix:'',transfer:'',answer:'',material:''});
      }
    }
  }
  if(!add.length)return alert('Informe pelo menos um número.');
  const total=[...existing,...add],right=total.filter(m=>m.verdict!==confidence[3]).length;
  if(right>exam.correct||total.length-right>exam.total-exam.correct)return alert('O lote ultrapassa o placar da prova. Confira números e resultados.');
  for(const m of add)saveMark(m,false);
  change();
}
function writingDraft(formId,key){
  const form=$(formId);if(!form)return;
  const storageKey='kosmos-draft-'+key;
  let saved;
  try{saved=JSON.parse(localStorage.getItem(storageKey)||'null');}catch{}
  if(saved)for(const el of form.elements){if(el.name&&typeof saved[el.name]==='string')el.value=saved[el.name];}
  const status=document.createElement('small');status.setAttribute('role','status');form.appendChild(status);
  if(saved)status.textContent='Rascunho recuperado neste navegador.';
  form.oninput=()=>{try{localStorage.setItem(storageKey,JSON.stringify(Object.fromEntries(new FormData(form))));status.textContent='Rascunho salvo neste navegador.';}catch{status.textContent='O navegador não conseguiu salvar o rascunho.';}};
  const submit=form.onsubmit;form.onsubmit=e=>{submit(e);if(!form.isConnected){try{localStorage.removeItem(storageKey);}catch{}}};
}
