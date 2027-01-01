Unicode true
!include "MUI2.nsh"
!define APP "Humanoid"
!define VER "0.8.0"
Name "${APP}"
OutFile "..\release\Humanoid-Setup-${VER}.exe"
InstallDir "$LOCALAPPDATA\Programs\Humanoid"
InstallDirRegKey HKCU "Software\Humanoid" "InstallDir"
RequestExecutionLevel user
SetCompressor /SOLID lzma
!define MUI_ICON "icon.ico"
!define MUI_UNICON "icon.ico"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "$(WelcomeTitle)"
!define MUI_WELCOMEPAGE_TEXT "$(WelcomeText)"
!define MUI_FINISHPAGE_RUN "$INSTDIR\Humanoid.exe"
!define MUI_FINISHPAGE_RUN_TEXT "$(RunText)"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_LANGUAGE "Turkish"
LangString WelcomeTitle ${LANG_ENGLISH} "Humanoid setup"
LangString WelcomeTitle ${LANG_TURKISH} "Humanoid kurulumu"
LangString WelcomeText ${LANG_ENGLISH} "Humanoid lets you arrange AI conversations as bubbles on an infinite canvas.$\r$\n$\r$\nIt installs only for your user account; no administrator permission is needed.$\r$\n$\r$\nPress Next to continue."
LangString WelcomeText ${LANG_TURKISH} "Humanoid, yapay zekâ konuşmalarını sonsuz bir kanvas üzerinde baloncuklar halinde düzenlemeni sağlar.$\r$\n$\r$\nKurulum sadece senin kullanıcı hesabına yapılır, yönetici izni gerekmez.$\r$\n$\r$\nDevam etmek için İleri'ye bas."
LangString RunText ${LANG_ENGLISH} "Open Humanoid now"
LangString RunText ${LANG_TURKISH} "Humanoid'i şimdi aç"
VIProductVersion "0.8.0.0"
VIAddVersionKey /LANG=${LANG_ENGLISH} "ProductName" "Humanoid"
VIAddVersionKey /LANG=${LANG_ENGLISH} "FileDescription" "Humanoid setup"
VIAddVersionKey /LANG=${LANG_ENGLISH} "FileVersion" "0.8.0"
VIAddVersionKey /LANG=${LANG_ENGLISH} "LegalCopyright" "Kaan Güryuva"

Section "Install"
  nsExec::Exec 'taskkill /F /IM Humanoid.exe'
  SetOutPath "$INSTDIR"
  RMDir /r "$INSTDIR\resources"
  File /r "..\release\win-unpacked\*.*"
  File "icon.ico"
  WriteRegStr HKCU "Software\Humanoid" "InstallDir" "$INSTDIR"
  Delete "$INSTDIR\Kaldir.exe"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$DESKTOP\Humanoid.lnk" "$INSTDIR\Humanoid.exe" "" "$INSTDIR\icon.ico"
  CreateShortcut "$SMPROGRAMS\Humanoid.lnk" "$INSTDIR\Humanoid.exe" "" "$INSTDIR\icon.ico"
  !define UK "Software\Microsoft\Windows\CurrentVersion\Uninstall\Humanoid"
  WriteRegStr HKCU "${UK}" "DisplayName" "Humanoid"
  WriteRegStr HKCU "${UK}" "DisplayVersion" "${VER}"
  WriteRegStr HKCU "${UK}" "Publisher" "Kaan Güryuva"
  WriteRegStr HKCU "${UK}" "DisplayIcon" "$INSTDIR\icon.ico"
  WriteRegStr HKCU "${UK}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "${UK}" "InstallLocation" "$INSTDIR"
  WriteRegDWORD HKCU "${UK}" "NoModify" 1
  WriteRegDWORD HKCU "${UK}" "NoRepair" 1
SectionEnd

Function .onInstSuccess
  IfSilent 0 +2
  Exec '"$INSTDIR\Humanoid.exe"'
FunctionEnd

Section "Uninstall"
  nsExec::Exec 'taskkill /F /IM Humanoid.exe'
  Delete "$DESKTOP\Humanoid.lnk"
  Delete "$SMPROGRAMS\Humanoid.lnk"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Humanoid"
  DeleteRegKey HKCU "Software\Humanoid"
SectionEnd
