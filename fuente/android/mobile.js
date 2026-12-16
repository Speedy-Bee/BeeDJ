/* ---------------- BeeDJ Piloto: interfaz para celular ---------------- */
const Mobile = {
  SEL: { source: "apSource", order: "apOrder", style: "apStyle", len: "apLen", trans: "apTrans", party: "apParty", genre: "apNetGenre" },
  KEY: { source: "source", order: "order", style: "style", len: "len", trans: "trans", party: "party", genre: "netGenre" },
  last: {}, tab: "vSearch",
  boot() {
    document.documentElement.classList.add("mobile");
    document.body.append($("#toast"), $("#dlg"));
    $("#mStartBtn").addEventListener("click", () => this.go());
  },
  async go() {
    $("#mStartBtn").disabled = true;
    await start();
    $("#mStage").append($("#djStage"));
    $("#apSource").append(new Option("Una de mis listas", "pl"));
    if (!AutoDJ.cfg.plId) AutoDJ.cfg.plId = "__off";
    if (!prefs.auto || !["net", "pl"].includes(AutoDJ.cfg.source)) this.set("source", "net");   // en el celular: internet o una lista
    else { $("#apSource").value = AutoDJ.cfg.source; }
    Sheet.init(); await Music.init();
    this.build();
    document.documentElement.classList.add("ready");
    setInterval(() => this.sync(), 250);
    this.sync(true);
    if (window.AndroidBee) try { AndroidBee.ready(); } catch (e) {}
  },
  set(k, v) {
    const el = $("#" + this.SEL[k]); if (!el) return;
    el.value = v; el.dispatchEvent(new Event("change"));
    this.marks();
  },
  build() {
    $("#mGenres").innerHTML = Online.GENRES.map(([g, l]) => `<button data-g="${g}">${g ? l : "Todos"}</button>`).join("");
    $$("#mGenres button").forEach(b => b.addEventListener("click", () => this.set("genre", b.dataset.g)));
    $$("#m .seg").forEach(s => $$("button", s).forEach(b => b.addEventListener("click", () => this.set(s.dataset.k, b.dataset.v))));
    $("#mGo").addEventListener("click", () => AutoDJ.toggle());
    $("#mMix").addEventListener("click", () => AutoDJ.mixNow());
    $("#mOther").addEventListener("click", () => AutoDJ.other());
    $("#mPlChips").addEventListener("click", e => { const b = e.target.closest("[data-pl]"); if (!b) return; Music.pilot(b.dataset.pl); });
    this.marks();
  },
  marks() {
    const c = AutoDJ.cfg;
    $$("#m .seg").forEach(s => $$("button", s).forEach(b => b.classList.toggle("on", String(c[this.KEY[s.dataset.k]]) === b.dataset.v)));
    $$("#mGenres button").forEach(b => b.classList.toggle("on", b.dataset.g === c.netGenre));
    $("#mNetBox").style.display = c.source === "net" ? "" : "none";
    $("#mPlBox").style.display = c.source === "pl" ? "" : "none";
    if (c.source === "pl") {
      const ids = ["__off", ...Store.lists.map(l => l.id)];
      const html = ids.map(id => { const n = Lists.tracks(id).filter(t => Store.playable(t)).length; return `<button data-pl="${esc(id)}" class="${c.plId === id ? "on" : ""}">${esc(Lists.name(id))} <small>${n}</small></button>`; }).join("");
      if (this._plHtml !== html) { this._plHtml = html; $("#mPlChips").innerHTML = html; }
    }
  },
  sync(force) {
    const on = AutoDJ.on, A = decks[AutoDJ.cur], m = AutoDJ.mix;
    const cur = m ? m.A : A, curT = cur && cur.track, nextT = m ? m.B.track : AutoDJ.next;
    const txt = (id, s) => { const el = $("#" + id); if (el.textContent !== s) el.textContent = s; };
    const go = $("#mGo"); go.classList.toggle("on", on); txt("mGo", on ? "■ DETENER PILOTO" : "▶ ACTIVAR PILOTO");
    const live = $("#mLive"); live.classList.toggle("on", on && !m); live.classList.toggle("mix", !!m);
    let state = "APAGADO", when = "—";
    if (on) {
      if (AutoDJ.phase === "starting") state = "BUSCANDO MÚSICA…";
      else if (m) { state = "MEZCLANDO"; when = m.type === "blend" ? "ahora" : "eco…"; }
      else if (!A.playing) state = "EN PAUSA";
      else state = "SONANDO";
      if (!m && AutoDJ.preparing) when = "eligiendo…";
      else if (!m && AutoDJ.plan && A.playing) when = fmtTime(Math.max(0, (AutoDJ.plan.mixAt - A.pos) / A.rate), false);
    }
    txt("mState", state); txt("mIn", when);
    if (curT && (on || cur.playing)) { txt("mNow", curT.title || "—"); txt("mNowA", curT.artist || ""); }
    else if (!on) { txt("mNow", "Elegí un estilo y tocá Activar"); txt("mNowA", ""); }
    txt("mNext", on ? (nextT ? (nextT.artist ? nextT.artist + " – " : "") + nextT.title : (AutoDJ.preparing ? "Cargando el próximo tema…" : "—")) : "—");
    const d = cur && cur.buf ? cur.buf.duration : 0, p = d ? Math.min(cur.pos, d) : 0;
    $("#mProg").style.width = (d ? p / d * 100 : 0).toFixed(2) + "%";
    txt("mEl", fmtTime(p, false)); txt("mRem", "-" + fmtTime(Math.max(0, d - p), false));
    txt("mBpm", cur && cur.bpm ? cur.effBpm.toFixed(1) + " BPM" : "— BPM");
    $("#mXf").style.left = (Mixer.x * 100).toFixed(1) + "%";
    $("#mMix").disabled = !on || !!m || !AutoDJ.plan; $("#mOther").disabled = !on || !!m || AutoDJ.preparing;
    Music.sync(); YTM.sync();
    // aviso a Android: notificación y mantener el sonido con la pantalla apagada (piloto o reproductor)
    const pc = Player.cur, pl = Player.playing;
    const nt = on ? curT : pc, nm = t => t ? (t.artist ? t.artist + " – " : "") + t.title : "";
    const yt = !on && !pl && YTM.playing;
    const alive = on || pl || yt, title = yt ? YTM.title : nm(nt), st = on ? "PILOTO · " + state : pl ? "REPRODUCIENDO" : yt ? "YOUTUBE" : "";
    const sig = alive + "|" + title + "|" + st;
    if (window.AndroidBee && (force || sig !== this.last.sig)) { this.last.sig = sig; try { AndroidBee.update(alive, title, st); } catch (e) {} }
    if (force) this.marks();
  },
};
