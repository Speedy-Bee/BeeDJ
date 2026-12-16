/* ---------------- BeeDJ (Android): pestaña YouTube ----------------
   Google no deja iniciar sesión dentro de un WebView, así que el login se abre en el navegador:
   Google redirige a https://speedy-bee.github.io/BeeDJ/app/youtube.html, esa página ve que el
   "state" empieza con "android." y devuelve el token a la app con beedjyt://auth?...
   Los videos suenan con el reproductor oficial de YouTube (no pasan por el piloto ni el mixer). */
const YTM = {
  CLIENT_ID: "306291503663-ki28hqshspkt1bsqhugn3fg37lh8h2vp.apps.googleusercontent.com",
  REDIRECT: "https://speedy-bee.github.io/BeeDJ/app/youtube.html",
  SCOPE: "https://www.googleapis.com/auth/youtube.readonly",
  API: "https://www.googleapis.com/youtube/v3/",
  player: null, ready: false, pending: null, playing: false,
  cur: null, items: [], next: "", queue: [], qi: -1, skips: 0, who: "",

  init() {
    $("#yIn").addEventListener("click", () => this.login());
    $("#yOut").addEventListener("click", () => this.logout());
    $("#yForm").addEventListener("submit", e => { e.preventDefault(); $("#yQ").blur(); const q = $("#yQ").value.trim(); if (q) this.open({ kind: "search", q, title: "Búsqueda: " + q }); });
    $("#yMic").innerHTML = this.MIC; $("#yMic2").innerHTML = this.MIC;
    $("#yMic").addEventListener("click", () => this.dictate());
    $("#yMic2").addEventListener("click", () => this.dictate());
    $("#yBack").addEventListener("click", () => this.home());
    $("#yMore").addEventListener("click", () => this.fetch());
    $("#yLists").addEventListener("click", e => { const b = e.target.closest("[data-k]"); if (!b) return; this.open(b.dataset.k === "likes" ? { kind: "likes", title: "Videos que me gustan" } : { kind: "pl", id: b.dataset.id, title: b.dataset.t }); });
    $("#yRows").addEventListener("click", e => { const r = e.target.closest("[data-i]"); if (!r) return; this.queue = this.items; this.play(+r.dataset.i); });
    for (const [id, ic] of [["yPrev", "prev"], ["yPlay", "play"], ["yNext", "next"]]) $("#" + id).innerHTML = IC[ic];
    $("#yPrev").addEventListener("click", () => this.play(this.qi - 1));
    $("#yNext").addEventListener("click", () => this.nextT());
    $("#yPlay").addEventListener("click", () => this.toggle());
    // si la app se abrió desde el navegador con el login hecho
    if (window.AndroidBee && AndroidBee.ytTake) try { const q = AndroidBee.ytTake(); if (q) this.onAuth(q); } catch (e) {}
    this.render();
  },

  MIC: '<svg viewBox="0 0 24 24" class="i"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0013 0M12 17.5V21M8.5 21h7"/></svg>',
  /* ---- dictado ---- */
  dictate() {
    if (window.AndroidBee && AndroidBee.voice) {
      if (!AndroidBee.voice(this.qi >= 0 ? "Decí «siguiente», «anterior», «pausa» o qué buscar" : "¿Qué querés escuchar en YouTube?")) toast("Este celular no tiene dictado por voz. Instalá o activá la app de Google.", 3500);
      return;
    }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;   // por si corre en un navegador
    if (!SR) return toast("El dictado por voz no está disponible acá");
    const r = new SR(); r.lang = "es-AR"; r.maxAlternatives = 1;
    r.onresult = e => this.onVoice(e.results[0][0].transcript);
    r.onerror = () => toast("No te escuché. Probá de nuevo.");
    $("#yMic").classList.add("on"); r.onend = () => $("#yMic").classList.remove("on");
    r.start();
  },
  /** Órdenes por voz mientras suena algo; si no es una orden, es una búsqueda. */
  CMDS: [
    [/^(siguiente|pr[oó]ximo|pr[oó]xima|otro|otra|cambi[aá]|cambiar|pas[aá]|salte[aá]|saltar)( (tema|canci[oó]n|video))?$/, "next"],
    [/^(anterior|atr[aá]s|volv[eé]|el de antes|la de antes)( (tema|canci[oó]n|video))?$/, "prev"],
    [/^(pausa|paus[aá]|par[aá]|stop|det[eé]n(e|é)?|silencio)$/, "pause"],
    [/^(play|segu[ií]|continu[aá]|reproduc[ií]|dale)$/, "play"],
  ],
  command(text) {
    const t = text.toLowerCase().normalize("NFC").replace(/[¡!¿?.,]/g, "").replace(/^(bee ?dj|beedj) /, "").trim();
    for (const [re, cmd] of this.CMDS) if (re.test(t)) return cmd;
    return null;
  },
  /** Texto dictado: una orden ("siguiente"…) o, si no, lo busca. */
  onVoice(text) {
    text = String(text || "").trim();
    if (!text) return toast("No te escuché. Probá de nuevo.");
    const cmd = this.command(text);
    if (cmd && this.qi >= 0) {
      if (cmd === "next") { if (this.qi + 1 < this.queue.length || this.next) { this.nextT(); toast("Siguiente"); } else toast("No hay más en esta lista"); }
      else if (cmd === "prev") { if (this.qi > 0) { this.play(this.qi - 1); toast("Anterior"); } else toast("Es el primero de la lista"); }
      else if (cmd === "pause") { if (this.playing) this.player.pauseVideo(); toast("Pausa"); }
      else if (cmd === "play") { if (!this.playing) this.player.playVideo(); }
      return;
    }
    $("#yQ").value = text;
    this.open({ kind: "search", q: text, title: "Búsqueda: " + text });
  },

  /* ---- sesión ---- */
  token() {
    try {
      const t = localStorage.getItem("beedj.yt.tok"), e = +localStorage.getItem("beedj.yt.exp");
      if (t && e && Date.now() < e) return t;
      localStorage.removeItem("beedj.yt.tok"); localStorage.removeItem("beedj.yt.exp");
    } catch (e) {}
    return null;
  },
  login() {
    const a = new Uint8Array(16); crypto.getRandomValues(a);
    const state = "android." + Array.from(a, b => b.toString(16).padStart(2, "0")).join("");
    try { localStorage.setItem("beedj.yt.state", state); } catch (e) {}
    const u = "https://accounts.google.com/o/oauth2/v2/auth?" + new URLSearchParams({
      client_id: this.CLIENT_ID, redirect_uri: this.REDIRECT, response_type: "token",
      scope: this.SCOPE, include_granted_scopes: "true", state, prompt: "select_account"
    });
    if (window.AndroidBee && AndroidBee.openBrowser) AndroidBee.openBrowser(u); else location.href = u;
    toast("Iniciá sesión en el navegador y volvé a BeeDJ", 3500);
  },
  /** La llama Android con el query de beedjyt://auth?access_token=…&state=…&expires_in=… */
  onAuth(query) {
    const p = new URLSearchParams(query);
    let want = null; try { want = localStorage.getItem("beedj.yt.state"); localStorage.removeItem("beedj.yt.state"); } catch (e) {}
    if (p.get("error")) return toast(p.get("error") === "access_denied" ? "No se dio permiso a BeeDJ" : "Google respondió: " + p.get("error"), 3500);
    if (!p.get("access_token")) return;
    if (!want || p.get("state") !== want) return toast("Ese inicio de sesión no lo empezó esta app. Probá de nuevo.", 3500);
    try {
      localStorage.setItem("beedj.yt.tok", p.get("access_token"));
      localStorage.setItem("beedj.yt.exp", String(Date.now() + (parseInt(p.get("expires_in"), 10) || 3600) * 1000 - 60000));
    } catch (e) {}
    toast("YouTube conectado");
    Music.show("vYT"); this.who = ""; this.render();
  },
  async logout() {
    const t = this.token();
    try { localStorage.removeItem("beedj.yt.tok"); localStorage.removeItem("beedj.yt.exp"); } catch (e) {}
    if (t) fetch("https://oauth2.googleapis.com/revoke?token=" + encodeURIComponent(t), { method: "POST" }).catch(() => {});
    this.stop(); this.cur = null; this.who = ""; this.render();
  },
  async api(path, params) {
    const t = this.token();
    if (!t) { this.render(); throw new Error("Tu sesión de YouTube venció: volvé a conectarte."); }
    if (!navigator.onLine) throw new Error("YouTube necesita internet");
    const r = await fetch(this.API + path + "?" + new URLSearchParams(params), { headers: { Authorization: "Bearer " + t } });
    if (r.status === 401) { try { localStorage.removeItem("beedj.yt.tok"); } catch (e) {} this.render(); throw new Error("Tu sesión de YouTube venció: volvé a conectarte."); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      const why = j.error && j.error.errors && j.error.errors[0] && j.error.errors[0].reason;
      throw new Error(why === "quotaExceeded" ? "Se agotó la cuota diaria de YouTube; se renueva mañana" : (j.error && j.error.message) || "Error " + r.status);
    }
    return j;
  },

  /* ---- pantallas ---- */
  render() {
    const on = !!this.token();
    $("#yLogin").hidden = on; $("#yHome").hidden = !on || !!this.cur; $("#yList").hidden = !on || !this.cur;
    $("#yOut").hidden = !on;
    if (on && !this.cur) this.home();
  },
  async home() {
    this.cur = null; $("#yList").hidden = true; $("#yHome").hidden = false;
    const box = $("#yLists");
    if (!this.who) {
      box.innerHTML = '<div class="note">Cargando tus playlists…</div>';
      try {
        const ch = await this.api("channels", { part: "snippet", mine: "true" });
        this.who = (ch.items && ch.items[0] && ch.items[0].snippet.title) || "tu cuenta";
        let html = `<button class="lcard" data-k="likes"><div class="cov"><div class="cb">${IC.ok}</div></div><div class="tm"><b>Videos que me gustan</b><span>De tu cuenta de YouTube</span></div></button>`, pt = "";
        do {
          const j = await this.api("playlists", { part: "snippet,contentDetails", mine: "true", maxResults: 50, pageToken: pt });
          for (const p of j.items || []) {
            const th = this.thumb(p.snippet);
            html += `<button class="lcard" data-k="pl" data-id="${esc(p.id)}" data-t="${esc(p.snippet.title)}"><div class="cov">${th ? `<img src="${esc(th)}" alt="" loading="lazy">` : `<div class="cb">${IC.lists}</div>`}</div><div class="tm"><b>${esc(p.snippet.title)}</b><span>${p.contentDetails.itemCount} videos</span></div></button>`;
          }
          pt = j.nextPageToken || "";
        } while (pt);
        this._home = html;
      } catch (e) { box.innerHTML = `<div class="note">${esc(e.message)}</div>`; this.who = ""; return; }
    }
    $("#yWho").textContent = "Conectado como " + this.who;
    box.innerHTML = this._home;
  },
  open(src) {
    this.cur = src; this.items = []; this.next = "";
    $("#yHome").hidden = true; $("#yList").hidden = false;
    $("#yTitle").textContent = src.title; $("#yRows").innerHTML = ""; $("#yInfo").textContent = "";
    $("#views").scrollTop = 0; $("#vYT").scrollTop = 0;
    this.fetch();
  },
  async fetch() {
    const src = this.cur; if (!src) return;
    $("#yMore").hidden = true; $("#yInfo").textContent = "Cargando…";
    try {
      let j, got;
      if (src.kind === "pl") {
        j = await this.api("playlistItems", { part: "snippet,contentDetails", playlistId: src.id, maxResults: 50, pageToken: this.next });
        got = (j.items || []).filter(i => !/^(Private|Deleted) video$/.test(i.snippet.title))
          .map(i => ({ id: i.contentDetails.videoId, title: i.snippet.title, artist: i.snippet.videoOwnerChannelTitle || "", art: this.thumb(i.snippet) }));
      } else if (src.kind === "likes") {
        j = await this.api("videos", { part: "snippet", myRating: "like", maxResults: 50, pageToken: this.next });
        got = (j.items || []).map(v => ({ id: v.id, title: v.snippet.title, artist: v.snippet.channelTitle, art: this.thumb(v.snippet) }));
      } else {
        j = await this.api("search", { part: "snippet", type: "video", videoEmbeddable: "true", q: src.q, maxResults: 25, pageToken: this.next });
        got = (j.items || []).map(v => ({ id: v.id.videoId, title: this.dec(v.snippet.title), artist: this.dec(v.snippet.channelTitle), art: this.thumb(v.snippet) }));
      }
      if (src !== this.cur) return;
      this.next = j.nextPageToken || "";
      const start = this.items.length; this.items = this.items.concat(got);
      $("#yRows").insertAdjacentHTML("beforeend", got.map((t, k) => this.row(t, start + k)).join(""));
      if (!this.items.length) $("#yRows").innerHTML = '<div class="note">No hay videos acá.</div>';
      $("#yInfo").textContent = this.items.length + " videos";
      $("#yMore").hidden = !this.next;
      this.marks();
    } catch (e) { $("#yInfo").textContent = ""; toast(e.message, 3000); }
  },
  row(t, i) {
    return `<div class="trow" data-i="${i}" data-id="${esc(t.id)}"><div class="art">${IC.bee}${t.art ? `<img src="${esc(t.art)}" alt="" loading="lazy" onerror="this.remove()">` : ""}</div><div class="tm"><b>${esc(t.title)}</b><span>${esc(t.artist)}</span></div></div>`;
  },
  thumb(s) { const t = s.thumbnails || {}; return (t.medium || t.default || {}).url || ""; },
  dec(s) { const d = document.createElement("textarea"); d.innerHTML = s; return d.value; },
  marks() {
    const id = this.queue[this.qi] && this.queue[this.qi].id;
    $$("#yRows .trow").forEach(r => r.classList.toggle("cur", r.dataset.id === id));
  },

  /* ---- reproductor oficial de YouTube ---- */
  loadApi() {
    if (this._api) return; this._api = true;
    window.onYouTubeIframeAPIReady = () => {
      this.player = new YT.Player("yPlayer", {
        playerVars: { autoplay: 1, playsinline: 1, rel: 0, origin: location.origin },
        events: {
          onReady: () => { this.ready = true; if (this.pending != null) { const i = this.pending; this.pending = null; this.play(i); } },
          onStateChange: e => {
            this.playing = e.data === YT.PlayerState.PLAYING;
            if (this.playing) { this.skips = 0; Player.pause(); if (AutoDJ.on) AutoDJ.stop(); decks.forEach(d => { if (d.playing) d.pause(); }); }
            if (e.data === YT.PlayerState.ENDED) this.nextT();
            this.ui();
          },
          onError: () => {
            const t = this.queue[this.qi];
            toast(`"${t ? t.title : "Ese video"}" no se puede escuchar fuera de YouTube`, 2600);
            if (++this.skips < 5) this.nextT(); else this.skips = 0;
          }
        }
      });
    };
    const s = document.createElement("script"); s.src = "https://www.youtube.com/iframe_api"; document.head.appendChild(s);
  },
  play(i) {
    if (i < 0 || i >= this.queue.length) return;
    this.qi = i; const t = this.queue[i];
    $("#yNow").hidden = false; $("#yNowT").textContent = t.title; $("#yNowA").textContent = t.artist;
    this.marks(); this.ui();
    if (!this.ready) { this.pending = i; this.loadApi(); return; }
    this.player.loadVideoById(t.id);
  },
  nextT() {
    if (this.qi + 1 < this.queue.length) this.play(this.qi + 1);
    else if (this.queue === this.items && this.next) this.fetch().then(() => this.play(this.qi + 1));
  },
  toggle() {
    if (!this.ready || this.qi < 0) return;
    if (this.playing) this.player.pauseVideo(); else this.player.playVideo();
  },
  stop() { if (this.ready) try { this.player.stopVideo(); } catch (e) {} this.playing = false; $("#yNow").hidden = true; this.qi = -1; this.ui(); },
  /** Pausa YouTube cuando empieza a sonar otra cosa en la app. */
  sync() { if (this.playing && (Player.playing || AutoDJ.on)) try { this.player.pauseVideo(); } catch (e) {} },
  ui() { $("#yPlay").innerHTML = IC[this.playing ? "pause" : "play"]; },
  get title() { const t = this.queue[this.qi]; return t ? (t.artist ? t.artist + " – " : "") + t.title : ""; },
};
