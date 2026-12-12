// Deck engine. Offline, no dependencies.
// Keys: → ↓ PageDown Space Enter = next · ← ↑ PageUp Backspace = previous · Home/End
//       F = fullscreen · B or . = black screen · P = presenter window · number + G = go to slide
(function () {
  const cfg = window.DECK || { blocks: [], start: "" };
  const deck = document.getElementById("deck");
  const slides = Array.from(deck.querySelectorAll(".slide"));
  const total = slides.length;
  const isPresenter = new URLSearchParams(location.search).has("presenter");
  let i = Math.min(Math.max(parseInt(location.hash.slice(1), 10) - 1 || 0, 0), total - 1);
  let presenterWin = null;
  let typed = "";

  const blockOf = (s) => cfg.blocks.find((b) => String(b.n) === s.dataset.block);

  slides.forEach((s, k) => {
    const b = blockOf(s);
    if (!s.dataset.foot) s.dataset.foot = (b ? `${b.n} · ${b.name}` : cfg.title || "") + `     ${k + 1} / ${total}`;
  });

  function fit() {
    const sc = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
    deck.style.transform = `scale(${sc}) translate(-50%, -50%)`;
    deck.style.transformOrigin = "0 0";
    deck.style.left = "50%";
    deck.style.top = "50%";
  }

  function show(n, fromPeer) {
    i = Math.min(Math.max(n, 0), total - 1);
    slides.forEach((s, k) => s.classList.toggle("active", k === i));
    const bar = document.getElementById("progress");
    if (bar) bar.style.width = `${((i + 1) / total) * 100}%`;
    if (!isPresenter) history.replaceState(null, "", `#${i + 1}`);
    if (isPresenter) renderPresenter();
    if (!fromPeer) send({ type: "go", i });
  }

  function send(msg) {
    try {
      if (isPresenter && window.opener) window.opener.postMessage(msg, "*");
      if (!isPresenter && presenterWin && !presenterWin.closed) presenterWin.postMessage(msg, "*");
    } catch (_) { /* window closed */ }
  }

  window.addEventListener("message", (e) => {
    if (e.data && e.data.type === "go") show(e.data.i, true);
    if (e.data && e.data.type === "hello" && !isPresenter) send({ type: "go", i });
    if (e.data && e.data.type === "black" && !isPresenter) document.body.classList.toggle("black");
  });

  document.addEventListener("keydown", (e) => {
    const k = e.key;
    if (/^\d$/.test(k)) { typed += k; return; }
    if ((k === "g" || k === "G") && typed) { show(parseInt(typed, 10) - 1); typed = ""; return; }
    typed = "";
    if (["ArrowRight", "ArrowDown", "PageDown", " ", "Enter"].includes(k)) { e.preventDefault(); show(i + 1); }
    else if (["ArrowLeft", "ArrowUp", "PageUp", "Backspace"].includes(k)) { e.preventDefault(); show(i - 1); }
    else if (k === "Home") show(0);
    else if (k === "End") show(total - 1);
    else if (k === "f" || k === "F") {
      if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
      else document.exitFullscreen();
    }
    else if (k === "b" || k === "B" || k === ".") { if (!isPresenter) document.body.classList.toggle("black"); send({ type: "black" }); }
    else if ((k === "p" || k === "P") && !isPresenter) openPresenter();
    else if ((k === "t" || k === "T") && isPresenter) { startTime = Date.now(); }
  });

  // Click on the right two thirds = next, left third = previous (useful without a clicker).
  deck.addEventListener("click", (e) => {
    const x = e.clientX / window.innerWidth;
    show(x < 0.33 ? i - 1 : i + 1);
  });

  function openPresenter() {
    const url = location.href.split("#")[0].split("?")[0] + "?presenter#" + (i + 1);
    presenterWin = window.open(url, "deck-presenter", "width=1280,height=800");
  }

  // ---------- Presenter view ----------
  let startTime = Date.now();
  const pad = (n) => String(n).padStart(2, "0");
  const mmss = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return `${pad(Math.floor(s / 60))}:${pad(s % 60)}`; };

  function plannedStart(blockN) {
    // minutes from the start of the session to the start of block N
    let m = 0;
    for (const b of cfg.blocks) { if (b.n === blockN) break; m += b.min; }
    return m;
  }
  function clockAt(minFromStart) {
    if (!cfg.start) return "";
    const [h, m] = cfg.start.split(":").map(Number);
    const t = h * 60 + m + minFromStart;
    return `${pad(Math.floor(t / 60) % 24)}:${pad(t % 60)}`;
  }

  function frame(el, slide) {
    el.innerHTML = "";
    if (!slide) { el.style.height = "0"; return; }
    const w = el.clientWidth;
    const sc = w / 1280;
    el.style.height = `${720 * sc}px`;
    const c = slide.cloneNode(true);
    c.classList.add("active");
    c.style.transform = `scale(${sc})`;
    el.appendChild(c);
  }

  function renderPresenter() {
    const cur = slides[i];
    frame(document.getElementById("pv-cur"), cur);
    frame(document.getElementById("pv-next"), slides[i + 1]);
    const notes = cur.querySelector("aside.notes");
    document.getElementById("pv-notes").innerHTML = notes ? notes.innerHTML : "<p class='muted'>Sin notas.</p>";
    const b = blockOf(cur);
    document.getElementById("pv-block").textContent = b ? `Bloque ${b.n} · ${b.name} · ${b.min}' · empieza ${clockAt(plannedStart(b.n))}` : "";
    document.getElementById("pv-count").textContent = `${i + 1} / ${total}`;
  }

  function tick() {
    const now = new Date();
    document.getElementById("pv-clock").textContent = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
    const el = Date.now() - startTime;
    const elEl = document.getElementById("pv-elapsed");
    elEl.textContent = `llevas ${mmss(el)}`;
    const b = blockOf(slides[i]);
    if (b) {
      const endMin = plannedStart(b.n) + b.min;
      const late = el / 60000 > endMin;
      elEl.classList.toggle("over", late);
    }
  }

  if (isPresenter) {
    document.body.classList.add("presenter");
    const p = document.createElement("div");
    p.id = "presenter";
    p.innerHTML = `
      <div class="bar"><span class="clock" id="pv-clock"></span><span id="pv-elapsed"></span>
        <span class="block" id="pv-block"></span><span id="pv-count" style="margin-left:auto"></span></div>
      <div class="views"><div class="label">Ahora</div><div class="frame" id="pv-cur"></div>
        <div class="label">Siguiente</div><div class="frame" id="pv-next" style="width:60%"></div></div>
      <div class="notes" id="pv-notes"></div>`;
    document.body.appendChild(p);
    window.addEventListener("resize", renderPresenter);
    setInterval(tick, 1000);
    show(i, true);
    tick();
    if (window.opener) window.opener.postMessage({ type: "hello" }, "*");
  } else {
    window.addEventListener("resize", fit);
    fit();
    setTimeout(() => document.body.classList.add("started"), 6000);
    show(i, true);
  }
})();
