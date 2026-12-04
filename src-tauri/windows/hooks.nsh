; Automatically register Forma's Windows Explorer right-click cascading menu on install,
; and cleanly remove it on uninstall so zero registry entries are left behind.

!macro NSIS_HOOK_POSTINSTALL
  ExecWait '"$INSTDIR\forma.exe" --register-context-menu'
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  ExecWait '"$INSTDIR\forma.exe" --unregister-context-menu'
!macroend

