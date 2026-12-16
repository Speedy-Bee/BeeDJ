/* ---------------- BeeDJ en el celular: búsqueda, listas, descargas y reproductor ---------------- */

/* ---- almacenamiento: temas guardados, audio descargado, portadas y listas ---- */
const Store = {
  db: null, meta: new Map(), lists: [], objs: new Map(), artUrls: new Map(), dl: new Map(), dlQueue: [], dlBusy: 0,
  open() {
    return new Promise(res => {
      try {
        const r = indexedDB.open("beedj-music", 1);
        r.onupgradeneeded = () => { const d = r.result; for (const s of ["tracks", "audio", "art", "lists"]) d.createObjectStore(s); };
        r.onsuccess = () => { this.db = r.result; res(true); };
        r.onerror = () => res(false);
      } catch (e) { res(false); }
    });
  },
  op(store, mode, fn) {
    return new Promise(res => {
      if (!this.db) return res(undefined);
      try { const tx = this.db.transaction(store, mode), rq = fn(tx.objectStore(store)); tx.oncomplete = () => res(rq && rq.result); tx.onerror = tx.onabort = () => res(undefined); }
      catch (e) { res(undefined); }
    });
  },
  put(store, k, v) { return this.op(store, "readwrite", s => s.put(v, k)); },
  del(store, k) { return this.op(store, "readwrite", s => s.delete(k)); },
  all(store) {
    return new Promise(res => {
      const m = new Map(); if (!this.db) return res(m);
      try { const rq = this.db.transaction(store, "readonly").objectStore(store).openCursor(); rq.onsuccess = () => { const c = rq.result; if (c) { m.set(c.key, c.value); c.continue(); } else res(m); }; rq.onerror = () => res(m); }
      catch (e) { res(m); }
    });
  },
  async init() {
    await this.open();
    this.meta = await this.all("tracks");
    this.lists = [...(await this.all("lists")).values()].sort((a, b) => a.created - b.created);
    (await this.all("art")).forEach((b, id) => { try { this.artUrls.set(id, URL.createObjectURL(b)); } catch (e) {} });
    for (const m of this.meta.values()) this.obj(m);
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}
  },
  pick(t) {
    const old = this.meta.get(t.id) || {};
    return { id: t.id, src: t.local ? "local" : "au", title: t.title || "", artist: t.artist || "", duration: t.duration || old.duration || 0, genre: t.genre || "",
      art: t.art || old.art || "", auId: t.auId || "", urls: t.urls || [], link: t.link || "", name: t.name || "", offline: !!old.offline, size: old.size || 0, added: old.added || Date.now() };
  },
  remember(t) { const m = this.pick(t); this.meta.set(t.id, m); this.put("tracks", t.id, m); return m; },
  obj(m) {
    if (m.src === "au") {
      let t = Online.map.get(m.id);
      if (!t) { t = { id: m.id, key: m.id, online: true, auId: m.auId, name: m.name || (m.title + ".mp3") }; Online.map.set(m.id, t); }
      for (const k of ["title", "artist", "duration", "genre", "art", "urls", "link"]) if (t[k] == null || t[k] === "" || (Array.isArray(t[k]) && !t[k].length)) t[k] = m[k];
      return t;
    }
    let t = this.objs.get(m.id);
    if (!t) { t = { id: m.id, key: m.id, local: true, name: m.name, title: m.title, artist: m.artist, duration: m.duration, bpm: 0, firstBeat: 0 }; this.objs.set(m.id, t); }
    return t;
  },
  get(id) { const m = this.meta.get(id); return m ? this.obj(m) : (Online.map.get(id) || null); },
  isOff(id) { const m = this.meta.get(id); return !!(m && m.offline); },
  playable(t) { return !!t && (this.isOff(t.id) || (navigator.onLine && !t.local)); },
  art(t) { return (t && (this.artUrls.get(t.id) || t.art)) || ""; },
  async file(id) {
    if (!this.isOff(id)) return null;
    const b = await this.op("audio", "readonly", s => s.get(id)); if (!b) return null;
    const m = this.meta.get(id) || {};
    return new File([b], m.name || "tema.mp3", { type: b.type || "audio/mpeg" });
  },
  /* ---- descargas (de a dos por vez) ---- */
  download(t) {
    if (!t || t.local || this.isOff(t.id) || this.dl.has(t.id)) return;
    this.remember(t); this.dl.set(t.id, 0); this.dlQueue.push(t); this.pump(); Music.refresh();
  },
  pump() {
    while (this.dlBusy < 2 && this.dlQueue.length) {
      const t = this.dlQueue.shift(); this.dlBusy++;
      this.fetchOne(t).finally(() => { this.dlBusy--; this.pump(); });
    }
  },
  async fetchOne(t) {
    try {
      if (!navigator.onLine) throw new Error("sin internet");
      const f = await Online.getFile(t, p => { this.dl.set(t.id, p); Music.dlProg(t.id, p); });
      await this.put("audio", t.id, new Blob([f], { type: f.type || "audio/mpeg" }));
      if (t.art && !this.artUrls.has(t.id)) {
        try { const r = await fetch(t.art); if (r.ok) { const b = await r.blob(); await this.put("art", t.id, b); this.artUrls.set(t.id, URL.createObjectURL(b)); } } catch (e) {}
      }
      const m = this.pick(t); m.offline = true; m.size = f.size; this.meta.set(t.id, m); await this.put("tracks", t.id, m);
    } catch (e) { toast(`No se pudo descargar "${t.title}"`); }
    this.dl.delete(t.id); Music.refresh();
  },
  async undownload(t) {
    const m = this.meta.get(t.id); if (!m) return;
    if (m.src === "local") return this.forget(t);
    await this.del("audio", t.id); await this.del("art", t.id);
    if (this.artUrls.has(t.id)) { URL.revokeObjectURL(this.artUrls.get(t.id)); this.artUrls.delete(t.id); }
    m.offline = false; m.size = 0; await this.put("tracks", t.id, m); Music.refresh();
  },
  async forget(t) {           // borra por completo una canción del celular
    await this.del("audio", t.id); await this.del("art", t.id); await this.del("tracks", t.id);
    this.meta.delete(t.id); this.objs.delete(t.id);
    for (const l of this.lists) { const i = l.ids.indexOf(t.id); if (i >= 0) { l.ids.splice(i, 1); await this.put("lists", l.id, l); } }
    Music.refresh();
  },
  /* ---- canciones del celular: se copian dentro de la app y quedan para siempre ---- */
  async addLocal(files) {
    const out = [];
    for (const f of files) {
      if (!(AUDIO_EXT.test(f.name) || /^audio\//.test(f.type))) continue;
      const dup = [...this.meta.values()].find(m => m.src === "local" && m.name === f.name && m.size === f.size);
      if (dup) { out.push(this.obj(dup)); continue; }
      let tags = {}; try { tags = await readTags(f); } catch (e) {}
      const id = "lc:" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
      const m = { id, src: "local", title: tags.title || f.name.replace(/\.[^.]+$/, ""), artist: tags.artist || "", duration: 0, genre: "", art: "", auId: "", urls: [], link: "",
        name: f.name, offline: true, size: f.size, added: Date.now() };
      await this.put("audio", id, new Blob([f], { type: f.type || "audio/mpeg" }));
      await this.put("tracks", id, m); this.meta.set(id, m);
      out.push(this.obj(m));
    }
    return out;
  },
  async usage() {
    let n = 0, bytes = 0;
    for (const m of this.meta.values()) if (m.offline) { n++; bytes += m.size || 0; }
    let free = 0; try { const e = await navigator.storage.estimate(); free = Math.max(0, (e.quota || 0) - (e.usage || 0)); } catch (e) {}
    return { n, bytes, free };
  },
};

/* ---- listas ---- */
const Lists = {
  get(id) { return Store.lists.find(l => l.id === id); },
  async create(name) {
    const l = { id: "pl" + Date.now().toString(36), name: name.trim() || "Mi lista", ids: [], created: Date.now() };
    Store.lists.push(l); await Store.put("lists", l.id, l); return l;
  },
  save(l) { return Store.put("lists", l.id, l); },
  async add(l, tracks) {
    let n = 0;
    for (const t of tracks) { if (!t) continue; if (!Store.meta.has(t.id)) Store.remember(t); if (!l.ids.includes(t.id)) { l.ids.push(t.id); n++; } }
    await this.save(l); return n;
  },
  async removeAt(l, i) { l.ids.splice(i, 1); await this.save(l); },
  async move(l, i, d) { const j = i + d; if (j < 0 || j >= l.ids.length) return; [l.ids[i], l.ids[j]] = [l.ids[j], l.ids[i]]; await this.save(l); },
  async drop(l) { Store.lists = Store.lists.filter(x => x !== l); await Store.del("lists", l.id); },
  tracks(id) {
    if (id === "__off") return [...Store.meta.values()].filter(m => m.offline).sort((a, b) => b.added - a.added).map(m => Store.obj(m));
    if (id === "__q") return Player.queue.slice();
    const l = this.get(id); return l ? l.ids.map(i => Store.get(i)).filter(Boolean) : [];
  },
  name(id) { return id === "__off" ? "Descargadas" : id === "__q" ? "Lo que está sonando" : (this.get(id) || {}).name || "Lista"; },
};

/* ---- reproductor (como Spotify): cola, aleatorio, repetir ---- */
const Player = {
  el: null, queue: [], order: [], i: 0, shuffle: false, repeat: "off", ctx: null, url: null, errs: 0, cur: null,
  init() {
    const a = this.el = new Audio(); a.preload = "auto";
    a.addEventListener("ended", () => this.ended());
    a.addEventListener("error", () => { if (this.cur && a.src) this.skip(`No se pudo reproducir "${this.cur.title}"`); });
    a.addEventListener("playing", () => { this.errs = 0; Music.refresh(); });
    a.addEventListener("pause", () => Music.refresh());
    a.addEventListener("loadedmetadata", () => { if (this.cur && isFinite(a.duration) && !this.cur.duration) this.cur.duration = a.duration; });
    this.shuffle = !!prefs.shuf; this.repeat = prefs.rep || "off";
    const ms = navigator.mediaSession;
    if (ms) try {
      ms.setActionHandler("play", () => this.toggle(true)); ms.setActionHandler("pause", () => this.toggle(false));
      ms.setActionHandler("nexttrack", () => this.next()); ms.setActionHandler("previoustrack", () => this.prev());
    } catch (e) {}
  },
  get playing() { return !!this.cur && !this.el.paused; },
  play(list, start, ctx) {
    if (!list.length) return;
    this.queue = list.slice(); this.ctx = ctx || null; this.makeOrder(start || 0); this.errs = 0; this.load();
  },
  makeOrder(start) {
    const n = this.queue.length, idx = [...Array(n).keys()];
    if (this.shuffle) {
      const rest = idx.filter(i => i !== start);
      for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
      this.order = [start, ...rest]; this.i = 0;
    } else { this.order = idx; this.i = start; }
  },
  current() { return this.queue[this.order[this.i]] || null; },
  async load() {
    const t = this.current(); if (!t) return;
    this.cur = t;
    if (AutoDJ.on) AutoDJ.stop();
    decks.forEach(d => { if (d.playing) d.pause(); });
    const f = await Store.file(t.id);
    if (this.cur !== t) return;
    let src;
    if (f) { if (this.url) URL.revokeObjectURL(this.url); this.url = src = URL.createObjectURL(f); }
    else if (t.local) return this.skip(`No encuentro "${t.title}" en el celular`);
    else if (!navigator.onLine) return this.skip(`"${t.title}" no está descargada`);
    else src = `${Online.host || Online.HOSTS[0]}/tracks/${encodeURIComponent(t.auId)}/stream?app_name=${Online.APP}`;
    this.el.src = src;
    this.el.play().catch(() => {});
    this.media(t); Music.refresh();
  },
  skip(msg) {
    this.errs++; toast(msg);
    if (this.errs >= Math.min(this.queue.length, 8)) { this.el.pause(); this.errs = 0; Music.refresh(); return; }
    setTimeout(() => this.next(true), 350);
  },
  ended() {
    if (this.repeat === "one") { this.el.currentTime = 0; this.el.play().catch(() => {}); return; }
    this.next(true);
  },
  next(auto) {
    if (!this.queue.length) return;
    if (this.i < this.order.length - 1) this.i++;
    else if (this.repeat === "all" || !auto) { if (this.shuffle) this.makeOrder(this.order[0]); this.i = 0; }
    else { this.el.pause(); this.el.currentTime = 0; Music.refresh(); return; }
    this.load();
  },
  prev() {
    if (!this.cur) return;
    if (this.el.currentTime > 3 || this.i === 0) { this.el.currentTime = 0; return; }
    this.i--; this.load();
  },
  toggle(force) {
    if (!this.cur) return;
    const want = force == null ? this.el.paused : force;
    if (want) { if (AutoDJ.on) AutoDJ.stop(); decks.forEach(d => { if (d.playing) d.pause(); }); this.el.play().catch(() => {}); }
    else this.el.pause();
  },
  pause() { if (this.el && !this.el.paused) this.el.pause(); },
  setShuffle() {
    this.shuffle = !this.shuffle; prefs.shuf = this.shuffle; savePrefs();
    if (this.queue.length) { const cur = this.order[this.i]; this.makeOrder(cur); }
    toast(this.shuffle ? "Aleatorio activado" : "Aleatorio desactivado"); Music.refresh();
  },
  setRepeat() {
    this.repeat = { off: "all", all: "one", one: "off" }[this.repeat]; prefs.rep = this.repeat; savePrefs();
    toast({ off: "Repetir desactivado", all: "Repetir la lista", one: "Repetir esta canción" }[this.repeat]); Music.refresh();
  },
  seek(frac) { if (this.cur && isFinite(this.el.duration)) this.el.currentTime = frac * this.el.duration; },
  media(t) {
    try {
      if (!navigator.mediaSession || !window.MediaMetadata) return;
      const a = Store.art(t);
      navigator.mediaSession.metadata = new MediaMetadata({ title: t.title || "", artist: t.artist || "", album: "BeeDJ", artwork: a ? [{ src: a, sizes: "150x150" }] : [] });
    } catch (e) {}
  },
};

/* ---- iconos ---- */
const IC = {
  search: '<svg viewBox="0 0 24 24" class="i"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/></svg>',
  lists: '<svg viewBox="0 0 24 24" class="i"><path d="M4 6h12M4 12h12M4 18h8"/><circle cx="18.5" cy="17.5" r="2.5"/><path d="M21 17.5V9l-3 1"/></svg>',
  bee: '<svg viewBox="0 0 24 24" class="i"><ellipse cx="12" cy="14" rx="5" ry="6"/><path d="M7.5 12.5h9M7.5 16h9"/><ellipse cx="7" cy="7.5" rx="3.5" ry="2.2" transform="rotate(-25 7 7.5)"/><ellipse cx="17" cy="7.5" rx="3.5" ry="2.2" transform="rotate(25 17 7.5)"/></svg>',
  play: '<svg viewBox="0 0 24 24" class="i fill"><path d="M7 4.5v15l13-7.5z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" class="i fill"><rect x="6" y="4.5" width="4.2" height="15" rx="1"/><rect x="13.8" y="4.5" width="4.2" height="15" rx="1"/></svg>',
  next: '<svg viewBox="0 0 24 24" class="i fill"><path d="M5 5v14l10-7z"/><rect x="16" y="5" width="3" height="14" rx="1"/></svg>',
  prev: '<svg viewBox="0 0 24 24" class="i fill"><path d="M19 5v14L9 12z"/><rect x="5" y="5" width="3" height="14" rx="1"/></svg>',
  shuffle: '<svg viewBox="0 0 24 24" class="i"><path d="M3 7h3.5c5 0 6 10 11 10H21M3 17h3.5c2 0 3.2-1.6 4.2-3.4M14 8.6C15 7.4 16 7 17.5 7H21M18 4l3 3-3 3M18 14l3 3-3 3"/></svg>',
  repeat: '<svg viewBox="0 0 24 24" class="i"><path d="M4 11V9a3 3 0 013-3h13M17 3l3 3-3 3M20 13v2a3 3 0 01-3 3H4M7 21l-3-3 3-3"/></svg>',
  dl: '<svg viewBox="0 0 24 24" class="i"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v8M8.5 12.5L12 16l3.5-3.5"/></svg>',
  ok: '<svg viewBox="0 0 24 24" class="i fill ok"><circle cx="12" cy="12" r="9.5"/><path d="M7.5 12.3l3 3 6-6.3" style="fill:none;stroke:#0D0C0A;stroke-width:2.4"/></svg>',
  more: '<svg viewBox="0 0 24 24" class="i fill"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>',
  down: '<svg viewBox="0 0 24 24" class="i"><path d="M5 9l7 7 7-7"/></svg>',
  yt: '<svg viewBox="0 0 24 24" class="i"><rect x="2.5" y="5.5" width="19" height="13" rx="4"/><path d="M10 9.2v5.6l4.8-2.8z" style="fill:currentColor;stroke:none"/></svg>',
  car: '<svg viewBox="0 0 24 24" class="i"><path d="M5 11l1.6-4.2A2 2 0 018.5 5.5h7a2 2 0 011.9 1.3L19 11"/><rect x="3" y="11" width="18" height="6" rx="2"/><path d="M6 17v2M18 17v2"/><circle cx="7.5" cy="14" r="1" style="fill:currentColor"/><circle cx="16.5" cy="14" r="1" style="fill:currentColor"/></svg>',
  plus: '<svg viewBox="0 0 24 24" class="i"><path d="M12 5v14M5 12h14"/></svg>',
};

/* ---- interfaz ---- */
const Music = {
  tab: "vSearch", views: {}, detail: null, lastSearch: null,
  async init() {
    await Store.init(); Player.init();
    $$("#nav button").forEach(b => { b.innerHTML = IC[b.dataset.i] + `<span>${b.dataset.l}</span>`; b.addEventListener("click", () => this.show(b.dataset.v)); });
    for (const [id, ic] of [["miPlay", "play"], ["miNext", "next"], ["fPrev", "prev"], ["fNext", "next"], ["fShuf", "shuffle"], ["fRep", "repeat"], ["fClose", "down"], ["fAdd", "plus"]]) $("#" + id).innerHTML = IC[ic];
    $("#sIcon").innerHTML = IC.search;
    // buscar
    $("#sForm").addEventListener("submit", e => { e.preventDefault(); $("#sQ").blur(); this.search($("#sQ").value.trim()); });
    $("#sQ").addEventListener("input", () => { if (!$("#sQ").value.trim()) this.genres(); });
    this.genres();
    // listas
    $("#lNew").addEventListener("click", async () => { const n = await Sheet.input("Nueva lista", "", "CREAR"); if (n == null) return; const l = await Lists.create(n || "Mi lista"); this.renderLists(); this.openList(l.id); });
    $("#lAddLocal").addEventListener("click", () => { this.localTarget = null; $("#mFile").click(); });
    $("#lAddLocal2").addEventListener("click", () => { this.localTarget = this.detail; $("#mFile").click(); });
    $("#lBack").addEventListener("click", () => this.closeList());
    $("#lPlay").addEventListener("click", () => this.playList(this.detail, false));
    $("#lShuf").addEventListener("click", () => this.playList(this.detail, true));
    $("#lPilot").addEventListener("click", () => this.pilot(this.detail));
    $("#lDl").addEventListener("click", () => { const ts = Lists.tracks(this.detail).filter(t => !t.local && !Store.isOff(t.id)); if (!ts.length) return toast("Ya está todo descargado"); if (!navigator.onLine) return toast("Necesitás internet para descargar"); ts.forEach(t => Store.download(t)); toast(`Descargando ${ts.length} canciones…`); });
    $("#lRen").addEventListener("click", async () => { const l = Lists.get(this.detail); if (!l) return; const n = await Sheet.input("Renombrar lista", l.name, "GUARDAR"); if (n == null || !n.trim()) return; l.name = n.trim(); await Lists.save(l); this.refresh(); });
    $("#lDel").addEventListener("click", async () => { const l = Lists.get(this.detail); if (!l) return; if (!(await ask(`¿Borrar la lista "${l.name}"? Las canciones descargadas siguen en "Descargadas".`))) return; await Lists.drop(l); this.closeList(); });
    $("#mFile").addEventListener("change", async e => {
      const files = [...e.target.files]; e.target.value = ""; if (!files.length) return;
      toast(`Guardando ${files.length} canciones en la app…`);
      const ts = await Store.addLocal(files);
      const l = Lists.get(this.localTarget); if (l && ts.length) await Lists.add(l, ts);
      toast(ts.length ? `${ts.length} canciones guardadas: se escuchan sin internet` : "No encontré archivos de audio"); this.refresh();
    });
    // filas: tocar = reproducir; botones = descargar / más
    for (const box of ["#sBody", "#lRows", "#lCards"]) $(box).addEventListener("click", e => this.rowClick(e, box));
    // mini y reproductor completo
    $("#miPlay").addEventListener("click", e => { e.stopPropagation(); Player.toggle(); });
    $("#miNext").addEventListener("click", e => { e.stopPropagation(); Player.next(); });
    $("#mini").addEventListener("click", () => $("#full").classList.add("on"));
    $("#fClose").addEventListener("click", () => $("#full").classList.remove("on"));
    $("#fPlay").addEventListener("click", () => Player.toggle());
    $("#fNext").addEventListener("click", () => Player.next());
    $("#fPrev").addEventListener("click", () => Player.prev());
    $("#fShuf").addEventListener("click", () => Player.setShuffle());
    $("#fRep").addEventListener("click", () => Player.setRepeat());
    $("#fAdd").addEventListener("click", () => Player.cur && Sheet.addTo([Player.cur]));
    $("#fDl").addEventListener("click", () => { const t = Player.cur; if (!t) return; Store.isOff(t.id) ? this.askUndownload(t) : Store.download(t); });
    $("#fPilot").addEventListener("click", () => { $("#full").classList.remove("on"); this.pilot(Player.ctx && Player.ctx.list || "__q"); });
    const sk = $("#fSeek");
    sk.addEventListener("input", () => { this.seeking = true; const d = Player.el.duration || 0; $("#fEl").textContent = fmtTime(sk.value / 1000 * d, false); });
    sk.addEventListener("change", () => { Player.seek(sk.value / 1000); this.seeking = false; });
    addEventListener("online", () => this.refresh()); addEventListener("offline", () => this.refresh());
    $(".ysi").innerHTML = IC.search;
    YTM.init();
    this.refresh();
  },
  show(v) {
    this.tab = v; Mobile.tab = v;
    document.documentElement.classList.toggle("drivetab", v === "vYT");
    $$("#m .view").forEach(x => x.classList.toggle("on", x.id === v));
    $$("#nav button").forEach(b => b.classList.toggle("on", b.dataset.v === v));
    if (v === "vLists") this.renderLists();
  },
  /* ---- filas de canciones ---- */
  row(t, i, opts = {}) {
    const off = Store.isOff(t.id), p = Store.dl.get(t.id), can = Store.playable(t), cur = Player.cur && Player.cur.id === t.id;
    const art = Store.art(t);
    const dl = t.local ? "" : p != null ? `<button class="dl busy" data-act="dl">${p}%</button>` : `<button class="dl${off ? " ok" : ""}" data-act="dl" aria-label="${off ? "Descargada" : "Descargar"}">${off ? IC.ok : IC.dl}</button>`;
    return `<div class="trow${can ? "" : " na"}${cur ? " cur" : ""}" data-i="${i}" data-id="${esc(t.id)}">
      <div class="art">${IC.bee}${art ? `<img src="${esc(art)}" alt="" loading="lazy" onerror="this.remove()">` : ""}</div>
      <div class="tm"><b>${esc(t.title)}</b><span>${off ? '<i class="offdot"></i>' : ""}${esc(t.artist || (t.local ? "Del celular" : ""))}${t.duration ? " · " + fmtTime(t.duration, false) : ""}</span></div>
      ${dl}<button class="mo" data-act="more" aria-label="Más">${IC.more}</button></div>`;
  },
  rows(box, tracks, ctx, empty) {
    this.views[box] = { tracks, ctx };
    const el = $(box);
    const head = el.querySelector(".rhead"); const headHTML = head ? head.outerHTML : "";
    el.innerHTML = headHTML + (tracks.length ? tracks.map((t, i) => this.row(t, i)).join("") : `<div class="empty">${empty || "No hay canciones."}</div>`);
  },
  async rowClick(e, box) {
    if (box === "#lCards") { const c = e.target.closest("[data-list]"); if (c) this.openList(c.dataset.list); return; }
    const g = e.target.closest("[data-genre]"); if (g) return this.browse(g.dataset.genre);
    if (e.target.closest("[data-back]")) { $("#sQ").value = ""; return this.genres(); }
    const r = e.target.closest(".trow"); if (!r) return;
    const v = this.views[box]; if (!v) return;
    const i = +r.dataset.i, t = v.tracks[i]; if (!t) return;
    const act = e.target.closest("[data-act]");
    if (act && act.dataset.act === "dl") { if (Store.dl.has(t.id)) return; return Store.isOff(t.id) ? this.askUndownload(t) : (navigator.onLine ? Store.download(t) : toast("Necesitás internet para descargar")); }
    if (act && act.dataset.act === "more") return this.more(t, i, v);
    if (!Store.playable(t)) return toast(navigator.onLine ? "No se puede reproducir" : "Sin internet: descargala para escucharla offline");
    Player.play(v.tracks, i, v.ctx);
  },
  async askUndownload(t) {
    const local = t.local;
    if (!(await ask(local ? `¿Borrar "${t.title}" de la app? Se quita de todas tus listas.` : `¿Quitar la descarga de "${t.title}"? Vas a poder escucharla solo con internet.`))) return;
    Store.undownload(t);
  },
  more(t, i, v) {
    const items = [{ label: "Reproducir", fn: () => Store.playable(t) ? Player.play(v.tracks, i, v.ctx) : toast("Sin internet: descargala primero") },
      { label: "Agregar a una lista…", fn: () => Sheet.addTo([t]) }];
    if (!t.local) items.push(Store.isOff(t.id) ? { label: "Quitar descarga", fn: () => this.askUndownload(t) } : { label: "Descargar para escuchar sin internet", fn: () => navigator.onLine ? Store.download(t) : toast("Necesitás internet para descargar") });
    if (AutoDJ.on) items.push({ label: "Que el piloto la toque a continuación", fn: () => AutoDJ.enqueue(t) });
    const l = v.ctx && Lists.get(v.ctx.list);
    if (l) {
      items.push({ label: "Subir", fn: async () => { await Lists.move(l, i, -1); this.refresh(); } }, { label: "Bajar", fn: async () => { await Lists.move(l, i, 1); this.refresh(); } });
      items.push({ label: "Quitar de esta lista", danger: true, fn: async () => { await Lists.removeAt(l, i); this.refresh(); } });
    }
    if (t.local) items.push({ label: "Borrar de la app", danger: true, fn: () => this.askUndownload(t) });
    if (t.link) items.push({ label: "Ver en Audius", fn: () => window.open(t.link, "_blank") });
    Sheet.menu(t.title, items);
  },
  dlProg(id, p) { $$(`.trow[data-id="${CSS.escape(id)}"] .dl`).forEach(b => { b.classList.add("busy"); b.textContent = p + "%"; }); },
  /* ---- buscar ---- */
  genres() {
    this.lastSearch = null;
    const colors = ["#F2B530", "#FF6B6B", "#4ECDC4", "#A06CD5", "#FF9F1C", "#3BE08A", "#2EC4F0", "#FF6FB5", "#5C7CFA", "#E8C547"];
    $("#sBody").innerHTML = `<div class="rhead">Explorar por estilo</div><div class="gtiles">${Online.GENRES.filter(g => g[0]).map(([g, l], i) =>
      `<button data-genre="${esc(g)}" style="--c:${colors[i % colors.length]}">${esc(l)}</button>`).join("")}</div>
      ${navigator.onLine ? "" : `<div class="empty">Sin internet. Tus canciones descargadas están en <b>Mis listas</b>.</div>`}`;
  },
  async search(q) {
    if (!q) return this.genres();
    if (!navigator.onLine) return toast("Sin internet: tus descargas están en Mis listas");
    this.lastSearch = q;
    $("#sBody").innerHTML = `<div class="rhead"><button data-back>←</button> Buscando “${esc(q)}”…</div>`;
    try {
      const r = await Online.search(q, "", 0, 0);
      if (this.lastSearch !== q) return;
      $("#sBody").innerHTML = `<div class="rhead"><button data-back>←</button> Resultados para “${esc(q)}”</div>`;
      this.rows("#sBody", r, { name: `Búsqueda: ${q}` }, "No encontré canciones con esa búsqueda.");
    } catch (e) { $("#sBody").innerHTML = `<div class="rhead"><button data-back>←</button> Sin conexión</div><div class="empty">No pude conectarme a internet. Probá de nuevo.</div>`; }
  },
  async browse(g) {
    if (!navigator.onLine) return toast("Sin internet: tus descargas están en Mis listas");
    const l = Online.label(g); this.lastSearch = "g:" + g;
    $("#sBody").innerHTML = `<div class="rhead"><button data-back>←</button> Cargando ${esc(l)}…</div>`;
    try {
      const r = await Online.trending(g, "week");
      if (this.lastSearch !== "g:" + g) return;
      $("#sBody").innerHTML = `<div class="rhead"><button data-back>←</button> Lo más escuchado en ${esc(l)}</div>`;
      this.rows("#sBody", r, { name: l }, "No encontré canciones de ese estilo.");
    } catch (e) { $("#sBody").innerHTML = `<div class="rhead"><button data-back>←</button> Sin conexión</div><div class="empty">No pude conectarme a internet.</div>`; }
  },
  /* ---- listas ---- */
  cover(ids) {
    const arts = ids.map(id => Store.art(Store.get(id))).filter(Boolean).slice(0, 4);
    if (arts.length >= 4) return `<div class="cov m4"><i class="cb">${IC.bee}</i>${arts.map(a => `<img src="${esc(a)}" alt="" onerror="this.style.visibility='hidden'">`).join("")}</div>`;
    return `<div class="cov"><i class="cb">${IC.bee}</i>${arts.length ? `<img src="${esc(arts[0])}" alt="" onerror="this.remove()">` : ""}</div>`;
  },
  async renderLists() {
    const off = Lists.tracks("__off");
    const card = (id, name, ids, sub) => `<button class="lcard" data-list="${esc(id)}">${this.cover(ids)}<div><b>${esc(name)}</b><span>${sub}</span></div></button>`;
    const cnt = ids => { const n = ids.length, d = ids.filter(i => Store.isOff(i)).length; return `${n} ${n === 1 ? "canción" : "canciones"}${n ? ` · ${d === n ? "todas descargadas" : d + " descargadas"}` : ""}`; };
    $("#lCards").innerHTML = card("__off", "Descargadas", off.map(t => t.id), `${off.length} para escuchar sin internet`) +
      Store.lists.map(l => card(l.id, l.name, l.ids, cnt(l.ids))).join("") +
      (Store.lists.length ? "" : `<div class="empty">Creá tu primera lista con <b>+ NUEVA LISTA</b>, o buscá canciones y tocá ⋯ → Agregar a una lista.</div>`);
    const u = await Store.usage();
    $("#lUsage").textContent = `${u.n} canciones guardadas en el celular · ${(u.bytes / 1048576).toFixed(0)} MB${u.free ? ` · quedan ${(u.free / 1073741824).toFixed(1)} GB libres` : ""}`;
  },
  openList(id) {
    this.detail = id; $("#lIndex").hidden = true; $("#lDetail").hidden = false; $("#vLists").scrollTop = 0; this.renderDetail();
  },
  closeList() { this.detail = null; $("#lDetail").hidden = true; $("#lIndex").hidden = false; this.renderLists(); },
  renderDetail() {
    const id = this.detail; if (!id) return;
    const ts = Lists.tracks(id), virt = id === "__off", l = Lists.get(id);
    if (!virt && !l) return this.closeList();
    $("#lName").textContent = Lists.name(id);
    const d = ts.filter(t => Store.isOff(t.id)).length, dur = ts.reduce((a, t) => a + (t.duration || 0), 0);
    $("#lInfo").textContent = `${ts.length} canciones · ${d} descargadas${dur ? " · " + Math.round(dur / 60) + " min" : ""}`;
    $("#lCover").innerHTML = this.cover(ts.map(t => t.id));
    $("#lDl").hidden = virt; $("#lRen").hidden = virt; $("#lDel").hidden = virt;
    $("#lAddLocal2").textContent = virt ? "+ Del celular" : "+ Canciones del celular";
    this.rows("#lRows", ts, { list: id, name: Lists.name(id) }, virt ? "Todavía no descargaste canciones. Buscá una y tocá el botón de descarga." : "Lista vacía. Buscá canciones y tocá ⋯ → Agregar a una lista.");
  },
  playList(id, shuffle) {
    const ts = Lists.tracks(id), ok = ts.filter(t => Store.playable(t));
    if (!ok.length) return toast(ts.length ? "Sin internet: no hay canciones descargadas en esta lista" : "La lista está vacía");
    if (shuffle !== Player.shuffle) { Player.shuffle = shuffle; prefs.shuf = shuffle; savePrefs(); }
    Player.play(ok, shuffle ? Math.floor(Math.random() * ok.length) : 0, { list: id, name: Lists.name(id) });
    $("#full").classList.add("on");
  },
  /* el piloto mezcla una lista como DJ */
  pilot(id) {
    if (id === "__q" && !Player.queue.length) return toast("Primero poné algo para escuchar");
    const ok = Lists.tracks(id).filter(t => Store.playable(t));
    if (ok.length < 2) return toast("Para mezclar hacen falta al menos 2 canciones disponibles");
    Player.pause();
    AutoDJ.cfg.plId = id; prefs.auto = AutoDJ.cfg; savePrefs();
    if (AutoDJ.cfg.source !== "pl") Mobile.set("source", "pl"); else if (AutoDJ.on && !AutoDJ.mix && !AutoDJ.preparing) AutoDJ.other();
    this.show("vPilot"); Mobile.marks();
    if (!AutoDJ.on) AutoDJ.start();
    toast(`El piloto va a mezclar "${Lists.name(id)}"`);
  },
  /* ---- refresco general ---- */
  refresh() {
    document.documentElement.classList.toggle("offline", !navigator.onLine);
    if (this.views["#sBody"] && this.lastSearch) { const v = this.views["#sBody"]; const head = $("#sBody .rhead"); $("#sBody").innerHTML = (head ? head.outerHTML : "") + (v.tracks.length ? v.tracks.map((t, i) => this.row(t, i)).join("") : ""); }
    if (this.detail) this.renderDetail();
    if (this.tab === "vLists" && !this.detail) this.renderLists();
    this.sync(true);
    if (window.Mobile && Mobile.marks) Mobile.marks();
  },
  sync(force) {
    const t = Player.cur, a = Player.el;
    $("#mini").hidden = !t;
    document.documentElement.classList.toggle("hasmini", !!t);
    if (!t) return;
    const playing = !a.paused, d = isFinite(a.duration) ? a.duration : (t.duration || 0), p = a.currentTime || 0;
    if (force || this._cur !== t || this._pl !== playing) {
      this._cur = t; this._pl = playing;
      const art = Store.art(t);
      $("#miArt").innerHTML = IC.bee + (art ? `<img src="${esc(art)}" alt="" onerror="this.remove()">` : "");
      $("#fArt").innerHTML = `<div class="fbee">${IC.bee}</div>` + (art ? `<img src="${esc(art)}" alt="" onerror="this.remove()">` : "");
      $("#miT").textContent = $("#fT").textContent = t.title || "—";
      $("#miA").textContent = $("#fA").textContent = t.artist || (t.local ? "Del celular" : "");
      $("#miPlay").innerHTML = $("#fPlay").innerHTML = playing ? IC.pause : IC.play;
      $("#fCtx").textContent = Player.ctx && Player.ctx.name ? Player.ctx.name : "Reproduciendo";
      $("#fShuf").classList.toggle("on", Player.shuffle);
      $("#fRep").classList.toggle("on", Player.repeat !== "off"); $("#fRep").classList.toggle("one", Player.repeat === "one");
      const off = Store.isOff(t.id);
      $("#fDl").textContent = t.local ? "EN EL CELULAR" : off ? "DESCARGADA ✓" : Store.dl.has(t.id) ? "DESCARGANDO…" : "DESCARGAR";
      $("#fDl").classList.toggle("ok", off || t.local); $("#fDl").disabled = !!t.local;
      $$(".trow").forEach(r => r.classList.toggle("cur", r.dataset.id === t.id));
    }
    $("#miProg").style.width = (d ? p / d * 100 : 0).toFixed(2) + "%";
    if (!this.seeking && $("#full").classList.contains("on")) {
      $("#fSeek").value = d ? Math.round(p / d * 1000) : 0;
      $("#fEl").textContent = fmtTime(p, false); $("#fRem").textContent = "-" + fmtTime(Math.max(0, d - p), false);
    }
  },
};

/* ---- hojas que suben desde abajo: menú, texto y elegir lista ---- */
const Sheet = {
  open(title, html) {
    $("#shTitle").textContent = title; $("#shBody").innerHTML = html; $("#sheet").classList.add("on");
    return new Promise(res => { this._res = res; });
  },
  close(v) { $("#sheet").classList.remove("on"); const r = this._res; this._res = null; if (r) r(v); },
  init() {
    $("#sheet").addEventListener("click", e => { if (e.target.id === "sheet" || e.target.closest(".scancel")) this.close(null); });
  },
  async menu(title, items) {
    const p = this.open(title, items.map((it, i) => `<button class="sitem${it.danger ? " danger" : ""}" data-i="${i}">${esc(it.label)}</button>`).join(""));
    $$("#shBody .sitem").forEach(b => b.addEventListener("click", () => this.close(+b.dataset.i)));
    const i = await p; if (i != null && items[i]) items[i].fn();
  },
  input(title, value, ok) {
    const p = this.open(title, `<form class="sform"><input id="shIn" maxlength="60" value="${esc(value)}" placeholder="Nombre de la lista" autocomplete="off"><button class="sok">${ok}</button></form>`);
    const f = $("#shBody form"), inp = $("#shIn");
    f.addEventListener("submit", e => { e.preventDefault(); this.close(inp.value); });
    setTimeout(() => { inp.focus(); inp.select(); }, 60);
    return p;
  },
  async addTo(tracks) {
    const p = this.open("Agregar a una lista", `<button class="sitem new" data-new="1">+ Nueva lista</button>` +
      Store.lists.map(l => `<button class="sitem" data-l="${esc(l.id)}">${esc(l.name)} <span>${l.ids.length}</span></button>`).join(""));
    $$("#shBody .sitem").forEach(b => b.addEventListener("click", () => this.close(b.dataset.new ? "__new" : b.dataset.l)));
    let id = await p; if (!id) return;
    if (id === "__new") { const n = await this.input("Nueva lista", "", "CREAR"); if (n == null) return; id = (await Lists.create(n || "Mi lista")).id; }
    const l = Lists.get(id), n = await Lists.add(l, tracks);
    toast(n ? `Agregada a "${l.name}"` : `Ya estaba en "${l.name}"`);
    if (n && tracks.some(t => !t.local && !Store.isOff(t.id)) && navigator.onLine && prefs.autoDl !== "0") tracks.forEach(t => Store.download(t));
    Music.refresh();
  },
};
