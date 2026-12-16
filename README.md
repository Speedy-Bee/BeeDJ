# BeeDJ 🐝

**Software para DJ gratis**: dos decks, mixer, sincronización de BPM, piloto automático que mezcla solo y música de internet por estilos.

▶ **Usalo en el navegador:** https://speedy-bee.github.io/BeeDJ/app/
⬇ **Descargalo para Windows:** [BeeDJ_Setup_1.3.0.exe](descargas/BeeDJ_Setup_1.3.0.exe)
📱 **Descargar para Android:** [BeeDJ_Android_1.3.0.apk](descargas/BeeDJ_Android_1.3.0.apk)
🌐 **Página:** https://speedy-bee.github.io/BeeDJ/

![BeeDJ](img/beedj-principal.jpg)

## Funciones

- **Dos decks idénticos:** platos para empujar o scratchear, pitch de ±8/16/50 %, CUE estilo CDJ, 8 hot cues y loops de ¼ a 16 beats.
- **BPM y sync:** detección automática de BPM y primer beat; SYNC iguala el tempo y cuadra los beats. TAP BPM y GRID AQUÍ para ajustar a mano.
- **Mixer:** gain, EQ de 3 bandas con KILL, filtro, vúmetros, crossfader (curva suave o de corte), AUTO MIX y pre-escucha con auriculares (placa de 2 salidas o auriculares USB).
- **Efectos por deck:** ECHO, FLANGER, REVERB y BRAKE, con duración en beats y nivel.
- **BROWSE:** perilla para recorrer carpetas y temas, con botones CARGAR A y CARGAR B.
- **Biblioteca por carpetas:** recuerda tus carpetas, lee etiquetas ID3 y guarda los hot cues de cada tema. Rápida con miles de temas.
- **Piloto automático:** elige el próximo tema por BPM y energía, iguala volumen, entra en el cambio de frase y hace el cambio de bajos. Con un DJ abeja animado que baila al compás.
- **Música de internet:** búsqueda y lo más escuchado por estilo (House, Techno, Latina/Reggaetón, Trap, Drum & Bass y más), desde [Audius](https://audius.co).
- **Sampler** con 6 sonidos (F1–F6) y **grabación** del set en WAV.
- 4 temas visuales: Honey, Neon Night, Ember Carbon y Arctic Light.


## App para Android

BeeDJ para el celular (Android 7 o superior), con cuatro pestañas:

- **Buscar:** canciones de Audius por nombre o por estilo.
- **Mis listas:** creá listas, ordenalas y escuchalas **sin internet** (las canciones se guardan dentro de la app). También podés sumar canciones que ya tenés en el celular.
- **Manejo:** pensada para usar en el auto. Arriba el video de YouTube que suena y el tema que sigue; un botón de micrófono grande para hablar ("reproducí Breno y Mateus", "siguiente", "llevame a El Soberbio"); y abajo el mapa: al decir un destino, abre Google Maps y empieza el viaje.
- **Piloto:** el piloto automático mezcla una de tus listas o música de internet por estilo, como un DJ, con el DJ abeja animado. Sigue sonando con la pantalla apagada.

Se instala desde el archivo `.apk` (no está en Play Store). El código está en `fuente/android/`.

## Atajos de teclado

| Tecla | Acción | Tecla | Acción |
|---|---|---|---|
| `Q` / `P` | Play A / B | `W` / `O` | Cue A / B |
| `E` / `I` | Sync A / B | `1`–`4` / `7`–`0` | Hot cues A / B |
| `←` `→` | Crossfader | `↓` | Crossfader al centro |
| `↑` `↓` | Perilla BROWSE | `Enter` | Entrar a carpeta / cargar |
| `F1`–`F6` | Sampler | `Ctrl`+`F` | Buscar |
| `M` | Auto mix | `J` | Piloto automático |

## Estructura del repositorio

```
index.html            página de presentación (GitHub Pages)
app/index.html        BeeDJ completo en un solo archivo (versión minificada)
descargas/            instalador para Windows
img/                  capturas y logo
fuente/src.html       código fuente legible de BeeDJ
fuente/build.py       arma app/index.html a partir de src.html
fuente/windows/       scripts NSIS del lanzador (BeeDJ.exe) y del instalador
```

### Armar la app desde el código fuente

```bash
cd fuente
python build.py ../app/index.html --min   # --min usa esbuild (npx) para minificar
```

### Armar el instalador de Windows

Con [NSIS 3](https://nsis.sourceforge.io): crear `fuente/windows/payload/app/` con `index.html`, luego

```bash
cd fuente/windows
makensis launcher.nsi   # crea payload/BeeDJ.exe
makensis setup.nsi      # crea BeeDJ_Setup_1.3.0.exe
```

## Música de internet

Los temas de la pestaña INTERNET vienen de la API pública de [Audius](https://audius.co). Se reproducen en línea, no se guardan en tu computadora, y los derechos son de cada artista.

---
Hecho por **Speedy-Bee** · 2026
