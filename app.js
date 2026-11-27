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
const fmtDate = (ts) => new Date(ts).toLocaleString("it-IT", { dateStyle: "medium", timeStyle: "short" });

/* ---------- Quiz ---------- */
let quiz = null; // { startedAt, index, answers: [], options: [] }

function renderQuizStart() {
  quiz = null;
  view.innerHTML = `
    <h1>Quiz delle piante</h1>
    <div class="card">
      <p>Sulla tavola ci sono ${SAMPLES.length} campioni. Per ognuno, scegli la pianta che vedi.</p>
    </div>
    <button class="btn primary" id="start">Inizia il test</button>`;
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
    <div class="quiz-head"><span class="muted">Campione</span><span class="count">${quiz.index + 1} / ${SAMPLES.length}</span></div>
    <div class="progress"><div style="width:${pct}%"></div></div>
    <div class="quiz-grid">
      <img class="sample-img" src="${esc(s.image)}" alt="Campione ${s.id}">
      <div id="opts">${options.map((o, i) => `<button class="btn" data-o="${esc(o)}"><span class="letter">${"ABCD"[i] ?? i + 1}</span>${esc(o)}</button>`).join("")}</div>
    </div>`;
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
    <h1 class="center">Fatto</h1>
    <div class="card center">
      <div class="muted">Punteggio</div>
      <div style="font-size:64px;font-weight:700">${score} / ${SAMPLES.length}</div>
    </div>
    <button class="btn primary" id="save">Salva risultato</button>
    <button class="btn danger" id="discard">Scarta</button>`;
  document.getElementById("save").onclick = async () => {
    const test = { id: crypto.randomUUID(), startedAt: quiz.startedAt, finishedAt: Date.now(), answers: quiz.answers, score };
    await saveTest(test);
    view.innerHTML = `
      <h1 class="center">Salvato</h1>
      <p class="center muted">Grazie.</p>
      <button class="btn primary" id="again">Nuovo test</button>`;
    document.getElementById("again").onclick = renderQuizStart;
  };
  document.getElementById("discard").onclick = renderQuizStart;
}

/* ---------- Stats ---------- */
async function renderStats() {
  const tests = await listTests();
  if (!tests.length) {
    view.innerHTML = `<h1>Statistiche</h1><div class="card muted">Nessun test salvato.</div>`;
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
    <h1>Statistiche</h1>
    <div class="tiles">
      <div class="tile"><b>${tests.length}</b><span>test</span></div>
      <div class="tile"><b>${avg.toFixed(1).replace(".", ",")}</b><span>punteggio medio</span></div>
      <div class="tile"><b>${Math.max(...scores)}</b><span>migliore</span></div>
      <div class="tile"><b>${Math.min(...scores)}</b><span>peggiore</span></div>
    </div>
    <h2>Giuste e sbagliate per campione</h2>
    <div class="legend"><span><i style="background:var(--good)"></i>Giuste</span><span><i style="background:var(--bad)"></i>Sbagliate</span></div>
    <div class="card">${bars}</div>
    <h2>Test per punteggio</h2>
    <div class="card"><div class="cols">${cols}</div></div>`;
}

/* ---------- Dev ---------- */
async function renderDev() {
  const tests = await listTests();
  view.innerHTML = `
    <h1>Sviluppatore</h1>
    <div class="card">
      <button class="btn" id="export">Esporta backup JSON</button>
      <button class="btn danger" id="clear" ${tests.length ? "" : "disabled"}>Elimina tutti i test</button>
    </div>
    <h2>Test salvati (${tests.length})</h2>
    <div class="card">
      ${tests.length ? tests.map((t) => `
        <div class="row">
          <div><b>${t.score} / ${SAMPLES.length}</b><div class="muted">${esc(fmtDate(t.finishedAt))}</div></div>
          <button class="btn small danger" data-id="${esc(t.id)}">Elimina</button>
        </div>`).join("") : `<span class="muted">Niente di salvato.</span>`}
    </div>`;

  view.querySelectorAll("button[data-id]").forEach((b) => {
    b.onclick = async () => {
      if (!confirm("Eliminare questo test?")) return;
      await deleteTest(b.dataset.id);
      renderDev();
    };
  });
  document.getElementById("clear").onclick = async () => {
    if (!confirm(`Eliminare tutti i ${tests.length} test? Non si può annullare.`)) return;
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
  document.body.classList.toggle("quiz-mode", tab === "quiz");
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
