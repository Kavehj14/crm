const INDUSTRIES = ["Brokers", "Visa", "Tour Operators", "Seniors", "Blogs and Social", "Expat and Nomad"];
const COMPANY_STATUS = ["Prospect", "Active", "Dormant", "Do Not Contact"];
const ACTIVITY_TYPES = ["Call", "Email", "Meeting", "Note", "Proposal"];
const OUTCOMES = [
  "Connected – positive", "Connected – neutral", "Connected – not now", "Connected – not a fit",
  "No answer", "Left message", "Email sent", "Meeting booked", "Proposal sent"
];
const PRIORITIES = ["Low", "Medium", "High"];
const TASK_STATUS = ["Open", "Done", "Snoozed"];
const CREATED_FROM = ["Manual", "Voice Log", "System Suggestion"];

const uid = () => Math.random().toString(36).slice(2) + Date.now().toString(36);
const todayStr = () => new Date().toISOString().slice(0,10);

const db = {
  companies: JSON.parse(localStorage.getItem("crm_companies") || "[]"),
  contacts: JSON.parse(localStorage.getItem("crm_contacts") || "[]"),
  activities: JSON.parse(localStorage.getItem("crm_activities") || "[]"),
  tasks: JSON.parse(localStorage.getItem("crm_tasks") || "[]"),
  importProfiles: JSON.parse(localStorage.getItem("crm_import_profiles") || "[]"),
};
const saveDb = () => {
  localStorage.setItem("crm_companies", JSON.stringify(db.companies));
  localStorage.setItem("crm_contacts", JSON.stringify(db.contacts));
  localStorage.setItem("crm_activities", JSON.stringify(db.activities));
  localStorage.setItem("crm_tasks", JSON.stringify(db.tasks));
  localStorage.setItem("crm_import_profiles", JSON.stringify(db.importProfiles));
};

function recomputeCompanyRollups(companyId) {
  const acts = db.activities.filter(a => a.company_id === companyId).sort((a,b) => new Date(b.created_at)-new Date(a.created_at));
  const openTasks = db.tasks.filter(t => t.company_id === companyId && t.task_status === "Open").sort((a,b)=>a.due_date.localeCompare(b.due_date));
  const c = db.companies.find(x=>x.id===companyId);
  if (!c) return;
  c.last_activity_date = acts[0]?.created_at || "";
  c.next_task_date = openTasks[0]?.due_date || "";
}
function latestOutcome(companyId) {
  const a = db.activities.filter(x=>x.company_id===companyId).sort((p,q)=>new Date(q.created_at)-new Date(p.created_at))[0];
  return a?.outcome || "—";
}
function outcomeClass(outcome) {
  if (["Connected – positive", "Meeting booked", "Proposal sent"].includes(outcome)) return "pos";
  if (["Connected – neutral", "Email sent"].includes(outcome)) return "neu";
  if (["Connected – not now", "No answer", "Left message"].includes(outcome)) return "warn";
  return "neg";
}

function layout(content, path) {
  return `
    <div class="top-nav">
      <div class="nav-links">
        <a href="#/" class="${path==="/"?"active":""}">Home</a>
        <a href="#/companies" class="${path.startsWith("/companies")?"active":""}">Companies</a>
        <a href="#/contacts" class="${path.startsWith("/contacts")?"active":""}">Contacts</a>
        <a href="#/import" class="${path.startsWith("/import")?"active":""}">Import</a>
      </div>
    </div>
    <main>${content}</main>
    <div id="modal-root"></div>
  `;
}

function route() {
  const path = (location.hash.replace("#", "") || "/");
  const app = document.getElementById("app");
  if (path === "/") app.innerHTML = layout(homePage(), path);
  else if (path === "/companies") app.innerHTML = layout(companiesPage(), path);
  else if (path.startsWith("/company/")) app.innerHTML = layout(companyDetailPage(path.split("/")[2]), "/companies");
  else if (path === "/contacts") app.innerHTML = layout(contactsPage(), path);
  else if (path.startsWith("/contact/")) app.innerHTML = layout(contactDetailPage(path.split("/")[2]), "/contacts");
  else if (path === "/import") app.innerHTML = layout(importPage(), path);
  bindEvents(path);
}

function globalSearchBox() {
  return `<div class="search"><input id="globalSearch" placeholder="Search Companies + Contacts + Industry"/></div>`;
}

function homePage() {
  const now = new Date();
  const today = todayStr();
  const tasksToday = db.tasks.filter(t=>t.task_status==="Open" && t.due_date===today);
  const overdue = db.tasks.filter(t=>t.task_status==="Open" && t.due_date<today);
  const upcoming = db.tasks.filter(t=>t.task_status==="Open" && t.due_date>today);
  const recent7 = (arr, dtField) => arr.filter(x => (now - new Date(x[dtField])) <= 7*86400000).length;
  const inDialogueOutcomes = ["Connected – positive", "Connected – neutral", "Meeting booked", "Proposal sent"];
  const inDialogue = db.companies.filter(c => {
    const lo = latestOutcome(c.id);
    const hasOpen = db.tasks.some(t=>t.company_id===c.id && t.task_status==="Open");
    const recentActivity = c.last_activity_date && ((now - new Date(c.last_activity_date)) <= 14*86400000);
    return inDialogueOutcomes.includes(lo) && (hasOpen || recentActivity);
  });

  const renderTaskRows = (list) => list.map(t => {
    const c = db.companies.find(x=>x.id===t.company_id);
    return `<div class="task-row">
      <a href="#/company/${t.company_id}">${c?.company_name || "Unknown"}</a>
      <div>${t.task_title}</div>
      <div>${t.due_date}${t.due_time?` ${t.due_time}`:""}</div>
      <div>${t.priority?`<span class='badge'>${t.priority}</span>`:""}</div>
      <div><span class="badge ${outcomeClass(latestOutcome(t.company_id))}">${latestOutcome(t.company_id)}</span></div>
      <div class="row"><button data-done="${t.id}">Done</button><button data-snooze="${t.id}" class="ghost">+1d</button><button data-snooze3="${t.id}" class="ghost">+3d</button></div>
    </div>`;
  }).join("") || `<div class="muted">No tasks in this tab.</div>`;

  return `
    <div class="card row wrap">
      ${globalSearchBox()}
      <button class="primary" id="newCompanyBtn">+ New Company</button>
      <button id="newContactBtn">+ New Contact</button>
    </div>
    <div class="card stats">
      <div class="stat"><div class="small muted">Companies added (7d)</div><strong>${recent7(db.companies, "created_date")}</strong></div>
      <div class="stat"><div class="small muted">Contacts added (7d)</div><strong>${recent7(db.contacts, "created_date")}</strong></div>
      <div class="stat"><div class="small muted">Activities logged (7d)</div><strong>${recent7(db.activities, "created_at")}</strong></div>
      <div class="stat"><div class="small muted">In Dialogue</div><strong>${inDialogue.length}</strong></div>
      <div class="stat"><div class="small muted">Overdue tasks</div><strong>${overdue.length}</strong></div>
    </div>
    <div class="grid two">
      <div class="card">
        <div class="h"><h3 class="section-title">Tasks</h3><div class="tabs row"><button class="active" data-tab="today">Today</button><button data-tab="overdue">Overdue</button><button data-tab="upcoming">Upcoming</button></div></div>
        <div id="taskTabContent">${renderTaskRows(tasksToday)}</div>
      </div>
      <div class="card">
        <h3 class="section-title">In Dialogue</h3>
        ${inDialogue.map(c => `<div class="list-item row" style="justify-content:space-between;"><div><a href="#/company/${c.id}">${c.company_name}</a><div class="small muted">${c.industry}</div></div><div><span class="badge ${outcomeClass(latestOutcome(c.id))}">${latestOutcome(c.id)}</span><div class="small muted">Next: ${c.next_task_date||"—"}</div></div></div>`).join("") || `<div class="muted">None yet.</div>`}
      </div>
    </div>
    <script>window.__tabData=${JSON.stringify({today:tasksToday,overdue,upcoming})}</script>
  `;
}

function companiesPage() {
  return `
    <div class="card row wrap">
      ${globalSearchBox()}
      <button class="primary" id="newCompanyBtn">+ New Company</button>
    </div>
    <div class="card">
      <table class="table">
        <thead><tr><th>Company</th><th>Industry</th><th>Status</th><th>Last Activity</th><th>Next Task</th></tr></thead>
        <tbody>
          ${db.companies.map(c=>`<tr><td><a href="#/company/${c.id}">${c.company_name}</a></td><td>${c.industry}</td><td>${c.company_status}</td><td>${c.last_activity_date?new Date(c.last_activity_date).toLocaleString():"—"}</td><td>${c.next_task_date||"—"}</td></tr>`).join("")}
        </tbody>
      </table>
    </div>`;
}

function companyDetailPage(id) {
  const c = db.companies.find(x=>x.id===id);
  if (!c) return `<div class="card">Company not found.</div>`;
  const contacts = db.contacts.filter(x=>x.company_id===id);
  const acts = db.activities.filter(x=>x.company_id===id).sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));
  const tasks = db.tasks.filter(x=>x.company_id===id && x.task_status==="Open").sort((a,b)=>a.due_date.localeCompare(b.due_date));
  const avgRel = contacts.length ? (contacts.reduce((s,x)=>s+(Number(x.relationship_strength)||0),0)/contacts.length).toFixed(1) : "—";
  return `
    <div class="card">
      <div class="grid" style="grid-template-columns: 2fr 1fr 1fr 1fr 1fr 1fr;">
        <input id="c_name" value="${c.company_name}" placeholder="Company name" />
        ${select("c_industry", INDUSTRIES, c.industry)}
        ${select("c_status", COMPANY_STATUS, c.company_status)}
        <input id="c_web" value="${c.website||""}" placeholder="Website" />
        <input id="c_country" value="${c.country_region||""}" placeholder="Country/Region" />
        <input id="c_city" value="${c.city||""}" placeholder="City" />
      </div>
      <div class="row wrap" style="margin-top:10px;">
        <button class="primary" id="voiceBtn">🎙️ Voice Update</button>
        <button id="typeBtn">Type Update</button>
        <button id="addContactBtn">+ Add Contact</button>
        <button id="addTaskBtn">+ Add Task</button>
        <button id="addActivityBtn">+ Add Activity (manual)</button>
        <button id="markDncBtn">Mark Do Not Contact</button>
        <button id="saveCompanyBtn">Save Header</button>
      </div>
      <div class="card" style="margin-top:10px;background:#f8fafc;">
        <strong>Reminder</strong>
        <ul class="small" style="margin:6px 0;">
          <li>Who (company/contact)</li><li>What happened (call / email / meeting)</li><li>Outcome (positive / no interest / later / qualified)</li><li>Next action + date</li><li>Tags/segment (optional)</li><li>Stage (optional)</li>
        </ul>
      </div>
    </div>
    <div class="grid two">
      <div>
        <div class="card">
          <h3 class="section-title">Timeline</h3>
          ${acts.map(a=>`<div class="timeline-item"><div class="row"><strong>${icon(a.activity_type)} ${a.activity_type}</strong><span class="badge ${outcomeClass(a.outcome)}">${a.outcome}</span><span class="small muted">${new Date(a.created_at).toLocaleString()}</span></div><div>${a.summary}</div><div class="small muted">Contact: ${db.contacts.find(x=>x.id===a.contact_id)?.first_name || "—"}</div><details><summary>Transcript/attachments</summary><div>${a.transcript||""}</div><div class="small muted">${a.attachments||"No attachments"}</div></details></div>`).join("") || `<div class="muted">No movement logged yet.</div>`}
        </div>
      </div>
      <div class="grid">
        <div class="card">
          <h3 class="section-title">Pinned Info</h3>
          <div class="small">Industry: <strong>${c.industry}</strong></div>
          <div class="small">Company Status: <strong>${c.company_status}</strong></div>
          <div class="small">Website: <strong>${c.website||"—"}</strong></div>
          <div class="small">Country/Region: <strong>${c.country_region||"—"}</strong></div>
          <div class="small">Top contacts: <strong>${contacts.slice(0,3).map(x=>x.first_name+" "+x.last_name).join(", ") || "—"}</strong></div>
          <div class="small">Average relationship strength: <strong>${avgRel}</strong></div>
          <textarea id="pinnedNotes" placeholder="Pinned notes">${c.pinned_notes||""}</textarea>
          <button id="savePinnedBtn">Save pinned notes</button>
        </div>
        <div class="card">
          <h3 class="section-title">Company Tasks</h3>
          ${tasks.map(t=>`<div class="list-item row" style="justify-content:space-between;"><div>${t.task_title}<div class="small muted">${t.due_date}${t.due_time?` ${t.due_time}`:""}</div></div><button data-done="${t.id}">Done</button></div>`).join("") || `<div class="muted">No open tasks.</div>`}
          <div class="row"><input id="quickTaskTitle" placeholder="Quick task title"/><input id="quickTaskDate" type="date" value="${todayStr()}"/></div>
          <div class="row"><input id="quickTaskTime" type="time"/><button id="quickTaskBtn">Add Task</button></div>
        </div>
      </div>
    </div>
  `;
}

function contactsPage() {
  return `
  <div class="card row wrap">
    ${globalSearchBox()}
    <select id="filterIndustry"><option value="">Industry</option>${INDUSTRIES.map(i=>`<option>${i}</option>`).join("")}</select>
    <select id="filterInfluence"><option value="">Influence</option><option>Yes</option><option>No</option></select>
    <select id="filterStrength"><option value="">Rel strength</option>${[1,2,3,4,5].map(i=>`<option>${i}</option>`).join("")}</select>
    <button id="newContactBtn">+ New Contact</button>
  </div>
  <div class="card"><table class="table"><thead><tr><th>Name</th><th>Company</th><th>Job</th><th>Influence</th><th>Relationship</th><th>Contact</th></tr></thead><tbody id="contactRows">
  ${renderContactRows(db.contacts)}
  </tbody></table></div>`;
}
function renderContactRows(contacts){
  return contacts.map(ct=>{
    const c = db.companies.find(x=>x.id===ct.company_id);
    return `<tr><td><a href="#/contact/${ct.id}">${ct.first_name||""} ${ct.last_name||""}</a></td><td><a href="#/company/${ct.company_id}">${c?.company_name||"—"}</a></td><td>${ct.job_title||""}</td><td>${ct.influence?"Yes":"No"}</td><td>${ct.relationship_strength||""}</td><td><span title="email">📧</span> <span title="phone">📞</span></td></tr>`;
  }).join("");
}
function contactDetailPage(id){
  const ct = db.contacts.find(x=>x.id===id);
  if(!ct) return `<div class="card">Contact not found.</div>`;
  const company = db.companies.find(x=>x.id===ct.company_id);
  const acts = db.activities.filter(a=>a.contact_id===id).sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));
  return `<div class="card grid" style="grid-template-columns: repeat(3,1fr);">
    <input id="ct_fn" value="${ct.first_name||""}" placeholder="First name" />
    <input id="ct_ln" value="${ct.last_name||""}" placeholder="Last name" />
    <input id="ct_job" value="${ct.job_title||""}" placeholder="Job title" />
    ${select("ct_inf", ["Yes","No"], ct.influence?"Yes":"No")}
    ${select("ct_rel", [1,2,3,4,5], ct.relationship_strength||"")}
    <input id="ct_email" value="${ct.email||""}" placeholder="Email" />
    <input id="ct_phone" value="${ct.phone||""}" placeholder="Phone" />
    <input id="ct_linkedin" value="${ct.linkedin_url||""}" placeholder="LinkedIn URL" />
    ${select("ct_pref", ["","Email","Phone","LinkedIn","WhatsApp"], ct.preferred_channel||"")}
    ${select("ct_status", ["","Active","Left company","Unknown"], ct.contact_status||"")}
  </div>
  <div class="card row" style="justify-content:space-between;"><div>Company: <a href="#/company/${ct.company_id}">${company?.company_name||"—"}</a></div><button id="saveContactBtn">Save</button><button id="quickTaskFromContact">Quick Task</button></div>
  <div class="card"><h3 class="section-title">Contact Timeline</h3>${acts.map(a=>`<div class="list-item"><span class="badge ${outcomeClass(a.outcome)}">${a.outcome}</span> ${a.summary}</div>`).join("") || `<div class='muted'>No linked activities.</div>`}</div>`;
}

function importPage(){
  return `<div class="card"><h3 class="section-title">Import CSV/Excel</h3>
    <input id="importFile" type="file" accept=".csv,.txt,.xlsx,.xls" />
    <div class="small muted">Recommended standard columns: company_name, industry, website, country, contact_first_name, contact_last_name, job_title, influence, relationship_strength, email, phone, linkedin_url, notes</div>
    <div id="importArea" class="small muted" style="margin-top:8px;">Upload file to start mapping.</div>
  </div>
  <div class="card"><h4>Import Profiles</h4>
  ${(db.importProfiles.map(p=>`<div class='list-item'>${p.name}: ${Object.entries(p.map).map(([k,v])=>`${k}→${v}`).join(", ")}</div>`).join("")) || `<div class='muted'>No profiles saved.</div>`}
  </div>`;
}

function select(id, opts, selected){
  return `<select id="${id}">${opts.map(o=>`<option ${String(o)===String(selected)?"selected":""}>${o}</option>`).join("")}</select>`;
}
function icon(type){ return ({Call:"📞",Email:"✉️",Meeting:"🤝",Note:"📝",Proposal:"📄"}[type]||"•"); }

function bindEvents(path) {
  document.getElementById("globalSearch")?.addEventListener("input", e => {
    const q = e.target.value.toLowerCase();
    if (path === "/contacts") {
      const filtered = db.contacts.filter(c => {
        const co = db.companies.find(x=>x.id===c.company_id);
        return `${c.first_name} ${c.last_name} ${co?.company_name||""} ${co?.industry||""}`.toLowerCase().includes(q);
      });
      document.getElementById("contactRows").innerHTML = renderContactRows(filtered);
    } else if (path === "/companies" || path === "/") {
      if (!q) return route();
      const resultCompanies = db.companies.filter(c=>`${c.company_name} ${c.industry}`.toLowerCase().includes(q));
      const resultContacts = db.contacts.filter(c=>`${c.first_name} ${c.last_name}`.toLowerCase().includes(q));
      const hit = resultCompanies[0];
      if (hit) location.hash = `#/company/${hit.id}`;
      else if (resultContacts[0]) location.hash = `#/contact/${resultContacts[0].id}`;
    }
  });

  document.getElementById("newCompanyBtn")?.addEventListener("click", () => showCompanyForm());
  document.getElementById("newContactBtn")?.addEventListener("click", () => showContactForm());

  if (path === "/") {
    const tabs = document.querySelectorAll("[data-tab]");
    const content = document.getElementById("taskTabContent");
    tabs.forEach(b=>b.addEventListener("click", () => {
      tabs.forEach(x=>x.classList.remove("active")); b.classList.add("active");
      const key = b.dataset.tab;
      content.innerHTML = (window.__tabData[key] || []).map(t => {
        const c = db.companies.find(x=>x.id===t.company_id);
        return `<div class="task-row"><a href="#/company/${t.company_id}">${c?.company_name||"Unknown"}</a><div>${t.task_title}</div><div>${t.due_date}${t.due_time?` ${t.due_time}`:""}</div><div>${t.priority?`<span class='badge'>${t.priority}</span>`:""}</div><div><span class="badge ${outcomeClass(latestOutcome(t.company_id))}">${latestOutcome(t.company_id)}</span></div><div class="row"><button data-done="${t.id}">Done</button><button data-snooze="${t.id}" class="ghost">+1d</button><button data-snooze3="${t.id}" class="ghost">+3d</button></div></div>`;
      }).join("") || `<div class='muted'>No tasks.</div>`;
      wireTaskActions();
    }));
  }

  if (path.startsWith("/company/")) {
    const id = path.split("/")[2];
    document.getElementById("saveCompanyBtn")?.addEventListener("click", () => {
      const c = db.companies.find(x=>x.id===id);
      c.company_name = document.getElementById("c_name").value.trim();
      c.industry = document.getElementById("c_industry").value;
      c.company_status = document.getElementById("c_status").value;
      c.website = document.getElementById("c_web").value.trim();
      c.country_region = document.getElementById("c_country").value.trim();
      c.city = document.getElementById("c_city").value.trim();
      saveDb(); route();
    });
    document.getElementById("savePinnedBtn")?.addEventListener("click", () => {
      const c = db.companies.find(x=>x.id===id); c.pinned_notes = document.getElementById("pinnedNotes").value; saveDb(); route();
    });
    document.getElementById("markDncBtn")?.addEventListener("click", ()=>{ const c=db.companies.find(x=>x.id===id); c.company_status="Do Not Contact"; saveDb(); route(); });
    document.getElementById("addContactBtn")?.addEventListener("click", ()=>showContactForm(id));
    document.getElementById("addTaskBtn")?.addEventListener("click", ()=>showTaskForm(id));
    document.getElementById("addActivityBtn")?.addEventListener("click", ()=>showActivityForm(id));
    document.getElementById("quickTaskBtn")?.addEventListener("click", ()=>{
      createTask({ task_title: document.getElementById("quickTaskTitle").value.trim(), company_id:id, due_date:document.getElementById("quickTaskDate").value, due_time:document.getElementById("quickTaskTime").value, created_from:"Manual"});
      route();
    });
    document.getElementById("voiceBtn")?.addEventListener("click", ()=>startVoiceFlow(id));
    document.getElementById("typeBtn")?.addEventListener("click", ()=>startTypeFlow(id));
  }

  if (path.startsWith("/contact/")) {
    const id=path.split("/")[2];
    document.getElementById("saveContactBtn")?.addEventListener("click", ()=>{
      const ct=db.contacts.find(x=>x.id===id);
      Object.assign(ct, { first_name:val("ct_fn"), last_name:val("ct_ln"), job_title:val("ct_job"), influence:val("ct_inf")==="Yes", relationship_strength:Number(val("ct_rel"))||null, email:val("ct_email"), phone:val("ct_phone"), linkedin_url:val("ct_linkedin"), preferred_channel:val("ct_pref"), contact_status:val("ct_status")});
      saveDb(); route();
    });
    document.getElementById("quickTaskFromContact")?.addEventListener("click", ()=>{
      const ct=db.contacts.find(x=>x.id===id);
      showTaskForm(ct.company_id, ct.id);
    });
  }

  if (path === "/contacts") {
    ["filterIndustry","filterInfluence","filterStrength"].forEach(i=>document.getElementById(i)?.addEventListener("change", ()=>{
      let list=[...db.contacts];
      const ind = val("filterIndustry"), inf = val("filterInfluence"), rel=val("filterStrength");
      if(ind) list=list.filter(c=>db.companies.find(x=>x.id===c.company_id)?.industry===ind);
      if(inf) list=list.filter(c=>(c.influence?"Yes":"No")===inf);
      if(rel) list=list.filter(c=>String(c.relationship_strength)===rel);
      document.getElementById("contactRows").innerHTML=renderContactRows(list);
    }));
  }

  if (path === "/import") setupImport();
  wireTaskActions();
}
function wireTaskActions(){
  document.querySelectorAll("[data-done]").forEach(b=>b.onclick=()=>{ const t=db.tasks.find(x=>x.id===b.dataset.done); t.task_status="Done"; recomputeCompanyRollups(t.company_id); saveDb(); route();});
  document.querySelectorAll("[data-snooze]").forEach(b=>b.onclick=()=>{ const t=db.tasks.find(x=>x.id===b.dataset.snooze); t.task_status="Open"; t.due_date=addDays(t.due_date,1); recomputeCompanyRollups(t.company_id); saveDb(); route();});
  document.querySelectorAll("[data-snooze3]").forEach(b=>b.onclick=()=>{ const t=db.tasks.find(x=>x.id===b.dataset.snooze3); t.task_status="Open"; t.due_date=addDays(t.due_date,3); recomputeCompanyRollups(t.company_id); saveDb(); route();});
}
function addDays(d, n){ const x=new Date(d); x.setDate(x.getDate()+n); return x.toISOString().slice(0,10);} 
function val(id){ return document.getElementById(id)?.value?.trim() || ""; }

function showModal(html){
  const root=document.getElementById("modal-root");
  root.innerHTML=`<div class='modal'><div class='card'>${html}</div></div>`;
  root.querySelector("[data-close]")?.addEventListener("click", ()=>root.innerHTML="");
  return root;
}

function showCompanyForm(){
  const root=showModal(`<div class='h'><h3>New Company</h3><button data-close>✕</button></div>
  <div class='grid'>
  <input id='new_company_name' placeholder='company_name*' />
  ${select("new_company_industry", INDUSTRIES, INDUSTRIES[0])}
  <input id='new_company_website' placeholder='website' />
  <input id='new_company_country' placeholder='country_region' />
  <input id='new_company_city' placeholder='city' />
  ${select("new_company_status", COMPANY_STATUS, "Prospect")}
  <textarea id='new_company_notes' placeholder='pinned_notes'></textarea>
  </div><button class='primary' id='saveNewCompany'>Create</button>`);
  root.querySelector("#saveNewCompany").onclick=()=>{
    const c={id:uid(), company_name:val("new_company_name"), industry:val("new_company_industry"), website:val("new_company_website"), country_region:val("new_company_country"), city:val("new_company_city"), company_status:val("new_company_status"), pinned_notes:val("new_company_notes"), last_activity_date:"", next_task_date:"", created_date:new Date().toISOString()};
    if(!c.company_name) return alert("company_name required");
    db.companies.push(c); saveDb(); location.hash=`#/company/${c.id}`;
  }
}

function showContactForm(prefCompanyId=""){
  const root=showModal(`<div class='h'><h3>New Contact</h3><button data-close>✕</button></div>
  <div class='grid'>
    <input id='ct_first' placeholder='first_name' /><input id='ct_last' placeholder='last_name' /><input id='ct_job2' placeholder='job_title' />
    ${select("ct_inf2", ["No","Yes"], "No")}
    ${select("ct_rel2", [1,2,3,4,5], 3)}
    <input id='ct_email2' placeholder='email' /><input id='ct_phone2' placeholder='phone' /><input id='ct_ln2' placeholder='linkedin_url' />
    ${select("ct_pref2", ["","Email","Phone","LinkedIn","WhatsApp"], "")}
    ${select("ct_status2", ["","Active","Left company","Unknown"], "")}
    <select id='ct_company2'>${db.companies.map(c=>`<option value='${c.id}' ${prefCompanyId===c.id?"selected":""}>${c.company_name}</option>`).join("")}</select>
  </div>
  <button class='primary' id='saveNewContact'>Create</button>`);
  root.querySelector("#saveNewContact").onclick=()=>{
    const email=val("ct_email2");
    if(email && db.contacts.some(c=>c.email.toLowerCase()===email.toLowerCase())) return alert("Duplicate contact email.");
    const c={id:uid(), first_name:val("ct_first"), last_name:val("ct_last"), job_title:val("ct_job2"), influence:val("ct_inf2")==="Yes", relationship_strength:Number(val("ct_rel2"))||null, email, phone:val("ct_phone2"), linkedin_url:val("ct_ln2"), preferred_channel:val("ct_pref2"), contact_status:val("ct_status2"), company_id:val("ct_company2"), created_date:new Date().toISOString()};
    if(!c.company_id) return alert("company required");
    db.contacts.push(c); saveDb(); route();
  }
}

function createTask(partial){
  if(!partial.task_title || !partial.company_id || !partial.due_date) return;
  const t={id:uid(), task_title:partial.task_title, company_id:partial.company_id, contact_id:partial.contact_id||"", due_date:partial.due_date, due_time:partial.due_time||"", priority:partial.priority||"", task_status:"Open", created_from:partial.created_from||"Manual", notes:partial.notes||"", created_date:new Date().toISOString()};
  db.tasks.push(t); recomputeCompanyRollups(t.company_id); saveDb();
}

function showTaskForm(companyId="", contactId=""){
  const root=showModal(`<div class='h'><h3>New Task</h3><button data-close>✕</button></div>
  <div class='grid'><input id='tsk_title' placeholder='task_title*'/>
  <select id='tsk_company'>${db.companies.map(c=>`<option value='${c.id}' ${c.id===companyId?"selected":""}>${c.company_name}</option>`).join("")}</select>
  <select id='tsk_contact'><option value=''>No contact</option>${db.contacts.filter(c=>!companyId || c.company_id===companyId).map(c=>`<option value='${c.id}' ${c.id===contactId?"selected":""}>${c.first_name} ${c.last_name}</option>`).join("")}</select>
  <input id='tsk_date' type='date' value='${todayStr()}'/><input id='tsk_time' type='time'/>
  ${select("tsk_prio", ["",...PRIORITIES], "")}
  ${select("tsk_from", CREATED_FROM, "Manual")}
  <textarea id='tsk_notes' placeholder='notes'></textarea></div><button class='primary' id='saveTask'>Create Task</button>`);
  root.querySelector("#saveTask").onclick=()=>{ createTask({task_title:val("tsk_title"), company_id:val("tsk_company"), contact_id:val("tsk_contact"), due_date:val("tsk_date"), due_time:val("tsk_time"), priority:val("tsk_prio"), created_from:val("tsk_from"), notes:val("tsk_notes")}); route(); };
}

function showActivityForm(companyId=""){
  const root=showModal(`<div class='h'><h3>Manual Activity</h3><button data-close>✕</button></div>
  <div class='grid'>
  <select id='a_company'>${db.companies.map(c=>`<option value='${c.id}' ${c.id===companyId?"selected":""}>${c.company_name}</option>`).join("")}</select>
  <select id='a_contact'><option value=''>No contact</option>${db.contacts.filter(c=>!companyId || c.company_id===companyId).map(c=>`<option value='${c.id}'>${c.first_name} ${c.last_name}</option>`).join("")}</select>
  ${select("a_type", ACTIVITY_TYPES, "Call")}
  ${select("a_outcome", OUTCOMES, "Connected – neutral")}
  <input id='a_summary' placeholder='summary (1-2 lines)' />
  <textarea id='a_transcript' placeholder='transcript'></textarea>
  <input id='a_dt' type='datetime-local' />
  <input id='a_att' placeholder='attachments (text/urls)' />
  </div>
  <button class='primary' id='saveActivity'>Save</button>`);
  root.querySelector("#a_dt").value = new Date().toISOString().slice(0,16);
  root.querySelector("#saveActivity").onclick=()=>{
    const a={id:uid(), company_id:val("a_company"), contact_id:val("a_contact"), activity_type:val("a_type"), outcome:val("a_outcome"), summary:val("a_summary"), transcript:val("a_transcript"), created_at:new Date(val("a_dt")).toISOString(), attachments:val("a_att")};
    if(!a.company_id||!a.activity_type||!a.outcome||!a.summary) return alert("Required fields missing");
    db.activities.push(a); recomputeCompanyRollups(a.company_id); saveDb(); route();
  }
}

function inferFromText(companyId, text){
  const low=text.toLowerCase();
  const type = low.includes("meeting")?"Meeting": low.includes("email")?"Email": low.includes("proposal")?"Proposal": low.includes("call")?"Call":"Note";
  let outcome = "Connected – neutral";
  if(low.includes("positive")||low.includes("great")||low.includes("good")) outcome="Connected – positive";
  if(low.includes("not now")||low.includes("later")) outcome="Connected – not now";
  if(low.includes("not fit")||low.includes("no fit")) outcome="Connected – not a fit";
  if(low.includes("no answer")) outcome="No answer";
  if(low.includes("left message")) outcome="Left message";
  if(low.includes("email sent")) outcome="Email sent";
  if(low.includes("meeting booked")) outcome="Meeting booked";
  if(low.includes("proposal sent")) outcome="Proposal sent";
  const summary = text.slice(0, 160) || "Quick update";
  const linked = db.contacts.find(c=>c.company_id===companyId && low.includes((c.first_name+" "+c.last_name).toLowerCase()));
  const taskHints = [];
  const dateMatch = text.match(/(\d{4}-\d{2}-\d{2})/);
  if(/follow ?up|next action|send|call back|schedule/.test(low)) {
    taskHints.push({title: "Follow up", due_date: dateMatch?dateMatch[1]:""});
  }
  const flags = {
    outcomeUnclear: !OUTCOMES.some(o=>low.includes(o.toLowerCase().replace(" – "," "))),
    followupDateMissing: taskHints.length>0 && !taskHints[0].due_date,
    contactUnmatched: !linked && db.contacts.some(c=>c.company_id===companyId)
  };
  return {activity_type:type, outcome, summary, contact_id:linked?.id||"", tasks:taskHints, flags};
}

function startTypeFlow(companyId){
  const root=showModal(`<div class='h'><h3>Type Update</h3><button data-close>✕</button></div>
  <textarea id='typedUpdate' rows='8' placeholder='Type your movement update...'></textarea>
  <button class='primary' id='analyzeType'>Analyze</button>
  <div id='voicePipeline'></div>`);
  root.querySelector("#analyzeType").onclick=()=>showExtractionUI(companyId, val("typedUpdate"), "typed");
}

function startVoiceFlow(companyId){
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const root=showModal(`<div class='h'><h3>🎙️ Voice Update (max 60s)</h3><button data-close>✕</button></div>
  <div class='row'><button id='startRec' class='primary'>Start</button><button id='stopRec'>Stop</button><span id='timer' class='small muted'>0s / 60s</span></div>
  <textarea id='voiceText' rows='6' placeholder='Transcript will appear here (editable if needed)'></textarea>
  <div id='voicePipeline'></div>`);
  let rec, timerInt, sec=0;
  root.querySelector("#startRec").onclick=async()=>{
    if(!SR) return alert("Speech recognition unavailable in this browser; use Type Update.");
    rec = new SR(); rec.lang="en-US"; rec.continuous=true; rec.interimResults=true;
    rec.onresult=(ev)=>{
      let tx=""; for(let i=0;i<ev.results.length;i++) tx += ev.results[i][0].transcript + " ";
      root.querySelector("#voiceText").value = tx.trim();
    };
    rec.start();
    sec=0; timerInt=setInterval(()=>{ sec++; root.querySelector("#timer").textContent=`${sec}s / 60s`; if(sec>=60){ rec.stop(); clearInterval(timerInt); showExtractionUI(companyId, root.querySelector("#voiceText").value, "voice"); } }, 1000);
  };
  root.querySelector("#stopRec").onclick=()=>{ rec?.stop(); clearInterval(timerInt); showExtractionUI(companyId, root.querySelector("#voiceText").value, "voice"); };
}

function showExtractionUI(companyId, transcript, mode){
  const parsed=inferFromText(companyId, transcript);
  const badge=(ok)=> ok?`<span class='warning-dot'>⚠ confirm</span>`:"";
  const contactOpts=db.contacts.filter(c=>c.company_id===companyId).map(c=>`<option value='${c.id}' ${c.id===parsed.contact_id?"selected":""}>${c.first_name} ${c.last_name}</option>`).join("");
  document.getElementById("voicePipeline").innerHTML = `
    <h4>Review before save</h4>
    <div class='grid'>
      <label>Transcript<textarea id='rv_transcript'>${transcript}</textarea></label>
      <label>activity_type ${select("rv_type", ACTIVITY_TYPES, parsed.activity_type)}</label>
      <label>outcome ${badge(parsed.flags.outcomeUnclear)} ${select("rv_outcome", OUTCOMES, parsed.outcome)}</label>
      <label>summary<input id='rv_summary' value="${parsed.summary.replace(/"/g,'&quot;')}"/></label>
      <label>linked contact ${badge(parsed.flags.contactUnmatched)}<select id='rv_contact'><option value=''>No contact</option>${contactOpts}</select></label>
      <label>task title (optional)<input id='rv_task_title' value='${parsed.tasks[0]?.title||""}'/></label>
      <label>task due date ${badge(parsed.flags.followupDateMissing)}<input id='rv_task_date' type='date' value='${parsed.tasks[0]?.due_date||""}'/></label>
    </div>
    <div class='row'><button class='primary' id='savePipeline'>Save</button><button id='cancelPipeline'>Cancel</button></div>
  `;
  document.getElementById("cancelPipeline").onclick=()=>route();
  document.getElementById("savePipeline").onclick=()=>{
    const a={id:uid(), company_id:companyId, contact_id:val("rv_contact"), activity_type:val("rv_type"), outcome:val("rv_outcome"), summary:val("rv_summary"), transcript:val("rv_transcript"), created_at:new Date().toISOString(), attachments:""};
    db.activities.push(a);
    const tTitle=val("rv_task_title"), tDate=val("rv_task_date");
    if(tTitle && tDate) createTask({task_title:tTitle, company_id:companyId, contact_id:val("rv_contact"), due_date:tDate, created_from:mode==="voice"?"Voice Log":"Manual"});
    recomputeCompanyRollups(companyId); saveDb(); route();
  };
}

function setupImport(){
  document.getElementById("importFile")?.addEventListener("change", async (e)=>{
    const f=e.target.files[0]; if(!f) return;
    const isExcel = /xlsx?|xls/.test(f.name.toLowerCase());
    if(isExcel) return document.getElementById("importArea").innerHTML = "Excel parsing isn't available in this lightweight build. Please save as CSV and retry.";
    const text=await f.text();
    const lines=text.split(/\r?\n/).filter(Boolean); if(!lines.length) return;
    const header=lines[0].split(",").map(s=>s.trim());
    const candidates=["company_name","industry","website","country_region","city","contact_first_name","contact_last_name","job_title","influence","relationship_strength","email","phone","linkedin_url","notes"];
    const mapping={};
    for(const c of candidates){ mapping[c] = header.find(h=>h.toLowerCase().includes(c.replace("_","")) || h.toLowerCase()===c) || ""; }
    document.getElementById("importArea").innerHTML = `
      <h4>Mapping</h4>
      <div class='grid'>${candidates.map(c=>`<label>${c}<select id='map_${c}'><option value=''>--ignore--</option>${header.map(h=>`<option ${h===mapping[c]?"selected":""}>${h}</option>`).join("")}</select></label>`).join("")}</div>
      <div class='row'><input id='profileName' placeholder='Import Profile name (e.g., Brokers list)'/><button id='saveProfile'>Save Profile</button><button class='primary' id='runImport'>Run Import</button></div>
      <div id='importReview'></div>
    `;
    document.getElementById("saveProfile").onclick=()=>{
      const name=val("profileName") || `Profile ${new Date().toLocaleDateString()}`;
      const map={}; candidates.forEach(c=>map[c]=val(`map_${c}`)); db.importProfiles.push({id:uid(), name, map}); saveDb(); alert("Profile saved");
    };
    document.getElementById("runImport").onclick=()=>{
      const map={}; candidates.forEach(c=>map[c]=val(`map_${c}`));
      const rows=lines.slice(1).map(l=>l.split(","));
      const idx=(col)=>header.indexOf(map[col]);
      const dupeCompany=[]; const dupeContact=[]; let adds=0;
      rows.forEach(r=>{
        const compName=(r[idx("company_name")]||"").trim(); if(!compName) return;
        const country=(r[idx("country_region")]||"").trim();
        const existingCompany=db.companies.find(c=>c.company_name.toLowerCase()===compName.toLowerCase() && (!country || (c.country_region||"").toLowerCase()===country.toLowerCase()));
        let company=existingCompany;
        if(existingCompany) dupeCompany.push(compName);
        if(!company){ company={id:uid(), company_name:compName, industry:(r[idx("industry")]||INDUSTRIES[0]).trim()||INDUSTRIES[0], website:(r[idx("website")]||"").trim(), country_region:country, city:(r[idx("city")]||"").trim(), company_status:"Prospect", pinned_notes:(r[idx("notes")]||"").trim(), last_activity_date:"", next_task_date:"", created_date:new Date().toISOString()}; db.companies.push(company); adds++; }

        const email=(r[idx("email")]||"").trim();
        if(email){
          const existingContact=db.contacts.find(c=>c.email && c.email.toLowerCase()===email.toLowerCase());
          if(existingContact) dupeContact.push(email);
          else { db.contacts.push({id:uid(), first_name:(r[idx("contact_first_name")]||"").trim(), last_name:(r[idx("contact_last_name")]||"").trim(), job_title:(r[idx("job_title")]||"").trim(), influence:/yes|true|1/i.test((r[idx("influence")]||"")), relationship_strength:Number(r[idx("relationship_strength")]||3), email, phone:(r[idx("phone")]||"").trim(), linkedin_url:(r[idx("linkedin_url")]||"").trim(), preferred_channel:"", contact_status:"Unknown", company_id:company.id, created_date:new Date().toISOString()}); adds++; }
        }
      });
      saveDb();
      document.getElementById("importReview").innerHTML = `<div class='card'><strong>Import review</strong><div>Added records: ${adds}</div><div>Duplicate companies: ${[...new Set(dupeCompany)].join(", ") || "None"}</div><div>Duplicate contacts by email: ${[...new Set(dupeContact)].join(", ") || "None"}</div><div class='small'>Duplicate action options in this version: keep existing (default), overwrite blanks (manual), merge (manual).</div></div>`;
    };
  });
}

window.addEventListener("hashchange", route);
route();
