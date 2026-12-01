Unicode true
; ============================================================
;  Instalador de BeeDJ — software para DJ
; ============================================================
!include "MUI2.nsh"
!include "LogicLib.nsh"

!define PRODUCT "BeeDJ"
!define VERSION "1.3.0"
!define UNKEY   "Software\Microsoft\Windows\CurrentVersion\Uninstall\BeeDJ"

Name "${PRODUCT}"
Caption "${PRODUCT} ${VERSION} - Instalación"
OutFile "BeeDJ_Setup_1.3.0.exe"
InstallDir "$PROGRAMFILES\BeeDJ"
InstallDirRegKey HKLM "${UNKEY}" "InstallLocation"
RequestExecutionLevel admin
SetCompressor /SOLID lzma
BrandingText "BeeDJ ${VERSION}"
ShowInstDetails show

!define MUI_ICON   "assets\beedj.ico"
!define MUI_UNICON "assets\beedj.ico"
!define MUI_WELCOMEFINISHPAGE_BITMAP   "assets\welcome.bmp"
!define MUI_UNWELCOMEFINISHPAGE_BITMAP "assets\welcome.bmp"
!define MUI_HEADERIMAGE
!define MUI_HEADERIMAGE_BITMAP   "assets\header.bmp"
!define MUI_HEADERIMAGE_UNBITMAP "assets\header.bmp"
!define MUI_ABORTWARNING
!define MUI_COMPONENTSPAGE_SMALLDESC

!define MUI_WELCOMEPAGE_TITLE "Bienvenido a BeeDJ"
!define MUI_WELCOMEPAGE_TEXT "BeeDJ es un software para DJ con diseño de controladora profesional, piloto automático que mezcla solo, buscador de música por internet con estilos, dos decks, mixer con EQ y filtros, sincronización automática de BPM, hot cues, loops, efectos, sampler y grabación de tus mezclas en WAV.$\r$\n$\r$\nRequisitos: Windows 10 u 11 (usa Microsoft Edge, que ya viene con Windows, o Google Chrome).$\r$\n$\r$\nPresioná Siguiente para continuar."
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_TITLE "¡BeeDJ está listo!"
!define MUI_FINISHPAGE_TEXT "BeeDJ se instaló correctamente.$\r$\n$\r$\nPara empezar: abrí BeeDJ, tocá + CARPETA y elegí tu carpeta de música. Arrastrá un tema a cada deck y a mezclar.$\r$\n$\r$\nTus mezclas grabadas se guardan en la carpeta Descargas."
!define MUI_FINISHPAGE_RUN
!define MUI_FINISHPAGE_RUN_TEXT "Abrir BeeDJ ahora"
!define MUI_FINISHPAGE_RUN_FUNCTION LaunchAsUser
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!insertmacro MUI_LANGUAGE "Spanish"

VIProductVersion "1.3.0.0"
VIAddVersionKey "ProductName"     "BeeDJ"
VIAddVersionKey "CompanyName"     "BeeDJ"
VIAddVersionKey "FileDescription" "Instalador de BeeDJ"
VIAddVersionKey "FileVersion"     "${VERSION}"
VIAddVersionKey "ProductVersion"  "${VERSION}"
VIAddVersionKey "LegalCopyright"  "(c) 2026 BeeDJ"

Function .onInit
  StrCpy $0 ""
  ReadRegStr $0 HKLM "SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\msedge.exe" ""
  ${If} $0 == ""
    ReadRegStr $0 HKLM "SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe" ""
  ${EndIf}
  ${If} $0 == ""
  ${AndIfNot} ${FileExists} "$PROGRAMFILES32\Microsoft\Edge\Application\msedge.exe"
  ${AndIfNot} ${FileExists} "$PROGRAMFILES64\Microsoft\Edge\Application\msedge.exe"
    MessageBox MB_ICONEXCLAMATION|MB_OK "No encontré Microsoft Edge ni Google Chrome.$\r$\nBeeDJ se instalará igual, pero para usarlo necesitás uno de esos navegadores." /SD IDOK
  ${EndIf}
FunctionEnd

Function LaunchAsUser
  ; se abre a través del Explorador para que BeeDJ no corra como administrador
  Exec '"$WINDIR\explorer.exe" "$INSTDIR\BeeDJ.exe"'
FunctionEnd

Section "BeeDJ (requerido)" SecCore
  SectionIn RO
  SetShellVarContext all
  SetOutPath "$INSTDIR"
  File "payload\BeeDJ.exe"
  File "assets\beedj.ico"
  SetOutPath "$INSTDIR\app"
  File "payload\app\index.html"
  SetOutPath "$INSTDIR"
  WriteUninstaller "$INSTDIR\Desinstalar BeeDJ.exe"
  CreateShortcut "$SMPROGRAMS\BeeDJ.lnk" "$INSTDIR\BeeDJ.exe" "" "$INSTDIR\BeeDJ.exe" 0 SW_SHOWNORMAL "" "BeeDJ - Software para DJ"
  WriteRegStr HKLM "${UNKEY}" "DisplayName"     "BeeDJ"
  WriteRegStr HKLM "${UNKEY}" "DisplayVersion"  "${VERSION}"
  WriteRegStr HKLM "${UNKEY}" "Publisher"       "BeeDJ"
  WriteRegStr HKLM "${UNKEY}" "DisplayIcon"     "$INSTDIR\BeeDJ.exe"
  WriteRegStr HKLM "${UNKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKLM "${UNKEY}" "UninstallString" '"$INSTDIR\Desinstalar BeeDJ.exe"'
  WriteRegDWORD HKLM "${UNKEY}" "NoModify" 1
  WriteRegDWORD HKLM "${UNKEY}" "NoRepair" 1
  WriteRegDWORD HKLM "${UNKEY}" "EstimatedSize" 400
SectionEnd

Section "Acceso directo en el escritorio" SecDesk
  SetShellVarContext all
  CreateShortcut "$DESKTOP\BeeDJ.lnk" "$INSTDIR\BeeDJ.exe" "" "$INSTDIR\BeeDJ.exe" 0 SW_SHOWNORMAL "" "BeeDJ - Software para DJ"
SectionEnd

!insertmacro MUI_FUNCTION_DESCRIPTION_BEGIN
  !insertmacro MUI_DESCRIPTION_TEXT ${SecCore} "El programa BeeDJ y su acceso en el menú Inicio."
  !insertmacro MUI_DESCRIPTION_TEXT ${SecDesk} "Crea un ícono de BeeDJ en el escritorio."
!insertmacro MUI_FUNCTION_DESCRIPTION_END

Section "Uninstall"
  SetShellVarContext all
  Delete "$DESKTOP\BeeDJ.lnk"
  Delete "$SMPROGRAMS\BeeDJ.lnk"
  Delete "$INSTDIR\app\index.html"
  RMDir  "$INSTDIR\app"
  Delete "$INSTDIR\BeeDJ.exe"
  Delete "$INSTDIR\beedj.ico"
  Delete "$INSTDIR\Desinstalar BeeDJ.exe"
  RMDir  "$INSTDIR"
  DeleteRegKey HKLM "${UNKEY}"
  SetShellVarContext current
  MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "¿Borrar también tu biblioteca, hot cues y preferencias de BeeDJ?$\r$\n(Tu música y tus grabaciones NO se borran.)" /SD IDNO IDNO keep
    RMDir /r "$LOCALAPPDATA\BeeDJ"
  keep:
SectionEnd
