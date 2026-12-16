; =============================================================================
; YTMusicTaskbar — One-File Windows Installer (Inno Setup 6)
; =============================================================================
; Compiles all components (Rainmeter skin, Node.js bridge, custom DLL plugins,
; WebNowPlaying.dll, Pear Desktop ASAR patcher, Chrome/Edge extension, and
; optional Kodi/Elementum PiP addon) into a single self-contained Setup.exe.
;
; Build locally:  powershell -ExecutionPolicy Bypass -File installer\build_installer.ps1
; Build on CI:    .github/workflows/release.yml (windows-latest)
; =============================================================================

#ifndef MyAppVersion
  #define MyAppVersion "2.1.0"
#endif

; Once published on Chrome Web Store or Microsoft Edge Add-ons, paste the store URL here
; so the installer Finish page opens the store listing directly instead of the local guide:
#ifndef ExtStoreUrl
  #define ExtStoreUrl ""
#endif

#define MyAppName "YTMusicTaskbar"
#define MyAppPublisher "marcinbuk"
#define MyAppURL "https://github.com/marcinbuk/YTMusicTaskbar"

[Setup]
AppId={{9B4E2C8A-6E54-4B73-9C4D-7F9A6A1E3D21}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppVerName={#MyAppName} {#MyAppVersion}
AppPublisher={#MyAppPublisher}
AppPublisherURL={#MyAppURL}
AppSupportURL={#MyAppURL}/issues
AppUpdatesURL={#MyAppURL}/releases
DefaultDirName={localappdata}\{#MyAppName}
DisableDirPage=yes
DefaultGroupName={#MyAppName}
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
OutputDir=..\dist
OutputBaseFilename=YTMusicTaskbar-Setup-v{#MyAppVersion}
SetupIconFile=assets\ytmusic-taskbar.ico
UninstallDisplayIcon={app}\ytmusic-taskbar.ico
UninstallDisplayName={#MyAppName}
Compression=lzma2/ultra64
SolidCompression=yes
WizardStyle=modern
CloseApplications=no
RestartApplications=no

[Languages]
Name: "polish"; MessagesFile: "compiler:Languages\Polish.isl"
Name: "english"; MessagesFile: "compiler:Default.isl"

[CustomMessages]
polish.CompCore=Widżet paska zadań Rainmeter, mostek i wtyczki (wymagane)
english.CompCore=Rainmeter taskbar widget, bridge and plugins (required)
polish.CompDeps=Automatycznie doinstaluj brakujące wymagania przez winget (Rainmeter, Node.js, YouTube Music)
english.CompDeps=Automatically install missing prerequisites via winget (Rainmeter, Node.js, YouTube Music)
polish.CompPear=Skonfiguruj i spatchuj YouTube Music (Pear Desktop) do pracy w tle, playlist i shuffle
english.CompPear=Configure and patch YouTube Music (Pear Desktop) for hidden mode, playlists and shuffle
polish.CompAutostart=Uruchamiaj mostek automatycznie wraz ze startem Windows
english.CompAutostart=Start the background bridge automatically with Windows
polish.CompKodi=Integracja z Kodi: dodatek Obraz w obrazie (PiP) oraz player Elementum
english.CompKodi=Kodi integration: Picture-in-Picture addon and Elementum player
polish.CompHotkeys=Skróty Page Up / Page Down także w grach uruchamianych jako Administrator (wymaga UAC)
english.CompHotkeys=Page Up / Page Down hotkeys inside Administrator / anti-cheat games (prompts UAC)
polish.StatusConfig=Konfigurowanie wymagań, Pear Desktop, mostka i uruchamianie widżetu Rainmeter...
english.StatusConfig=Configuring prerequisites, Pear Desktop, bridge and launching Rainmeter widget...
polish.RunExtSetup=Otwórz instrukcję dodania rozszerzenia przeglądarki (YouTube, Spotify, Twitch, Kick, PiP)
english.RunExtSetup=Open browser extension setup (YouTube, Spotify, Twitch, Kick, PiP)
polish.RunExtStore=Zainstaluj rozszerzenie YTMusicTaskbar Bridge ze sklepu przeglądarki
english.RunExtStore=Install YTMusicTaskbar Bridge browser extension from the store
polish.RunSettings=Otwórz plik ustawień widżetu (Settings.inc)
english.RunSettings=Open widget settings file (Settings.inc)

[Components]
Name: "core"; Description: "{cm:CompCore}"; Types: full compact custom; Flags: fixed
Name: "deps"; Description: "{cm:CompDeps}"; Types: full compact
Name: "pear"; Description: "{cm:CompPear}"; Types: full compact
Name: "autostart"; Description: "{cm:CompAutostart}"; Types: full compact
Name: "kodi"; Description: "{cm:CompKodi}"; Types: full
Name: "adminhotkeys"; Description: "{cm:CompHotkeys}"; Types: custom

[Files]
; Rainmeter skin (preserve existing Settings.inc on upgrades!)
Source: "..\skin\*"; DestDir: "{userdocs}\Rainmeter\Skins\YTMusicTaskbar"; Excludes: "@Resources\Settings.inc,@Resources\KodiData.inc"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "..\skin\@Resources\Settings.inc"; DestDir: "{userdocs}\Rainmeter\Skins\YTMusicTaskbar\@Resources"; Flags: onlyifdoesntexist

; Bridge scripts, Pear Desktop ASAR patcher, and launchers
Source: "..\bridge\*"; DestDir: "{userappdata}\Rainmeter"; Excludes: "*.log,*.bak,*.tmp,ytm_history.json,ytm_kodi_history.json,ytm_startup_state.json,ytm_extras_state.json"; Flags: ignoreversion

; Custom Rainmeter 64-bit plugins
Source: "..\plugins\*.dll"; DestDir: "{userappdata}\Rainmeter\Plugins"; Flags: ignoreversion

; Bundled WebNowPlaying.dll (MIT-licensed Rainmeter adapter fetched during build)
#if FileExists("vendor\WebNowPlaying.dll")
Source: "vendor\WebNowPlaying.dll"; DestDir: "{userappdata}\Rainmeter\Plugins"; Flags: ignoreversion
#endif

; Standalone publishable browser extension (kept locally for easy unpacked install / offline fallback)
Source: "..\extension\ytmusic-taskbar-bridge\*"; DestDir: "{app}\extension"; Flags: ignoreversion recursesubdirs createallsubdirs

; Optional Kodi Picture-in-Picture addon & TMDb Helper Elementum player
Source: "..\kodi\*"; DestDir: "{app}\kodi"; Components: kodi; Flags: ignoreversion recursesubdirs createallsubdirs

; Installer scripts, icons & documentation
Source: "post_install.ps1"; DestDir: "{app}"; Flags: ignoreversion
Source: "uninstall_cleanup.ps1"; DestDir: "{app}"; Flags: ignoreversion
Source: "extension_setup.html"; DestDir: "{app}"; Flags: ignoreversion
Source: "assets\ytmusic-taskbar.ico"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\README.md"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\PRIVACY.md"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{userprograms}\{#MyAppName}\Odśwież mostek i widżet"; Filename: "{userappdata}\Rainmeter\OdswiezMostek.cmd"; IconFilename: "{app}\ytmusic-taskbar.ico"
Name: "{userprograms}\{#MyAppName}\Ustawienia widżetu (Settings.inc)"; Filename: "notepad.exe"; Parameters: """{userdocs}\Rainmeter\Skins\YTMusicTaskbar\@Resources\Settings.inc"""
Name: "{userprograms}\{#MyAppName}\Rozszerzenie przeglądarki"; Filename: "{app}\extension_setup.html"; IconFilename: "{app}\ytmusic-taskbar.ico"
Name: "{userprograms}\{#MyAppName}\Odinstaluj {#MyAppName}"; Filename: "{uninstallexe}"

[Run]
; Main post-install setup (winget deps, WebNowPlaying.dll check, Pear patch, autostart, Kodi, launch Rainmeter + widget)
Filename: "powershell.exe"; Parameters: "{code:GetPostInstallArgs}"; StatusMsg: "{cm:StatusConfig}"; Flags: runhidden waituntilterminated

; Optional finish-page actions
#if ExtStoreUrl != ""
Filename: "{#ExtStoreUrl}"; Description: "{cm:RunExtStore}"; Flags: shellexec postinstall skipifsilent
#else
Filename: "{app}\extension_setup.html"; Description: "{cm:RunExtSetup}"; Flags: shellexec postinstall skipifsilent
#endif
Filename: "notepad.exe"; Parameters: """{userdocs}\Rainmeter\Skins\YTMusicTaskbar\@Resources\Settings.inc"""; Description: "{cm:RunSettings}"; Flags: postinstall skipifsilent unchecked

[UninstallRun]
Filename: "powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File ""{app}\uninstall_cleanup.ps1"""; Flags: runhidden waituntilterminated; RunOnceId: "YTMusicTaskbarCleanup"

[Code]
procedure InitializeWizard();
var
  I: Integer;
  HasKodi: Boolean;
begin
  // Automatically check the Kodi component only when Kodi is already installed on this PC
  HasKodi := DirExists(ExpandConstant('{userappdata}\Kodi'));
  for I := 0 to WizardForm.ComponentsList.Items.Count - 1 do
  begin
    if Pos('Kodi', WizardForm.ComponentsList.ItemCaption[I]) > 0 then
    begin
      WizardForm.ComponentsList.Checked[I] := HasKodi;
    end;
  end;
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  ResultCode: Integer;
begin
  Result := '';
  // Stop Rainmeter, bridge, hotkeys, and Pear Desktop cleanly before overwriting DLL plugins & ASAR
  Exec('taskkill.exe', '/IM Rainmeter.exe /F', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
  Exec('taskkill.exe', '/IM YTMHotkeys.exe /F', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
  Exec('taskkill.exe', '/IM "YouTube Music.exe" /F', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
  Exec('powershell.exe', '-NoProfile -WindowStyle Hidden -Command "Get-CimInstance Win32_Process | Where-Object { $_.Name -eq ''node.exe'' -and $_.CommandLine -like ''*ytm_pear_bridge.mjs*'' } | Stop-Process -Force -ErrorAction SilentlyContinue"', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
  Sleep(900);
end;

function GetPostInstallArgs(Param: String): String;
var
  Args: String;
begin
  Args := '-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "' + ExpandConstant('{app}\post_install.ps1') + '"';
  Args := Args + ' -InstallRoot "' + ExpandConstant('{app}') + '"';
  Args := Args + ' -RainmeterAppData "' + ExpandConstant('{userappdata}\Rainmeter') + '"';
  Args := Args + ' -LaunchAll';
  if WizardIsComponentSelected('deps') then
    Args := Args + ' -InstallDeps';
  if WizardIsComponentSelected('pear') then
    Args := Args + ' -PatchPear';
  if WizardIsComponentSelected('autostart') then
    Args := Args + ' -EnableAutostart';
  if WizardIsComponentSelected('kodi') then
    Args := Args + ' -InstallKodi';
  if WizardIsComponentSelected('adminhotkeys') then
    Args := Args + ' -InstallAdminHotkeys';
  Result := Args;
end;
