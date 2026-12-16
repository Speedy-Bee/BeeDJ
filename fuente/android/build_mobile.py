"""Arma la versión de celular (solo piloto automático) a partir de src.html de BeeDJ.
Uso: python build_mobile.py salida.html"""
import base64, sys, os
HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "..")
s = open(os.path.join(SRC, "src.html"), encoding="utf-8").read()

def rep(old, new, count=1):
    global s
    n = s.count(old)
    if n != count: sys.exit(f"parche: esperaba {count} y encontré {n} de: {old[:70]!r}")
    s = s.replace(old, new)

css = open(os.path.join(HERE, "mobile.css"), encoding="utf-8").read()
html = open(os.path.join(HERE, "mobile.html"), encoding="utf-8").read()
js = open(os.path.join(HERE, "music.js"), encoding="utf-8").read() + "\n" + open(os.path.join(HERE, "youtube.js"), encoding="utf-8").read() + "\n" + open(os.path.join(HERE, "mobile.js"), encoding="utf-8").read()

# 1) pantalla de celular
rep('<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">\n<meta name="theme-color" content="#0D0C0A">')
rep('<title>BeeDJ</title>', '<title>BeeDJ</title>')
rep('</style>', css + '\n</style>')
rep('<div id="stage">', html + '\n<div id="stage">')
# 2) sin dibujar los decks: en el celular solo se anima el DJ
rep('function frame(now) {\n  frameN++; levelCache.clear();',
    'function frame(now) {\n  frameN++; levelCache.clear();\n  if (window.MOBILE) { if (!document.hidden && Mobile.tab === "vPilot") DJAnim.update(now); requestAnimationFrame(frame); return; }')
# 4) temas guardados en la app (descargas y canciones del celular)
rep('async getFile(t, prog) { if (t.online)', 'async getFile(t, prog) { { const f = await Store.file(t.id); if (f) return f; } if (t.online)')
rep('byId(id) { return this.index.get(id) || Online.map.get(id); },', 'byId(id) { return this.index.get(id) || Online.map.get(id) || Store.get(id); },')
# 5) el piloto puede mezclar una lista (fuente "pl")
rep('source() { return (this.cfg.source === "net" ? [] : Library.tracks)', 'netOn() { return this.cfg.source === "net" || this.cfg.source === "both"; },\n  source() { if (this.cfg.source === "pl") return Lists.tracks(this.cfg.plId || "__off").filter(t => Store.playable(t)); return (this.cfg.source === "net" ? [] : Library.tracks)')
rep('this.cfg.source !== "lib"', 'this.netOn()', 3)
rep('if (this.cfg.source === "lib" && !Library.tracks.length && !decks.some(d => d.buf)) return toast("Agregá música a la biblioteca, o elegí música de internet en AUTO DJ");',
    'if (this.cfg.source === "pl" && this.source().length < 2) return toast(navigator.onLine ? "Esa lista necesita al menos 2 canciones" : "Sin internet: esa lista necesita al menos 2 canciones descargadas");\n    if (this.cfg.source === "lib" && !Library.tracks.length && !decks.some(d => d.buf)) return toast("Agregá canciones o elegí música de internet");')
rep('if (this.cfg.order === "list") return Library.visible()[0] || c[0];', 'if (this.cfg.order === "list") return (this.cfg.source === "pl" ? this.source().find(t => c.includes(t)) : Library.visible()[0]) || c[0];')
rep('const list = Library.visible(), i = list.indexOf(cur);', 'const list = this.cfg.source === "pl" ? this.source() : Library.visible(), i = list.indexOf(cur);')
rep('  async start() {\n    if (this.on) return;', '  async start() {\n    if (this.on) return;\n    Player.pause();')
rep('const stageVisible = $("#tab-auto").classList.contains("on");',
    'const stageVisible = window.MOBILE || $("#tab-auto").classList.contains("on");')
# 3) el arranque lo maneja la pantalla de celular
rep('$("#startOverlay").addEventListener("click", start);', '/* arranque desde Mobile.go() */')
rep('addEventListener("keydown", e => { if (!started && (e.key === "Enter" || e.key === " ")) start(); }, { once: false });', '')
rep('function onKey(e) {', 'function onKey(e) {\n  if (window.MOBILE) return;')
rep('window.BeeDJ = {', js + '\nwindow.MOBILE = true; Mobile.boot();\nwindow.BeeDJ = { Mobile, ')

b = lambda p: base64.b64encode(open(os.path.join(SRC, p), "rb").read()).decode()
s = s.replace("{{BADGE96}}", b("badge96.png")).replace("{{BADGE256}}", b("badge256.png")).replace("{{BEE240}}", b("bee240.png")).replace("{{BRANDFONT}}", b("brand.woff2"))
open(sys.argv[1], "w", encoding="utf-8").write(s)
print(len(s.encode()) // 1024, "KB")
