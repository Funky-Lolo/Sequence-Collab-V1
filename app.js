// Contacts-focused soft launch — exact contacts bundled and LOCKED
// Adds: Subject A/B selection for Email steps and "Primary objection" notes.
let sequence = null;
let appState = {
  teamName: '',
  owner: '',
  selectedStepIndex: null,
  comments: {},       // { stepKey: { optionId: "text", ... }, lead: "text" }
  selections: {},     // { stepKey: optionId }
  subjectChoices: {}, // { stepKey: { optionId: 'A'|'B' } }
  leads: { headers: [], rows: [] }, // parsed CSV
  filter: '',
  preferredHeaders: (window.PREFERRED_HEADERS && window.PREFERRED_HEADERS.headers) || []
};

const STORAGE_KEY = 'jbs-sequence-app-contacts-locked-ab-v1';
function saveState(){ try{ localStorage.setItem(STORAGE_KEY, JSON.stringify(appState)); }catch(e){} }
function loadState(){
  try{ const raw = localStorage.getItem(STORAGE_KEY); if(raw){ appState = Object.assign(appState, JSON.parse(raw)); } }catch(e){}
}

function el(tag, attrs={}, ...children){
  const n = document.createElement(tag);
  for(const [k,v] of Object.entries(attrs)){
    if(k==='class') n.className=v;
    else if(k==='html') n.innerHTML=v;
    else n.setAttribute(k,v);
  }
  for(const c of children) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  return n;
}

// CSV parser
function parseCSV(text){
  const rows=[]; let row=[], val='', q=false;
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(c==='\"'){ if(q && text[i+1]==='\"'){ val+='\"'; i++; } else { q=!q; } }
    else if(c===',' && !q){ row.push(val); val=''; }
    else if((c==='\n'||c==='\r') && !q){
      if(val!==''||row.length){ row.push(val); rows.push(row); row=[]; val=''; }
      if(c==='\r'&&text[i+1]==='\n') i++;
    } else { val+=c; }
  }
  if(val!==''||row.length){ row.push(val); rows.push(row); }
  return rows;
}

function setBannerCount(shown,total){
  const elCount = document.getElementById('banner-count');
  if(elCount) elCount.textContent = `${shown} / ${total} contacts`;
}

// Sidebar steps
function renderSidebar(){
  const list = document.getElementById('steps-list');
  list.innerHTML='';
  sequence.steps.forEach((s,idx)=>{
    const li = el('li',{}, `${s.key} · ${s.title}`);
    const badge = el('span',{class:'badge'+(appState.selectedStepIndex===idx?' selected':'')}, `${s.options.length} options`);
    li.appendChild(badge);
    li.addEventListener('click',()=>{ appState.selectedStepIndex=idx; saveState(); renderSidebar(); renderStepDetail(); });
    list.appendChild(li);
  });
}

// Leads table
function renderLeadTable(){
  const thead = document.getElementById('lead-thead');
  const tbody = document.getElementById('lead-tbody');
  const pill = document.getElementById('lead-count');
  thead.innerHTML=''; tbody.innerHTML='';
  if(!appState.leads.headers.length){ if(pill) pill.textContent='0 contacts'; return; }

  let headers = [...appState.leads.headers];
  if(appState.preferredHeaders && appState.preferredHeaders.length){
    headers = [
      ...appState.preferredHeaders.filter(h=>appState.leads.headers.includes(h)),
      ...appState.leads.headers.filter(h=>!appState.preferredHeaders.includes(h))
    ];
  }

  const trh = el('tr');
  headers.forEach(h=>trh.appendChild(el('th',{},h)));
  thead.appendChild(trh);

  const idxMap = headers.map(h=>appState.leads.headers.indexOf(h));
  const q = (appState.filter||'').toLowerCase();
  let shown=0;
  appState.leads.rows.forEach(r=>{
    const joined = r.join(' ').toLowerCase();
    if(q && !joined.includes(q)) return;
    shown++;
    const tr = el('tr');
    idxMap.forEach(i=> tr.appendChild(el('td',{}, (r[i]??''))));
    tbody.appendChild(tr);
  });

  if(pill) pill.textContent = `${shown} / ${appState.leads.rows.length} contacts`;
  setBannerCount(shown, appState.leads.rows.length);
}

function renderSubjectAB(stepKey, opt){
  const group = el('div',{class:'subj-group'});
  const choice = (appState.subjectChoices[stepKey]||{})[opt.id] || 'A';

  function mk(label, key){
    const id = `subj-${stepKey}-${opt.id}-${key}`;
    const wrap = el('label',{class:'subj-pill','for':id});
    const radio = el('input',{type:'radio',name:`subj-${stepKey}-${opt.id}`,id});
    if(choice===key) radio.checked = true;
    radio.addEventListener('change',()=>{
      if(!appState.subjectChoices[stepKey]) appState.subjectChoices[stepKey]={};
      appState.subjectChoices[stepKey][opt.id]=key;
      saveState();
    });
    wrap.appendChild(radio);
    wrap.appendChild(el('span',{}, key));
    wrap.appendChild(el('code',{class:'subject'}, label));
    return wrap;
  }

  if(opt.subject_a){ group.appendChild(mk(opt.subject_a,'A')); }
  if(opt.subject_b){ group.appendChild(mk(opt.subject_b,'B')); }

  return group;
}

function renderStepDetail(){
  const wrap = document.getElementById('step-body');
  const title = document.getElementById('step-title');
  wrap.innerHTML='';
  if(appState.selectedStepIndex==null){ title.textContent='Select a sequence step'; return; }

  const step = sequence.steps[appState.selectedStepIndex];
  title.innerHTML = `${step.key} · ${step.title}` + (step.description?` <small>${step.description}</small>`:'');

  step.options.forEach(opt=>{
    const box = el('div',{class:'option'});
    const meta = el('div',{class:'meta'});
    const radio = el('input',{type:'radio', name:'sel-'+step.key, id:`sel-${step.key}-${opt.id}`});
    if((appState.selections[step.key]||'')===opt.id) radio.checked = true;
    radio.addEventListener('change',()=>{ appState.selections[step.key]=opt.id; saveState(); renderSidebar(); });
    meta.appendChild(radio);
    meta.appendChild(el('label',{'for':`sel-${step.key}-${opt.id}`}, el('strong',{}, opt.label)));
    const badge = el('span',{class:'badge'}, opt.type);
    meta.appendChild(badge);
    box.appendChild(meta);

    // Subject lines (A/B for Email)
    if(opt.type === 'Email' && (opt.subject_a || opt.subject_b)){
      box.appendChild(el('div',{class:'subject'}, 'Subject:'));
      box.appendChild(renderSubjectAB(step.key, opt));
    } else if (opt.subject) {
      box.appendChild(el('div',{class:'subject'}, `Subject: ${opt.subject}`));
    }

    // Copy
    if(opt.copy) box.appendChild(el('div',{class:'copy'}, opt.copy));

    // Primary Objection note
    if(opt.primary_objection){
      box.appendChild(el('div',{class:'primary-obj'}, `Primary objection to address: ${opt.primary_objection}`));
    }

    // Comments
    const ta = el('textarea',{placeholder:'Comments for this option…'});
    ta.value = ((appState.comments[step.key]||{})[opt.id])||'';
    ta.addEventListener('input',()=>{
      if(!appState.comments[step.key]) appState.comments[step.key]={};
      appState.comments[step.key][opt.id]=ta.value; saveState();
    });
    box.appendChild(ta);
    wrap.appendChild(box);
  });

  const controls = el('div',{class:'controls'});
  const btnClearSel = el('button',{},'Clear Step Selection');
  btnClearSel.addEventListener('click',()=>{ delete appState.selections[step.key]; saveState(); renderSidebar(); renderStepDetail(); });
  const btnClearCom = el('button',{},'Clear Step Comments');
  btnClearCom.addEventListener('click',()=>{ delete appState.comments[step.key]; saveState(); renderStepDetail(); });
  controls.appendChild(btnClearSel);
  controls.appendChild(btnClearCom);
  wrap.appendChild(controls);
}

// Exporters
function exportJSON(){
  const blob = new Blob([JSON.stringify(appState,null,2)], {type:'application/json'});
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = `jbs-sequence-data-${new Date().toISOString().slice(0,10)}.json`; a.click();
}

function csvEscape(v){
  if(v==null) return '';
  const s = String(v);
  if(s.includes('"')||s.includes(',')||s.includes('\n')) return '"' + s.replaceAll('"','""') + '"';
  return s;
}
function exportLeadsCSV(){
  if(!appState.leads.headers.length) return alert('No contacts loaded.');
  const q=(appState.filter||'').toLowerCase();
  const headers = appState.leads.headers;
  const rows=[[...headers]];
  appState.leads.rows.forEach(r=>{ if(q && !r.join(' ').toLowerCase().includes(q)) return; rows.push(r); });
  const csv = rows.map(row=>row.map(csvEscape).join(',')).join('\n');
  const blob = new Blob([csv],{type:'text/csv'});
  const a=document.createElement('a'); a.href=URL.createObjectURL(blob);
  a.download=`filtered-contacts-${new Date().toISOString().slice(0,10)}.csv`; a.click();
}

function exportMarkdown(){
  let md = `# JBS Dev · Final Sequence (Contacts · Locked)\n\n`;
  md += `**Team:** ${appState.teamName||''}  \n`;
  md += `**Owner:** ${appState.owner||''}  \n`;
  md += `**Exported:** ${new Date().toLocaleString()}  \n`;
  md += `**Contacts Updated:** ${window.LAST_UPDATED||''}\n\n`;

  const leadNotes = (appState.comments.lead)||'';
  md += `## Notes on Target Contacts\n\n${leadNotes}\n\n`;

  sequence.steps.forEach(step=>{
    const sel = appState.selections[step.key];
    md += `## ${step.key} · ${step.title}\n\n`;
    if(!sel){ md += `*No option selected.*\n\n`; }
    else{
      const opt = step.options.find(o=>o.id===sel);
      if(opt){
        // Subject line
        if(opt.type==='Email'){
          const choice = ((appState.subjectChoices[step.key]||{})[opt.id]) || 'A';
          const subject = choice==='B' ? (opt.subject_b||opt.subject_a||opt.subject) : (opt.subject_a||opt.subject||opt.subject_b);
          if(subject) md += `**Subject (${choice}):** ${subject}\n\n`;
        }else if(opt.subject){ md += `**Subject:** ${opt.subject}\n\n`; }

        // Label and copy
        if(opt.label) md += `**${opt.label}**\n\n`;
        if(opt.copy) md += opt.copy.replaceAll('\n','  \n') + '\n\n';

        // Primary objection
        if(opt.primary_objection){
          md += `> Primary objection to address: ${opt.primary_objection}\n\n`;
        }
      }
    }
    const c = appState.comments[step.key]||{};
    const list = Object.entries(c).filter(([,v])=>v&&v.trim().length);
    if(list.length){
      md += `### Team Comments\n`;
      list.forEach(([id,txt])=>{
        const o = step.options.find(x=>x.id===id);
        md += `- **${o?o.label:id}**: ${txt.replaceAll('\n','  \n')}\n`;
      });
      md += `\n`;
    }
  });

  const blob = new Blob([md], {type:'text/markdown'});
  const a=document.createElement('a'); a.href=URL.createObjectURL(blob);
  a.download=`final-sequence-${new Date().toISOString().slice(0,10)}.md`; a.click();
}

// Init
async function init(){
  loadState();

  // prefill settings
  document.getElementById('team-name').value = appState.teamName||'';
  document.getElementById('owner-name').value = appState.owner||'';
  document.getElementById('team-name').addEventListener('input',e=>{ appState.teamName=e.target.value; saveState(); });
  document.getElementById('owner-name').addEventListener('input',e=>{ appState.owner=e.target.value; saveState(); });

  // actions
  document.getElementById('btn-export-json').addEventListener('click', exportJSON);
  document.getElementById('btn-export-md').addEventListener('click', exportMarkdown);

  document.getElementById('import-json').addEventListener('change', e=>{
    const f = e.target.files[0]; if(!f) return;
    const r = new FileReader();
    r.onload = () => { try{ const d = JSON.parse(r.result); appState = Object.assign(appState,d); saveState(); renderLeadTable(); renderSidebar(); renderStepDetail(); }catch{ alert('Invalid JSON'); } };
    r.readAsText(f);
  });

  // Load locked contacts.csv
  try{
    const res = await fetch('contacts.csv');
    if(res.ok){
      const text = await res.text();
      const rows = parseCSV(text);
      if(rows.length){
        appState.leads.headers = rows[0];
        appState.leads.rows = rows.slice(1);
      }
    }
  }catch(e){ /* ignore */ }

  // search/filter and export
  document.getElementById('lead-search').value = appState.filter||'';
  document.getElementById('lead-search').addEventListener('input',e=>{ appState.filter=e.target.value; renderLeadTable(); saveState(); });
  document.getElementById('btn-export-leads').addEventListener('click', exportLeadsCSV);
  const leadTA=document.getElementById('lead-comments');
  leadTA.value = (appState.comments.lead)||'';
  leadTA.addEventListener('input',()=>{ appState.comments.lead=leadTA.value; saveState(); });

  // Load sequence
  const res2 = await fetch('sequence.json'); sequence = await res2.json();
  renderSidebar(); renderStepDetail(); renderLeadTable();

  // Set banner "Updated" (already injected) and initial count
  setBannerCount(appState.leads.rows.length, appState.leads.rows.length);
}
init();
