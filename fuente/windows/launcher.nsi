Unicode true
; BeeDJ.exe — abre BeeDJ en una ventana propia (modo aplicación de Edge o Chrome)
!include "LogicLib.nsh"
!include "WordFunc.nsh"
Name "BeeDJ"
OutFile "payload\BeeDJ.exe"
Icon "assets\beedj.ico"
SilentInstall silent
RequestExecutionLevel user
SetCompressor /SOLID lzma
VIProductVersion "1.3.0.0"
VIAddVersionKey /LANG=1034 "ProductName" "BeeDJ"
VIAddVersionKey /LANG=1034 "CompanyName" "BeeDJ"
VIAddVersionKey /LANG=1034 "FileDescription" "BeeDJ - Software para DJ"
VIAddVersionKey /LANG=1034 "FileVersion" "1.3.0"
VIAddVersionKey /LANG=1034 "ProductVersion" "1.3.0"
VIAddVersionKey /LANG=1034 "LegalCopyright" "(c) 2026 BeeDJ"
LoadLanguageFile "${NSISDIR}\Contrib\Language files\Spanish.nlf"

Var BROWSER

!macro TRY_REG ROOT KEY
  ${If} $BROWSER == ""
    ReadRegStr $0 ${ROOT} "SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\${KEY}" ""
    StrCpy $1 $0 1
    ${If} $1 == '"'
      StrCpy $0 $0 "" 1
      StrCpy $0 $0 -1
    ${EndIf}
    ${If} $0 != ""
    ${AndIf} ${FileExists} "$0"
      StrCpy $BROWSER $0
    ${EndIf}
  ${EndIf}
!macroend
!macro TRY_PATH P
  ${If} $BROWSER == ""
  ${AndIf} ${FileExists} "${P}"
    StrCpy $BROWSER "${P}"
  ${EndIf}
!macroend

Section
  StrCpy $BROWSER ""
  ; 1) Microsoft Edge (viene con Windows 10/11)
  !insertmacro TRY_REG HKCU "msedge.exe"
  !insertmacro TRY_REG HKLM "msedge.exe"
  !insertmacro TRY_PATH "$PROGRAMFILES32\Microsoft\Edge\Application\msedge.exe"
  !insertmacro TRY_PATH "$PROGRAMFILES64\Microsoft\Edge\Application\msedge.exe"
  ; 2) Google Chrome
  !insertmacro TRY_REG HKCU "chrome.exe"
  !insertmacro TRY_REG HKLM "chrome.exe"
  !insertmacro TRY_PATH "$PROGRAMFILES64\Google\Chrome\Application\chrome.exe"
  !insertmacro TRY_PATH "$PROGRAMFILES32\Google\Chrome\Application\chrome.exe"
  !insertmacro TRY_PATH "$LOCALAPPDATA\Google\Chrome\Application\chrome.exe"

  StrCpy $2 "$EXEDIR\app\index.html"
  ${IfNot} ${FileExists} $2
    MessageBox MB_ICONSTOP "No se encontró la aplicación BeeDJ:$\r$\n$2$\r$\n$\r$\nReinstalá BeeDJ."
    Quit
  ${EndIf}
  ${WordReplace} $2 "\" "/" "+" $2
  ${WordReplace} $2 " " "%20" "+" $2
  ${WordReplace} $2 "#" "%23" "+" $2
  StrCpy $2 "file:///$2"
  CreateDirectory "$LOCALAPPDATA\BeeDJ\Perfil"

  ${If} $BROWSER != ""
    Exec '"$BROWSER" --app="$2" --user-data-dir="$LOCALAPPDATA\BeeDJ\Perfil" --autoplay-policy=no-user-gesture-required --start-maximized --no-first-run --no-default-browser-check --disable-features=Translate'
  ${Else}
    MessageBox MB_ICONINFORMATION "BeeDJ funciona mejor con Microsoft Edge o Google Chrome.$\r$\nSe abrirá con tu navegador predeterminado."
    ExecShell "open" "$EXEDIR\app\index.html"
  ${EndIf}
SectionEnd
