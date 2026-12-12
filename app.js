const cfg = window.APP_CONFIG || {};
const sb = (cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && window.supabase)
  ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY)
  : null;
let user = null;

const $ = (id) => document.getElementById(id);
const todayStr = () => new Date().toISOString().slice(0, 10);

/* ---------- storage layer: Supabase if configured, else localStorage ---------- */
function loadLocal() {
  try { return JSON.parse(localStorage.getItem("sessions") || "[]"); }
  catch (e) { return []; }
}
function saveLocal(all) { localStorage.setItem("sessions", JSON.stringify(all)); }

async function fetchSessions() {
  if (!sb) return loadLocal();
  const { data, error } = await sb.from("study_sessions")
    .select("*").order("study_date", { ascending: false });
  if (error) { console.error(error); return []; }
  return data;
}
async function addSession(s) {
  if (!sb) {
    const all = loadLocal();
    all.unshift({ ...s, id: Date.now() });
    saveLocal(all);
    return;
  }
  const { error } = await sb.from("study_sessions").insert({ ...s, user_id: user.id });
  if (error) console.error(error);
}
async function deleteSession(id) {
  if (!sb) { saveLocal(loadLocal().filter((x) => x.id !== id)); return; }
  const { error } = await sb.from("study_sessions").delete().eq("id", id);
  if (error) console.error(error);
}

/* ---------- pure helpers ---------- */
function totalsBySubject(sessions) {
  const t = {};
  for (const s of sessions) t[s.subject] = (t[s.subject] || 0) + Number(s.minutes);
  return t;
}
function minutesOn(sessions, date) {
  return sessions.filter((s) => s.study_date === date)
                 .reduce((sum, s) => sum + Number(s.minutes), 0);
}

/* ---------- rendering ---------- */
async function render() {
  const sessions = await fetchSessions();

  const goal = Number(localStorage.getItem("goal") || 120);
  $("goal").value = goal;
  const today = minutesOn(sessions, todayStr());
  $("today-min").textContent = today;
  $("goal-bar").style.width = Math.min(100, (today / goal) * 100) + "%";

  const totals = totalsBySubject(sessions);
  const max = Math.max(1, ...Object.values(totals));
  const box = $("subjects");
  box.textContent = "";
  if (!Object.keys(totals).length) box.innerHTML = '<p class="muted">No sessions yet.</p>';
  for (const [name, mins] of Object.entries(totals)) {
    const row = document.createElement("div");
    row.className = "row";
    const n = document.createElement("span"); n.className = "name"; n.textContent = name;
    const bar = document.createElement("div"); bar.className = "bar";
    const fill = document.createElement("div"); fill.style.width = (mins / max) * 100 + "%";
    bar.appendChild(fill);
    const v = document.createElement("span"); v.textContent = mins + " min";
    row.append(n, bar, v);
    box.appendChild(row);
  }

  const list = $("list");
  list.textContent = "";
  for (const s of sessions) {
    const li = document.createElement("li");
    const info = document.createElement("div");
    info.textContent = `${s.subject}${s.topic ? " - " + s.topic : ""}: ${s.minutes} min `;
    const d = document.createElement("small"); d.textContent = s.study_date;
    info.appendChild(d);
    const del = document.createElement("button"); del.textContent = "Delete";
    del.addEventListener("click", async () => { await deleteSession(s.id); render(); });
    li.append(info, del);
    list.appendChild(li);
  }
}

/* ---------- events ---------- */
$("session-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  await addSession({
    subject: $("subject").value.trim(),
    topic: $("topic").value.trim(),
    minutes: Number($("minutes").value),
    study_date: $("date").value
  });
  $("subject").value = ""; $("topic").value = ""; $("minutes").value = "";
  render();
});
$("goal").addEventListener("change", () => {
  localStorage.setItem("goal", $("goal").value || 120);
  render();
});

/* ---------- auth ---------- */
async function initAuth() {
  const box = $("auth");
  if (!sb) { box.textContent = "Offline mode"; return true; }
  const { data } = await sb.auth.getSession();
  user = data.session ? data.session.user : null;
  if (!user) {
    const b = document.createElement("button");
    b.textContent = "Sign in with Google";
    b.addEventListener("click", () =>
      sb.auth.signInWithOAuth({ provider: "google",
                                options: { redirectTo: window.location.href } }));
    box.appendChild(b);
    $("app").style.display = "none";
    return false;
  }
  const out = document.createElement("button");
  out.textContent = "Sign out (" + (user.email || "") + ")";
  out.addEventListener("click", async () => { await sb.auth.signOut(); location.reload(); });
  box.appendChild(out);
  return true;
}

(async function main() {
  $("date").value = todayStr();
  if (await initAuth()) render();
})();
