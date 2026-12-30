; Removes the hooks from Claude and Codex when the app is uninstalled, but not when it is updated.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    ExecWait '"$INSTDIR\EarCall.exe" --uninstall'
  ${endIf}
!macroend
