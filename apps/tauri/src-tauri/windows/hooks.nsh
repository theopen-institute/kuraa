; What the app's Windows installer does besides installing it (decision 0140),
; given to Tauri's NSIS installer as its hooks (tauri.conf.json).
;
; Kuraa before 0.14 was an Electron app, installed for its user in
; %LOCALAPPDATA%\Programs\kuraa; this one is installed in %LOCALAPPDATA%\Kuraa.
; The Electron app's updater runs this installer as its update (silently, with
; --updated and --force-run), and a person may run it over the old app too:
;
;   before installing   the Electron app is uninstalled, silently and in place (its
;                       uninstaller waited for), so its shortcuts and its entry in
;                       Apps & features go before this app's are made, and no one has
;                       two Kuraas. Its data stays: it is in %APPDATA%\kuraa, which
;                       this app uses too (its uninstaller never takes it).
;   after installing    with --force-run, as the Electron app's updater asks, this app
;                       is started (Tauri's installer starts it, when silent, only with /R).

Var KuraaElectronDir

!macro NSIS_HOOK_PREINSTALL
  StrCpy $KuraaElectronDir "$LOCALAPPDATA\Programs\kuraa"
  ${If} ${FileExists} "$KuraaElectronDir\Uninstall Kuraa.exe"
    DetailPrint "Removing the earlier Kuraa (the Electron app) from $KuraaElectronDir"
    ; _?= runs the uninstaller where it is, so ExecWait waits for it (else it copies itself away and returns at once).
    ExecWait '"$KuraaElectronDir\Uninstall Kuraa.exe" /S /currentuser _?=$KuraaElectronDir'
    ; Run so, it leaves itself and its folder.
    RMDir /r "$KuraaElectronDir"
  ${EndIf}
!macroend

!macro NSIS_HOOK_POSTINSTALL
  ClearErrors
  ${GetOptions} $CMDLINE "--force-run" $0
  ${IfNot} ${Errors}
    nsis_tauri_utils::RunAsUser "$INSTDIR\${MAINBINARYNAME}.exe" ""
  ${EndIf}
!macroend
