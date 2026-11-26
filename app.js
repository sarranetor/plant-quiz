import { SAMPLES } from "./samples.js";
import { saveTest, listTests, deleteTest, clearAll, exportJSON } from "./db.js";

const view = document.getElementById("view");
const tabs = document.getElementById("tabs");

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const shuffle = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const fmtDate = (ts) => new Date(ts).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });

/* ---------- Quiz ---------- */
let quiz = null; // { startedAt, index, answers: [], options: [] }

function renderQuizStart() {
  quiz = null;
  view.innerHTML = `
    <h1>Plant Quiz</h1>
    <div class="card">
      <p>${SAMPLES.length} samples are on the board. For each sample, pick the plant you see.</p>
    </div>
    <button class="btn primary" id="start">Start form</button>`;
  document.getElementById("start").onclick = () => {
    quiz = { startedAt: Date.now(), index: 0, answers: [] };
    renderQuestion();
  };
}

function renderQuestion() {
  const s = SAMPLES[quiz.index];
  const options = shuffle(s.options);
  const pct = (quiz.index / SAMPLES.length) * 100;
  view.innerHTML = `
    <div class="muted">Sample ${quiz.index + 1} of ${SAMPLES.length}</div>
    <div class="progress"><div style="width:${pct}%"></div></div>
    <img class="sample-img" src="${esc(s.image)}" alt="Sample ${s.id}">
    <div id="opts">${options.map((o) => `<button class="btn" data-o="${esc(o)}">${esc(o)}</button>`).join("")}</div>`;
  view.querySelectorAll("#opts .btn").forEach((b) => {
    b.onclick = () => {
      const chosen = b.dataset.o;
      quiz.answers.push({ sampleId: s.id, chosen, correct: chosen === s.name });
      quiz.index++;
      quiz.index < SAMPLES.length ? renderQuestion() : renderQuizDone();
    };
  });
  view.scrollTop = 0;
}

function renderQuizDone() {
  const score = quiz.answers.filter((a) => a.correct).length;
  view.innerHTML = `
    <h1 class="center">Done</h1>
    <div class="card center">
      <div class="muted">Score</div>
      <div style="font-size:64px;font-weight:700">${score} / ${SAMPLES.length}</div>
    </div>
    <button class="btn primary" id="save">Save result</button>
    <button class="btn danger" id="discard">Discard</button>`;
  document.getElementById("save").onclick = async () => {
    const test = { id: crypto.randomUUID(), startedAt: quiz.startedAt, finishedAt: Date.now(), answers: quiz.answers, score };
    await saveTest(test);
    view.innerHTML = `
      <h1 class="center">Saved</h1>
      <p class="center muted">Thank you.</p>
      <button class="btn primary" id="again">New form</button>`;
    document.getElementById("again").onclick = renderQuizStart;
  };
  document.getElementById("discard").onclick = renderQuizStart;
}

/* ---------- Stats ---------- */
async function renderStats() {
  const tests = await listTests();
  if (!tests.length) {
    view.innerHTML = `<h1>Stats</h1><div class="card muted">No saved tests yet.</div>`;
    return;
  }
  const scores = tests.map((t) => t.score);
  const avg = scores.reduce((a, b) => a + b, 0) / scores.length;

  // Per sample correct / wrong
  const per = SAMPLES.map((s) => ({ s, good: 0, bad: 0 }));
  for (const t of tests) {
    for (const a of t.answers) {
      const row = per.find((p) => p.s.id === a.sampleId);
      if (!row) continue;
      a.correct ? row.good++ : row.bad++;
    }
  }
  const bars = per.map(({ s, good, bad }) => {
    const total = good + bad || 1;
    return `<div class="bar-row">
      <div>${s.id}. ${esc(s.name)}</div>
      <div class="bar"><div class="good" style="width:${(good / total) * 100}%"></div><div class="bad" style="width:${(bad / total) * 100}%"></div></div>
      <div class="muted">${good}/${good + bad}</div>
    </div>`;
  }).join("");

  // Score distribution 0..N
  const dist = Array.from({ length: SAMPLES.length + 1 }, () => 0);
  scores.forEach((sc) => dist[sc]++);
  const max = Math.max(...dist, 1);
  const cols = dist.map((n, i) => `<div class="col"><em>${n || ""}</em><div style="height:${(n / max) * 100}%"></div><small>${i}</small></div>`).join("");

  view.innerHTML = `
    <h1>Stats</h1>
    <div class="tiles">
      <div class="tile"><b>${tests.length}</b><span>tests</span></div>
      <div class="tile"><b>${avg.toFixed(1)}</b><span>average score</span></div>
      <div class="tile"><b>${Math.max(...scores)}</b><span>best</span></div>
      <div class="tile"><b>${Math.min(...scores)}</b><span>worst</span></div>
    </div>
    <h2>Correct vs wrong per sample</h2>
    <div class="legend"><span><i style="background:var(--good)"></i>Correct</span><span><i style="background:var(--bad)"></i>Wrong</span></div>
    <div class="card">${bars}</div>
    <h2>Tests by score</h2>
    <div class="card"><div class="cols">${cols}</div></div>`;
}

/* ---------- Dev ---------- */
async function renderDev() {
  const tests = await listTests();
  view.innerHTML = `
    <h1>Dev</h1>
    <div class="card">
      <button class="btn" id="export">Export JSON backup</button>
      <button class="btn danger" id="clear" ${tests.length ? "" : "disabled"}>Delete all tests</button>
    </div>
    <h2>Saved tests (${tests.length})</h2>
    <div class="card">
      ${tests.length ? tests.map((t) => `
        <div class="row">
          <div><b>${t.score} / ${SAMPLES.length}</b><div class="muted">${esc(fmtDate(t.finishedAt))}</div></div>
          <button class="btn small danger" data-id="${esc(t.id)}">Delete</button>
        </div>`).join("") : `<span class="muted">Nothing saved.</span>`}
    </div>`;

  view.querySelectorAll("button[data-id]").forEach((b) => {
    b.onclick = async () => {
      if (!confirm("Delete this test?")) return;
      await deleteTest(b.dataset.id);
      renderDev();
    };
  });
  document.getElementById("clear").onclick = async () => {
    if (!confirm(`Delete all ${tests.length} tests? This cannot be undone.`)) return;
    await clearAll();
    renderDev();
  };
  document.getElementById("export").onclick = async () => {
    const text = await exportJSON();
    const file = new File([text], `plant-quiz-${new Date().toISOString().slice(0, 10)}.json`, { type: "application/json" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === "AbortError") return; }
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(file);
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
}

/* ---------- Router ---------- */
const routes = {
  quiz: () => (quiz && quiz.index < SAMPLES.length ? renderQuestion() : renderQuizStart()),
  stats: renderStats,
  dev: renderDev
};

function go(tab) {
  tabs.querySelectorAll("button").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
  routes[tab]();
}
tabs.addEventListener("click", (e) => {
  const b = e.target.closest("button[data-tab]");
  if (b) go(b.dataset.tab);
});

go("quiz");

if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
