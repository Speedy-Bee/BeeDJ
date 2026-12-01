"""Arma BeeDJ en un solo archivo HTML. Uso: python build.py salida.html [--min]"""
import base64, sys, subprocess, re
s = open('src.html', encoding='utf-8').read()
b = lambda p: base64.b64encode(open(p, 'rb').read()).decode()
s = s.replace('{{BADGE96}}', b('badge96.png')).replace('{{BADGE256}}', b('badge256.png')).replace('{{BEE240}}', b('bee240.png')).replace('{{BRANDFONT}}', b('brand.woff2'))
if '--min' in sys.argv:
    def mini(code, loader):
        r = subprocess.run(['npx', '--yes', 'esbuild', '--minify', '--loader=' + loader, '--charset=utf8', '--target=chrome100'], input=code.encode(), capture_output=True)
        if r.returncode: sys.exit(r.stderr.decode())
        return r.stdout.decode().strip()
    a, z = s.index('<script>') + 8, s.index('</script>')
    s = s[:a] + mini(s[a:z], 'js') + s[z:]
    a, z = s.index('<style>') + 7, s.index('</style>')
    s = s[:a] + mini(s[a:z], 'css') + s[z:]
    s = re.sub(r'>\s+<', '><', s[:s.index('<script>')]) + s[s.index('<script>'):]
open(sys.argv[1], 'w', encoding='utf-8').write(s)
print(len(s.encode()) // 1024, 'KB')
