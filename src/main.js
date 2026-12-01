import "./styles/variables.css";
import "./styles/global.css";
import "./styles/layout.css";
import "./styles/components.css";
import "./styles/responsive.css";
import "./styles/quiz.css";
import bank from "./data/question-bank.json";
import { openDatabase, getAllRecords, putRecord, getCounts } from "./db/indexeddb.js";

const $ = (s, root=document) => root.querySelector(s);
const esc = (v="") => String(v).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const allQuestions = bank.subjects.flatMap(s => s.questions.map(q => ({...q,subject_id:s.id})));
const shuffle=a=>{const r=[...a];for(let i=r.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[r[i],r[j]]=[r[j],r[i]];}return r;};
let page="home", activeQuiz=null, dark=localStorage.getItem("quiz-theme")==="dark";

async function seedBank(){
  const existing=await getAllRecords("subjects");
  const known=new Set(existing.map(x=>x.id));
  for(const s of bank.subjects){
    if(!known.has(s.id)) await putRecord("subjects",{id:s.id,title:s.title,description:s.description,created_at:new Date().toISOString()});
  }
  const old=await getAllRecords("questions");
  const ids=new Set(old.map(q=>q.id));
  for(const q of allQuestions) if(!ids.has(q.id)) await putRecord("questions",q);
}
async function data(){
  const [subjects,questions,attempts,sessions,progress,favorites]=await Promise.all(["subjects","questions","attempts","test_sessions","user_question_progress","favorites"].map(getAllRecords));
  return {subjects,questions,attempts,sessions,progress,favorites};
}
function readinessStats(questions, attempts){
  const latest = new Map();
  for(const a of [...attempts].sort((x,y)=>String(x.created_at).localeCompare(String(y.created_at)))) latest.set(a.question_id,a);
  const seen = latest.size;
  const mastered = [...latest.values()].filter(a=>a.is_correct).length;
  const coverage = questions.length ? seen/questions.length : 0;
  const accuracy = seen ? mastered/seen : 0;
  return {seen,mastered,coverage,accuracy,readiness:Math.round(coverage*accuracy*100)};
}
function shell(content){
 const nav=[['home','⌂','Басты бет'],['subjects','▤','Пәндер'],['mistakes','!','Қателер'],['statistics','▥','Статистика'],['profile','◯','Профиль']];
 return `<div class="app-shell ${dark?'dark':''}"><aside class="sidebar"><a class="brand" href="#" data-page="home"><span class="brand-mark">Q</span><span>QUIZ</span></a><p class="nav-caption">МӘЗІР</p><nav class="side-nav">${nav.map(([id,ic,t])=>`<button class="nav-item ${page===id?'active':''}" data-page="${id}"><span class="nav-icon">${ic}</span>${t}</button>`).join('')}</nav><div class="sidebar-bottom"><span class="status-dot"></span> Офлайн дайын</div></aside><main class="main-area"><header class="topbar"><div class="mobile-brand"><span class="brand-mark">Q</span> QUIZ</div><div class="breadcrumb">QUIZ <span>/</span> ${nav.find(x=>x[0]===page)?.[2]||'Тест'}</div><button class="theme-toggle" id="theme">${dark?'☼':'☾'}</button></header><div class="page-content">${content}</div><footer class="app-footer">QUIZ PWA <span>•</span> Офлайн оқу режимі</footer></main><nav class="mobile-nav">${nav.map(([id,ic,t])=>`<button class="nav-item ${page===id?'active':''}" data-page="${id}"><span class="nav-icon">${ic}</span><span>${t}</span></button>`).join('')}</nav></div>`;
}
function bind(){
 document.querySelectorAll('[data-page]').forEach(b=>b.addEventListener('click',e=>{e.preventDefault();page=b.dataset.page;activeQuiz=null;render();}));
 $('#theme')?.addEventListener('click',()=>{dark=!dark;localStorage.setItem('quiz-theme',dark?'dark':'light');render();});
}
async function render(){
 document.documentElement.classList.toggle('dark',dark);document.querySelector('meta[name="theme-color"]')?.setAttribute('content',dark?'#111722':'#f5f7fb');
 const d=await data(); const app=$('#app');
 if(activeQuiz){app.innerHTML=shell(quizMarkup(activeQuiz));bind();bindQuiz();return;}
 let content='';
 if(page==='home'){
  const overall=readinessStats(d.questions,d.attempts), totalAttempts=d.attempts.length;
  content=`<section class="welcome"><div><p class="eyebrow">СЕНІҢ ДАЙЫНДЫҒЫҢ</p><h1>Дайындықты жүйелі түрде жалғастыр.</h1><p class="muted">Әр жауап сақталады. Қателеріңді қайтала, әлсіз тақырыптарды анықта және емтиханға біртіндеп дайындал.</p></div><div class="welcome-mark">Q</div></section><section class="section-heading"><div><h2>Оқу көрсеткіштері</h2><p class="muted">Нақты сақталған жауаптар негізінде</p></div></section><div class="stats-grid"><article class="stat-card"><span class="stat-label">Жалпы дайындық</span><strong>${overall.readiness}%</strong><span class="stat-note">Қамту × соңғы жауап дәлдігі</span></article><article class="stat-card"><span class="stat-label">Өткен бірегей сұрақ</span><strong>${overall.seen}</strong><span class="stat-note">Барлығы ${d.questions.length} сұрақ</span></article><article class="stat-card"><span class="stat-label">Жалпы әрекет</span><strong>${totalAttempts}</strong><span class="stat-note">Барлық сақталған жауаптар</span></article></div><section class="section-heading"><div><h2>Пәндерің</h2><p class="muted">Пәнді таңдап, дайындықты жалғастыр</p></div></section><div class="subject-grid">${d.subjects.map(s=>{const qs=d.questions.filter(q=>q.subject_id===s.id);const st=readinessStats(qs,d.attempts.filter(a=>qs.some(q=>q.id===a.question_id)));return `<article class="subject-card"><div class="subject-symbol">▤</div><h3>${esc(s.title)}</h3><p>${esc(s.description||'')}</p><div class="subject-progress"><div class="subject-progress-head"><span>${st.seen}/${qs.length} сұрақ</span><strong>${st.readiness}%</strong></div><div class="subject-progress-track"><span style="width:${st.readiness}%"></span></div></div><button class="primary-button" data-start-subject="${s.id}">Тестті бастау <span aria-hidden="true">→</span></button></article>`}).join('')}</div>`;
 }else if(page==='subjects'){
  content=`<section class="page-intro"><p class="eyebrow">QUIZ / ПӘНДЕР</p><h1>Пәндер</h1><p class="muted">Әр пән үш деңгейге бөлінген. Деңгейді және сұрақ санын таңда.</p></section><div class="subject-grid">${d.subjects.map(s=>{const n=d.questions.filter(q=>q.subject_id===s.id);return `<article class="subject-card"><div class="subject-symbol">▤</div><h3>${esc(s.title)}</h3><p>${esc(s.description||'')}</p><div class="level-row">${[1,2,3].map(l=>`<span>Деңгей ${l}: ${n.filter(q=>q.level===l).length}</span>`).join('')}</div><button class="primary-button" data-start-subject="${s.id}">Тестті бастау →</button></article>`}).join('')}</div>`;
 }else if(page==='mistakes'){
  const map=new Map(d.questions.map(q=>[q.id,q]));const last=new Map();d.attempts.slice().sort((a,b)=>a.created_at<b.created_at?-1:1).forEach(a=>last.set(a.question_id,a));const bad=[...last.values()].filter(a=>!a.is_correct).sort((a,b)=>a.created_at<b.created_at?1:-1);
  content=`<section class="page-intro"><p class="eyebrow">QUIZ / ҚАТЕЛЕР</p><h1>Қателермен жұмыс</h1><p class="muted">Қате жауап берген сұрақтар осы жерде сақталады.</p></section>${bad.length?`<div class="mistake-list">${bad.map(a=>{const q=map.get(a.question_id);return q?`<article class="content-card"><span class="eyebrow">${esc(d.subjects.find(s=>s.id===q.subject_id)?.title||'Пән')} · ${q.level}-деңгей</span><h3>${esc(q.question||'Сұрақ мәтіні файлда бос')}</h3><p class="muted">Сенің жауабың: ${esc(q.options[a.selected_answer]||'—')}</p><p class="correct-answer">Дұрыс жауап: ${esc(q.options[q.correct]||'Анықталмаған')}</p><button class="text-button" data-review="${q.id}">Қайталау</button></article>`:''}).join('')}</div>`:'<section class="content-card empty-state"><h3>Қате жауаптар әзірге жоқ</h3><p class="muted">Тест тапсырғаннан кейін қателер автоматты түрде осында жиналады.</p></section>'}`;
 }else if(page==='statistics'){
  const total=d.attempts.length, ok=d.attempts.filter(a=>a.is_correct).length, percent=total?Math.round(ok/total*100):0;
  content=`<section class="page-intro"><p class="eyebrow">QUIZ / СТАТИСТИКА</p><h1>Оқу статистикасы</h1><p class="muted">Көрсеткіштер нақты сақталған жауаптардан есептеледі.</p></section><div class="stats-grid"><article class="stat-card"><span class="stat-label">Барлық әрекет</span><strong>${total}</strong></article><article class="stat-card"><span class="stat-label">Дұрыс жауап</span><strong>${ok}</strong></article><article class="stat-card"><span class="stat-label">Дәлдік</span><strong>${percent}%</strong></article></div><section class="content-card"><h3>Пәндер бойынша</h3>${d.subjects.map(s=>{const qs=d.questions.filter(q=>q.subject_id===s.id).map(q=>q.id);const a=d.attempts.filter(x=>qs.includes(x.question_id));const good=a.filter(x=>x.is_correct).length;return `<div class="stat-line"><span>${esc(s.title)}</span><strong>${a.length?Math.round(good/a.length*100):0}%</strong><span class="muted">${a.length} әрекет</span></div>`}).join('')}</section>`;
 }else{
  content=`<section class="page-intro"><p class="eyebrow">QUIZ / ПРОФИЛЬ</p><h1>Профиль және баптаулар</h1><p class="muted">Қосымша әзірге құрылғыда офлайн жұмыс істейді.</p></section><section class="content-card"><h3>Деректерді сақтау</h3><p class="muted">Сұрақтар мен жауаптар осы браузердің IndexedDB қоймасында сақталады. Браузер деректерін тазалау прогресті өшіруі мүмкін.</p><button class="primary-button" id="export">JSON резервтік көшірмесін жүктеу</button><p class="muted small-note">Supabase бұл жинақта әлі қосылмаған; бұлттық синхрондау жоқ.</p></section>`;
 }
 app.innerHTML=shell(content);bind();
 document.querySelectorAll('[data-start-subject]').forEach(b=>b.addEventListener('click',()=>openQuizSetup(b.dataset.startSubject)));
 document.querySelectorAll('[data-review]').forEach(b=>b.addEventListener('click',()=>startQuiz(d.questions.find(q=>q.id===b.dataset.review)?.subject_id,b.dataset.review)));
 $('#export')?.addEventListener('click',async()=>{const blob=new Blob([JSON.stringify(await data(),null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='quiz-backup.json';a.click();URL.revokeObjectURL(a.href);});
}
async function openQuizSetup(subjectId){
 const d=await data();
 const subject=d.subjects.find(s=>s.id===subjectId);
 const available=d.questions.filter(q=>q.subject_id===subjectId);
 let selectedLevel=1;
 const overlay=document.createElement('div');
 overlay.className='quiz-modal-backdrop';
 overlay.innerHTML=`<section class="quiz-modal" role="dialog" aria-modal="true" aria-labelledby="setup-title"><button class="modal-close" aria-label="Жабу">×</button><p class="eyebrow">ТЕСТІ БАСТАУ</p><h2 id="setup-title">${esc(subject?.title||'Пән')}</h2><p class="muted modal-description">Деңгейді және тесттегі сұрақ санын таңда.</p><div class="setup-levels">${[1,2,3].map(level=>{const count=available.filter(q=>q.level===level).length;return `<button class="setup-level ${level===1?'active':''}" data-level="${level}" ${count?'':'disabled'}><span>LEVEL 0${level}</span><strong>${count}</strong><small>сұрақ</small></button>`}).join('')}</div><label class="setup-count-label" for="question-count">Сұрақ саны</label><div class="setup-count-wrap"><input id="question-count" type="number" min="1" max="${available.filter(q=>q.level===1).length}" value="10"><span> / <b id="question-max">${available.filter(q=>q.level===1).length}</b></span></div><button class="primary-button setup-start">Тестті бастау <span aria-hidden="true">→</span></button></section>`;
 document.body.append(overlay);
 const countInput=overlay.querySelector('#question-count'), maxLabel=overlay.querySelector('#question-max');
 const close=()=>overlay.remove();
 overlay.querySelector('.modal-close').onclick=close;
 overlay.addEventListener('click',e=>{if(e.target===overlay)close();});
 overlay.querySelectorAll('[data-level]').forEach(button=>button.addEventListener('click',()=>{
   selectedLevel=Number(button.dataset.level);
   overlay.querySelectorAll('[data-level]').forEach(x=>x.classList.toggle('active',x===button));
   const max=available.filter(q=>q.level===selectedLevel).length;
   countInput.max=max;countInput.value=Math.min(Number(countInput.value)||10,max)||1;maxLabel.textContent=max;
 }));
 overlay.querySelector('.setup-start').onclick=()=>{
   const max=available.filter(q=>q.level===selectedLevel).length;
   const amount=Math.max(1,Math.min(max,Number(countInput.value)||10));
   close();startQuiz(subjectId,null,selectedLevel,amount);
 };
}
async function startQuiz(subjectId,onlyId=null,selectedLevel=1,limit=10){
 const d=await data();let qs=d.questions.filter(q=>q.subject_id===subjectId);
 if(onlyId)qs=qs.filter(q=>q.id===onlyId);
 else qs=shuffle(qs.filter(q=>q.level===selectedLevel)).slice(0,Math.max(1,Math.min(qs.length,limit)));
 if(!qs.length){alert('Бұл таңдауда сұрақ жоқ.');return;}
 qs=qs.map(q=>({...q,order:shuffle(q.options.map((_,i)=>i))}));
 activeQuiz={subjectId,questions:qs,index:0,answers:[],startedAt:new Date().toISOString()};render();
}
function quizMarkup(qz){const q=qz.questions[qz.index];const selected=qz.answers[qz.index];return `<section class="quiz-top"><button class="text-button" id="exit">← Пәндерге оралу</button><span class="muted">${qz.index+1} / ${qz.questions.length}</span></section><div class="progress-track"><span style="width:${(qz.index/qz.questions.length)*100}%"></span></div><section class="quiz-card"><p class="eyebrow">${q.level}-ДЕҢГЕЙ</p><h1>${esc(q.question||'Сұрақ мәтіні файлда көрсетілмеген.')}</h1><div class="answer-list">${q.order.map((oi,pos)=>`<button class="answer-option ${selected===oi?'selected':''}" data-answer="${oi}"><span class="option-letter">${String.fromCharCode(65+pos)}</span><span>${esc(q.options[oi])}</span></button>`).join('')}</div><div class="quiz-actions"><button class="primary-button" id="next" ${selected===undefined?'disabled':''}>${qz.index===qz.questions.length-1?'Аяқтау':'Келесі сұрақ →'}</button></div></section>`;}
function bindQuiz(){const qz=activeQuiz,q=qz.questions[qz.index];$('#exit').onclick=()=>{activeQuiz=null;page='subjects';render();};document.querySelectorAll('[data-answer]').forEach(b=>b.onclick=()=>{qz.answers[qz.index]=Number(b.dataset.answer);document.querySelectorAll('[data-answer]').forEach(x=>x.classList.toggle('selected',x===b));$('#next').disabled=false;});$('#next').onclick=async()=>{const selected=qz.answers[qz.index];const ok=q.correct>=0&&selected===q.correct;await putRecord('attempts',{id:crypto.randomUUID(),user_id:'local',question_id:q.id,selected_answer:selected,is_correct:ok,created_at:new Date().toISOString()});if(qz.index<qz.questions.length-1){qz.index++;render();}else{const good=qz.questions.filter((x,i)=>x.correct>=0&&qz.answers[i]===x.correct).length;await putRecord('test_sessions',{id:crypto.randomUUID(),user_id:'local',subject_id:qz.subjectId,mode:'practice',started_at:qz.startedAt,completed_at:new Date().toISOString(),score:good,total:qz.questions.length});activeQuiz=null;page='statistics';render();alert(`Тест аяқталды! Дұрыс жауап: ${good}/${qz.questions.length}`);}};}
// SW регистрируем ДО await: иначе событие load уже прошло и регистрация не срабатывает.
if('serviceWorker'in navigator&&import.meta.env.PROD){const reg=()=>navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(console.error);document.readyState==='complete'?reg():window.addEventListener('load',reg);}
try {
  await openDatabase();
  await seedBank();
  await render();
} catch (error) {
  console.error("QUIZ startup failed:", error);
  const app = document.querySelector("#app");
  if (app) {
    app.innerHTML = `<main style="max-width:620px;margin:10vh auto;padding:24px;font:15px/1.5 system-ui;color:var(--text-primary,#20242a)"><section style="padding:24px;border:1px solid var(--border,#e5e7eb);border-radius:16px;background:var(--surface,#fff)"><p style="font-weight:700;color:#d95757">QUIZ іске қосылмады</p><h1 style="font-size:24px">Деректер қоймасын ашу мүмкін болмады</h1><p>Бетті жаңартып көріңіз. Егер қате қайталанса, браузердің сайт деректерін тазаламай тұрып, қате мәтінін сақтап жіберіңіз.</p><pre style="white-space:pre-wrap;overflow-wrap:anywhere;padding:12px;background:var(--surface-secondary,#f1f3f5);border-radius:8px">${esc(error?.stack || error?.message || error)}</pre><button onclick="location.reload()" style="padding:12px 18px;border:0;border-radius:9px;background:#496bce;color:white;font-weight:600">Қайта жүктеу</button></section></main>`;
  }
}
