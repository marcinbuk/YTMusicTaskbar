; =============================================================================
; YTMusicTaskbar — One-File Windows Installer (Inno Setup 6)
; =============================================================================
; Compiles all components (Rainmeter skin, Node.js bridge, custom DLL plugins,
; WebNowPlaying.dll, Pear Desktop ASAR patcher, auto-updater, bug log reporter,
; Chrome/Edge extension, and optional Kodi/Elementum PiP addon) into a single
; self-contained Setup.exe.
;
; Build locally:  powershell -ExecutionPolicy Bypass -File installer\build_installer.ps1
; Build on CI:    .github/workflows/release.yml (windows-latest)
; =============================================================================

; Single source of truth: version comes from ..\version.json unless passed via /DMyAppVersion=...
#ifndef MyAppVersion
  #define VerFile FileOpen(AddBackslash(SourcePath) + "..\version.json")
  #if VerFile == 0
    #error "Could not open ..\version.json to read MyAppVersion"
  #endif
  #define VerLine ""
  #define VerIdx 0
  #define MyAppVersion ""
  #sub ParseVersionLine
    #expr VerLine = FileRead(VerFile)
    #if Pos('"version"', VerLine) > 0
      #expr VerLine = Copy(VerLine, Pos(':', VerLine) + 1)
      #expr VerLine = Copy(VerLine, Pos('"', VerLine) + 1)
      #expr MyAppVersion = Copy(VerLine, 1, Pos('"', VerLine) - 1)
    #endif
  #endsub
  #for {VerIdx = 0; !FileEof(VerFile) && MyAppVersion == ""; VerIdx++} ParseVersionLine
  #expr FileClose(VerFile)
  #if MyAppVersion == ""
    #error "Could not read ""version"" from ..\version.json (or pass /DMyAppVersion=x.y.z)"
  #endif
#endif

; The installer opens the published Chrome Web Store listing after setup.
#ifndef ExtStoreUrl
  #define ExtStoreUrl "https://chromewebstore.google.com/detail/ytmusictaskbar-bridge/pahklfafaclenfchmekchpddimkffmak"
#endif

; The WebNowPlaying plugin belongs to somebody else: only this very file goes into Setup (see its README.md)
#define WnpDll "third_party\WebNowPlaying\WebNowPlaying.dll"
#define WnpSha256 "a7d40b40ace888c338cd5ada2daf0841ea4fb74e84e93b5ad481aef006bf9765"
#if GetSHA256OfFile(AddBackslash(SourcePath) + WnpDll) != WnpSha256
  #error WebNowPlaying.dll is missing or is not the file with the checksum in WnpSha256
#endif

#define MyAppName "YTMusicTaskbar"
#define MyAppPublisher "marcinbuk"
#define MyAppURL "https://github.com/marcinbuk/YTMusicTaskbar"
; Programs of Windows always with their full path: without it, a file of the same name next to Setup would be started
#define PowerShell "{sys}\WindowsPowerShell\v1.0\powershell.exe"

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
; Only for the current user: all files go to folders that every program of this user can change, so nothing of it may run as administrator
PrivilegesRequired=lowest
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
Name: "english"; MessagesFile: "compiler:Default.isl"

[CustomMessages]
english.CompCore=Rainmeter taskbar widget, bridge and plugins (required)
english.CompDeps=Automatically install missing prerequisites via winget (Rainmeter, Node.js, YouTube Music)
english.CompPear=Set up Pear Desktop for background playback, playlists, and shuffle (turns off its own updates, which would undo this)
english.CompAutostart=Start the background bridge when Windows starts
english.CompKodi=Kodi + Picture-in-Picture (PiP) add-on and taskbar controls (installs Kodi if missing; programs on this PC can then control Kodi without a password)
english.CompElementum=Elementum + Elementum Burst + TMDb Helper + Elementum player for Kodi (add-ons by other authors; allows unknown sources in Kodi)
english.CompHotkeys=Enable Page Up / Page Down media keys in games running as administrator (requires UAC)
english.StartedAsAdmin=Setup was started as administrator. YTMusicTaskbar does not need this, and all programs that Setup starts would run as administrator too.%n%nIt is better to close Setup and start it with a normal double-click. Continue anyway?
english.StatusConfig=Setting up prerequisites, cover-art wallpaper, Pear Desktop, the bridge, and Rainmeter...
english.RunExtSetup=Install YTMusicTaskbar Bridge from the Chrome Web Store (optional)
english.RunExtStore=Get YTMusicTaskbar Bridge from the Chrome Web Store
english.RunSettings=Open widget settings file (Settings.inc)
english.StartRefresh=Refresh bridge and widget
english.StartUpdates=Check for updates
english.StartReport=Report a bug (send logs)
english.StartKodi=Install or repair Kodi + PiP + Elementum
english.StartWidgetSettings=Widget settings (Settings.inc)
english.StartExtension=Get the browser extension
english.StartUninstall=Uninstall YTMusicTaskbar
english.UninstHotkeys=Page Up and Page Down are set up for games that run as administrator. Windows will now ask for permission to remove that helper.
english.UninstHotkeysKept=The helper for games that run as administrator was not removed. To remove it later, open Task Scheduler and delete the task YTMusicHotkeysAdmin.
english.WallPageTitle=Cover & Thumbnail Desktop Wallpaper
english.WallPageDesc=Choose how the Windows desktop wallpaper behaves while playing music, videos, or live streams.
english.WallModeLbl=Desktop wallpaper style while playing (song covers, YouTube / Kodi / Netflix / Twitch / Kick thumbnails):
english.WallModeAmbient=Ambient — blurred ambient backdrop + crisp cover / thumbnail in center (recommended)
english.WallModeCenter=Center — clean uncropped cover / thumbnail on dark background
english.WallModeFill=Fill — cover / thumbnail fills the entire screen
english.WallModeOff=Off — disabled (keeps your regular Windows wallpaper)
english.WallHint=When playback pauses or stops, your regular Windows wallpaper is automatically restored. To turn it on or off later, right-click the widget and choose "Cover and video wallpaper on or off".

[Components]
Name: "core"; Description: "{cm:CompCore}"; Types: full compact custom; Flags: fixed
Name: "deps"; Description: "{cm:CompDeps}"; Types: full compact
Name: "pear"; Description: "{cm:CompPear}"; Types: full compact
Name: "autostart"; Description: "{cm:CompAutostart}"; Types: full compact
; checkablealone: the PiP add-on can be installed without Elementum
Name: "kodi"; Description: "{cm:CompKodi}"; Types: full; Flags: checkablealone
Name: "kodi\elementum"; Description: "{cm:CompElementum}"; Types: full
Name: "adminhotkeys"; Description: "{cm:CompHotkeys}"; Types: custom

[InstallDelete]
; Upgrades from v2.2.0 / v2.3.0: remove the program files of the discontinued Wallpapers Studio.
; Anything the user created there (watchlist.csv, cache, downloaded images) is left alone.
Type: files; Name: "{app}\wallpapers\index.html"
Type: files; Name: "{app}\wallpapers\server.mjs"
Type: files; Name: "{app}\wallpapers\set_slideshow.ps1"
Type: files; Name: "{app}\wallpapers\sources.mjs"
Type: dirifempty; Name: "{app}\wallpapers"
Type: files; Name: "{userprograms}\{#MyAppName}\Studio Tapet (Tapety z Watchlisty).lnk"
; Start Menu shortcuts had Polish names up to v2.3.0; remove them and old command names on upgrade.
Type: files; Name: "{userappdata}\Rainmeter\AktywujPlaylisty.cmd"
Type: files; Name: "{userappdata}\Rainmeter\OdswiezMostek.cmd"
Type: files; Name: "{userappdata}\Rainmeter\WlaczKlawiszeDlaGierAdmin.cmd"
Type: files; Name: "{userappdata}\Rainmeter\WylaczKlawiszeDlaGierAdmin.cmd"
Type: files; Name: "{userprograms}\{#MyAppName}\Odśwież mostek i widżet.lnk"
Type: files; Name: "{userprograms}\{#MyAppName}\Sprawdź aktualizacje.lnk"
Type: files; Name: "{userprograms}\{#MyAppName}\Zgłoś błąd (Wyślij logi).lnk"
Type: files; Name: "{userprograms}\{#MyAppName}\Zainstaluj lub napraw Kodi + PiP + Elementum.lnk"
Type: files; Name: "{userprograms}\{#MyAppName}\Ustawienia widżetu (Settings.inc).lnk"
Type: files; Name: "{userprograms}\{#MyAppName}\Rozszerzenie przeglądarki.lnk"
Type: files; Name: "{userprograms}\{#MyAppName}\Odinstaluj {#MyAppName}.lnk"
; Plugins get a new file name with every change because Rainmeter locks loaded DLLs.
Type: files; Name: "{userappdata}\Rainmeter\Plugins\YTMWall7.dll"
Type: files; Name: "{userappdata}\Rainmeter\Plugins\YTMWall8.dll"
Type: files; Name: "{userappdata}\Rainmeter\Plugins\TaskbarTop6.dll"
Type: files; Name: "{userappdata}\Rainmeter\Plugins\YTMKeySkip.dll"
Type: files; Name: "{userappdata}\Rainmeter\Plugins\YTMQueue22.dll"
Type: files; Name: "{userappdata}\Rainmeter\Plugins\YTMQueue23.dll"
Type: files; Name: "{userappdata}\Rainmeter\Plugins\YTMQueue24.dll"
Type: files; Name: "{userappdata}\Rainmeter\Plugins\YTMQueue25.dll"
Type: files; Name: "{userappdata}\Rainmeter\Plugins\YTMQueue26.dll"
Type: files; Name: "{userappdata}\Rainmeter\Plugins\YTMQueue27.dll"
; Copies set aside by SetRunningHotkeysAside
Type: files; Name: "{userappdata}\Rainmeter\YTMHotkeys.exe.old*"

[UninstallDelete]
; What the bridge and the updater saved while the widget was in use: lyrics, history, pictures, logs.
; Without the first line the folder of the skin stays, and an empty skin folder makes Rainmeter 5.0.1 crash when it is the only one.
Type: files; Name: "{code:SkinDir}\@Resources\KodiData.inc*"
Type: filesandordirs; Name: "{userappdata}\Rainmeter\ytm_lyrics"
Type: files; Name: "{userappdata}\Rainmeter\ytm_lyrics_now.txt"
Type: filesandordirs; Name: "{userappdata}\Rainmeter\ytm_kodi_cache"
Type: files; Name: "{userappdata}\Rainmeter\ytm_*.json*"
Type: files; Name: "{userappdata}\Rainmeter\ytm_pear_bridge.log*"
Type: files; Name: "{userappdata}\Rainmeter\ytm_kodi_pip_*.txt"
Type: files; Name: "{userappdata}\Rainmeter\ytm_dev_extensions.txt"
Type: files; Name: "{userappdata}\Rainmeter\.bridge_token*"
Type: filesandordirs; Name: "{app}\logs"
Type: files; Name: "{app}\update_skip.txt"
Type: files; Name: "{userappdata}\Rainmeter\YTMHotkeys.exe.old*"

[Files]
; Rainmeter skin (preserve the user's Settings.inc and Local.inc on upgrades!)
Source: "..\skin\*"; DestDir: "{code:SkinDir}"; Excludes: "@Resources\Settings.inc,@Resources\Local.inc,@Resources\Local,@Resources\KodiData.inc"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "..\skin\@Resources\Settings.inc"; DestDir: "{code:SkinDir}\@Resources"; Flags: onlyifdoesntexist
Source: "..\skin\@Resources\Local.inc"; DestDir: "{code:SkinDir}\@Resources"; Flags: onlyifdoesntexist

; Bridge scripts, Pear Desktop ASAR patcher, wallpaper helper, auto-updater, bug reporter, and launchers
Source: "..\bridge\*"; DestDir: "{userappdata}\Rainmeter"; Excludes: "*.log,*.bak,*.tmp,.bridge_token*,ytm_history.json,ytm_kodi_history.json,ytm_startup_state.json,ytm_extras_state.json,ytm_lyrics_now.txt,YTMHotkeys.exe"; Flags: ignoreversion
; The helper for games running as administrator has these rights itself, so Setup can neither stop nor overwrite it
Source: "..\bridge\YTMHotkeys.exe"; DestDir: "{userappdata}\Rainmeter"; BeforeInstall: SetRunningHotkeysAside; Flags: ignoreversion
Source: "..\version.json"; DestDir: "{userappdata}\Rainmeter"; Flags: ignoreversion
Source: "..\version.json"; DestDir: "{app}"; Flags: ignoreversion

; Custom Rainmeter 64-bit plugins
Source: "..\plugins\*.dll"; DestDir: "{userappdata}\Rainmeter\Plugins"; Flags: ignoreversion

; WebNowPlaying.dll (MIT licence). Other skins use it too: a newer one is not replaced, and the uninstaller leaves it
; (see CurUninstallStepChanged).
Source: "{#WnpDll}"; DestDir: "{userappdata}\Rainmeter\Plugins"
Source: "third_party\WebNowPlaying\LICENSE.txt"; DestDir: "{app}"; DestName: "LICENSE-WebNowPlaying.txt"; Flags: ignoreversion

; Standalone publishable browser extension (kept locally for easy unpacked install / offline fallback)
Source: "..\extension\ytmusic-taskbar-bridge\*"; DestDir: "{app}\extension"; Flags: ignoreversion recursesubdirs createallsubdirs

; Bundled Kodi Picture-in-Picture addon & TMDb Helper Elementum player (kept available for one-click Kodi setup anytime)
Source: "..\kodi\*"; DestDir: "{app}\kodi"; Excludes: "__pycache__"; Flags: ignoreversion recursesubdirs createallsubdirs

; Installer scripts, icons & documentation
Source: "post_install.ps1"; DestDir: "{app}"; Flags: ignoreversion
Source: "install_kodi_stack.ps1"; DestDir: "{app}"; Flags: ignoreversion
Source: "uninstall_cleanup.ps1"; DestDir: "{app}"; Flags: ignoreversion
Source: "extension_setup.html"; DestDir: "{app}"; Flags: ignoreversion
Source: "assets\ytmusic-taskbar.ico"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\README.md"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\PRIVACY.md"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\LICENSE"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{userprograms}\{#MyAppName}\{cm:StartRefresh}"; Filename: "{userappdata}\Rainmeter\RestartBridgeAndWidget.cmd"; IconFilename: "{app}\ytmusic-taskbar.ico"
Name: "{userprograms}\{#MyAppName}\{cm:StartUpdates}"; Filename: "{#PowerShell}"; Parameters: "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File ""{userappdata}\Rainmeter\ytm_updater.ps1"" -Mode Manual"; IconFilename: "{app}\ytmusic-taskbar.ico"
Name: "{userprograms}\{#MyAppName}\{cm:StartReport}"; Filename: "{#PowerShell}"; Parameters: "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File ""{userappdata}\Rainmeter\ytm_report_bug.ps1"""; IconFilename: "{app}\ytmusic-taskbar.ico"
Name: "{userprograms}\{#MyAppName}\{cm:StartKodi}"; Filename: "{#PowerShell}"; Parameters: "-NoProfile -ExecutionPolicy Bypass -File ""{app}\install_kodi_stack.ps1"" -InstallKodiApp -InstallPiP -InstallElementum -KodiPayloadDir ""{app}\kodi"""; IconFilename: "{app}\ytmusic-taskbar.ico"
Name: "{userprograms}\{#MyAppName}\{cm:StartWidgetSettings}"; Filename: "{sys}\notepad.exe"; Parameters: """{code:SkinDir}\@Resources\Settings.inc"""
Name: "{userprograms}\{#MyAppName}\{cm:StartExtension}"; Filename: "{app}\extension_setup.html"; IconFilename: "{app}\ytmusic-taskbar.ico"
Name: "{userprograms}\{#MyAppName}\{cm:StartUninstall}"; Filename: "{uninstallexe}"

[Run]
; Main post-install setup (winget deps, wallpaper mode, WebNowPlaying.dll check, Pear patch, autostart, Kodi, launch Rainmeter + widget)
Filename: "{#PowerShell}"; Parameters: "{code:GetPostInstallArgs}"; StatusMsg: "{cm:StatusConfig}"; Flags: runhidden waituntilterminated

; Optional finish-page actions
#if ExtStoreUrl != ""
Filename: "{#ExtStoreUrl}"; Description: "{cm:RunExtStore}"; Flags: shellexec postinstall skipifsilent
#else
Filename: "{app}\extension_setup.html"; Description: "{cm:RunExtSetup}"; Flags: shellexec postinstall skipifsilent
#endif
Filename: "{sys}\notepad.exe"; Parameters: """{code:SkinDir}\@Resources\Settings.inc"""; Description: "{cm:RunSettings}"; Flags: postinstall skipifsilent unchecked

[UninstallRun]
Filename: "{#PowerShell}"; Parameters: "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File ""{app}\uninstall_cleanup.ps1"""; Flags: runhidden waituntilterminated; RunOnceId: "YTMusicTaskbarCleanup"

[Code]
var
  WallPage: TWizardPage;
  WallModeCombo: TNewComboBox;
  RainmeterWasOpen, PearWasOpen: Boolean;

// Up to v2.5.1 Setup could also install "for all users". What it saved about that is in HKLM, where Setup itself no longer looks.
function AllUsersValue(const Name: String): String;
begin
  if not RegQueryStringValue(HKLM64, 'Software\Microsoft\Windows\CurrentVersion\Uninstall\{9B4E2C8A-6E54-4B73-9C4D-7F9A6A1E3D21}_is1', Name, Result) then
    Result := '';
end;

// An update that ytm_updater.ps1 has started. Nobody sees the pages with the options, so nobody has chosen anything:
// what was removed or turned off since the installation has to stay that way.
function IsSilentUpdate(): Boolean;
begin
  Result := WizardSilent() and ((WizardForm.PrevAppDir <> '') or (AllUsersValue('Inno Setup: App Path') <> ''));
end;

// Everything that Setup starts gets its rights, also Rainmeter and the bridge, whose files every program can change.
// Nothing can be done about it where Windows never asks for permission (UAC is off).
function InitializeSetup(): Boolean;
var
  Uac: Cardinal;
begin
  Result := True;
  if WizardSilent() or not IsAdmin() then Exit;
  if not RegQueryDWordValue(HKLM, 'SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System', 'EnableLUA', Uac) or (Uac = 0) then Exit;
  Result := (MsgBox(CustomMessage('StartedAsAdmin'), mbConfirmation, MB_YESNO or MB_DEFBUTTON2) = IDYES);
end;

// Returns False only when Windows found no such program running
function CloseProgram(const Exe: String): Boolean;
var
  ResultCode: Integer;
begin
  Exec(ExpandConstant('{sys}\taskkill.exe'), '/IM "' + Exe + '" /F', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
  Result := (ResultCode <> 128);
end;

// Where Rainmeter keeps its skins: Rainmeter.ini says so once Rainmeter has run, and until then it is the Documents folder.
function SkinDir(Param: String): String;
var
  Skins: String;
begin
  Skins := Trim(GetIniString('Rainmeter', 'SkinPath', '', ExpandConstant('{userappdata}\Rainmeter\Rainmeter.ini')));
  if (Skins = '') or (Pos('%', Skins) > 0) then
    Skins := ExpandConstant('{userdocs}\Rainmeter\Skins');
  Result := AddBackslash(Skins) + 'YTMusicTaskbar';
end;

// Windows does not let anyone overwrite a running program, and Setup would give up after it has closed everything else.
// A running program can be renamed, though: the old copy works on until the next sign-in, which starts the new one.
procedure SetRunningHotkeysAside();
var
  Exe: String;
  I: Integer;
begin
  Exe := ExpandConstant('{userappdata}\Rainmeter\YTMHotkeys.exe');
  if not FileExists(Exe) or DeleteFile(Exe) then Exit;
  for I := 1 to 9 do
    if RenameFile(Exe, Exe + '.old' + IntToStr(I)) then Exit;
end;

function DecodeUtf8Bytes(const Raw: AnsiString; StartIdx: Integer): String;
var
  I, Len, B1, B2, B3, Cp: Integer;
begin
  Result := '';
  Len := Length(Raw);
  I := StartIdx;
  while I <= Len do
  begin
    B1 := Ord(Raw[I]);
    if B1 < $80 then
    begin
      Result := Result + Chr(B1);
      I := I + 1;
    end
    else if ((B1 and $E0) = $C0) and (I + 1 <= Len) then
    begin
      B2 := Ord(Raw[I + 1]);
      Cp := ((B1 and $1F) shl 6) or (B2 and $3F);
      Result := Result + Chr(Cp);
      I := I + 2;
    end
    else if ((B1 and $F0) = $E0) and (I + 2 <= Len) then
    begin
      B2 := Ord(Raw[I + 1]);
      B3 := Ord(Raw[I + 2]);
      Cp := ((B1 and $0F) shl 12) or ((B2 and $3F) shl 6) or (B3 and $3F);
      Result := Result + Chr(Cp);
      I := I + 3;
    end
    else
    begin
      Result := Result + Chr(B1);
      I := I + 1;
    end;
  end;
end;

function DecodeSettingsContent(const Raw: AnsiString): String;
var
  I, Len, CodeUnit: Integer;
begin
  Len := Length(Raw);
  if (Len >= 2) and (Ord(Raw[1]) = $FF) and (Ord(Raw[2]) = $FE) then
  begin
    Result := '';
    I := 3;
    while I + 1 <= Len do
    begin
      CodeUnit := Ord(Raw[I]) + (Ord(Raw[I + 1]) * 256);
      Result := Result + Chr(CodeUnit);
      I := I + 2;
    end;
  end
  else if (Len >= 3) and (Ord(Raw[1]) = $EF) and (Ord(Raw[2]) = $BB) and (Ord(Raw[3]) = $BF) then
  begin
    Result := DecodeUtf8Bytes(Raw, 4);
  end
  else
  begin
    Result := DecodeUtf8Bytes(Raw, 1);
  end;
end;

function ReadExistingWallpaperMode(): String;
var
  SettingsFile, Content, Line, Key, Val: String;
  Raw: AnsiString;
  P, EqPos: Integer;
begin
  Result := 'Ambient';
  SettingsFile := SkinDir('') + '\@Resources\Settings.inc';
  if not FileExists(SettingsFile) then Exit;
  if not LoadStringFromFile(SettingsFile, Raw) then Exit;
  Content := DecodeSettingsContent(Raw);
  StringChangeEx(Content, #13#10, #10, True);
  StringChangeEx(Content, #13, #10, True);
  while Content <> '' do
  begin
    P := Pos(#10, Content);
    if P > 0 then
    begin
      Line := Trim(Copy(Content, 1, P - 1));
      Delete(Content, 1, P);
    end
    else
    begin
      Line := Trim(Content);
      Content := '';
    end;
    if (Line = '') or (Line[1] = ';') or (Line[1] = '[') then Continue;
    EqPos := Pos('=', Line);
    if EqPos > 1 then
    begin
      Key := LowerCase(Trim(Copy(Line, 1, EqPos - 1)));
      Val := Trim(Copy(Line, EqPos + 1, Length(Line)));
      if Key = 'wallpapermode' then
      begin
        Result := Val;
        Exit;
      end;
    end;
  end;
end;

function GetSelectedWallMode(): String;
begin
  case WallModeCombo.ItemIndex of
    0: Result := 'Ambient';
    1: Result := 'Center';
    2: Result := 'Fill';
    3: Result := 'Off';
  else
    Result := 'Ambient';
  end;
end;

procedure InitializeWizard();
var
  I: Integer;
  HasKodi: Boolean;
  ModeVal, Components: String;
  LblMode, LblHint: TNewStaticText;
begin
  // First install: check Kodi components only when Kodi is already installed on this PC.
  // Updates (including the silent ones started by ytm_updater.ps1) keep the components chosen
  // earlier, so nobody gets the PiP add-on or Elementum they did not ask for.
  if (WizardForm.PrevAppDir = '') and (ExpandConstant('{param:COMPONENTS|}') = '') then
  begin
    HasKodi := DirExists(ExpandConstant('{userappdata}\Kodi'));
    for I := 0 to WizardForm.ComponentsList.Items.Count - 1 do
    begin
      if Pos('Kodi', WizardForm.ComponentsList.ItemCaption[I]) > 0 then
      begin
        WizardForm.ComponentsList.Checked[I] := HasKodi;
      end;
    end;
    // Setup remembers these only for its own kind of installation
    Components := AllUsersValue('Inno Setup: Deselected Components');
    StringChangeEx(Components, ',', ',!', True);
    if Components <> '' then Components := ',!' + Components;
    if AllUsersValue('Inno Setup: Selected Components') <> '' then
      WizardSelectComponents(AllUsersValue('Inno Setup: Selected Components') + Components);
  end;

  ModeVal := ReadExistingWallpaperMode();

  WallPage := CreateCustomPage(
    wpSelectComponents,
    ExpandConstant('{cm:WallPageTitle}'),
    ExpandConstant('{cm:WallPageDesc}')
  );

  LblMode := TNewStaticText.Create(WallPage);
  LblMode.Parent := WallPage.Surface;
  LblMode.Left := 0;
  LblMode.Top := 0;
  LblMode.Width := WallPage.SurfaceWidth;
  LblMode.Height := ScaleY(30);
  LblMode.AutoSize := False;
  LblMode.WordWrap := True;
  LblMode.Caption := ExpandConstant('{cm:WallModeLbl}');

  WallModeCombo := TNewComboBox.Create(WallPage);
  WallModeCombo.Parent := WallPage.Surface;
  WallModeCombo.Left := 0;
  WallModeCombo.Top := LblMode.Top + LblMode.Height + ScaleY(6);
  WallModeCombo.Width := WallPage.SurfaceWidth;
  WallModeCombo.Style := csDropDownList;
  WallModeCombo.Items.Add(ExpandConstant('{cm:WallModeAmbient}'));
  WallModeCombo.Items.Add(ExpandConstant('{cm:WallModeCenter}'));
  WallModeCombo.Items.Add(ExpandConstant('{cm:WallModeFill}'));
  WallModeCombo.Items.Add(ExpandConstant('{cm:WallModeOff}'));
  if SameText(ModeVal, 'Center') then WallModeCombo.ItemIndex := 1
  else if SameText(ModeVal, 'Fill') then WallModeCombo.ItemIndex := 2
  else if SameText(ModeVal, 'Off') then WallModeCombo.ItemIndex := 3
  else WallModeCombo.ItemIndex := 0;

  LblHint := TNewStaticText.Create(WallPage);
  LblHint.Parent := WallPage.Surface;
  LblHint.Left := 0;
  LblHint.Top := WallModeCombo.Top + WallModeCombo.Height + ScaleY(18);
  LblHint.Width := WallPage.SurfaceWidth;
  LblHint.Height := ScaleY(64);
  LblHint.AutoSize := False;
  LblHint.WordWrap := True;
  LblHint.Caption := ExpandConstant('{cm:WallHint}');
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  ResultCode: Integer;
begin
  Result := '';
  // Stop Rainmeter, bridge, hotkeys, and Pear Desktop cleanly before overwriting files
  RainmeterWasOpen := CloseProgram('Rainmeter.exe');
  CloseProgram('YTMHotkeys.exe');
  PearWasOpen := CloseProgram('YouTube Music.exe');
  if CloseProgram('Pear Desktop.exe') then PearWasOpen := True;
  Exec(ExpandConstant('{#PowerShell}'), '-NoProfile -WindowStyle Hidden -Command "Get-CimInstance Win32_Process | Where-Object { $_.Name -eq ''node.exe'' -and $_.CommandLine -like ''*ytm_pear_bridge.mjs*'' } | Stop-Process -Force -ErrorAction SilentlyContinue"', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
  Sleep(900);
end;

function GetPostInstallArgs(Param: String): String;
var
  Args: String;
begin
  Args := '-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "' + ExpandConstant('{app}\post_install.ps1') + '"';
  Args := Args + ' -InstallRoot "' + ExpandConstant('{app}') + '"';
  Args := Args + ' -RainmeterAppData "' + ExpandConstant('{userappdata}\Rainmeter') + '"';
  Args := Args + ' -RainmeterSkinsDir "' + SkinDir('') + '"';
  if IsSilentUpdate() then
  begin
    Args := Args + ' -Update';
    if not RainmeterWasOpen then
      Args := Args + ' -RainmeterWasClosed';
    if not PearWasOpen then
      Args := Args + ' -PearWasClosed';
  end
  else
    Args := Args + ' -WallpaperMode "' + GetSelectedWallMode() + '"';
  Args := Args + ' -LaunchAll';
  if WizardIsComponentSelected('deps') then
    Args := Args + ' -InstallDeps';
  if WizardIsComponentSelected('pear') then
    Args := Args + ' -PatchPear';
  if WizardIsComponentSelected('autostart') then
    Args := Args + ' -EnableAutostart';
  if WizardIsComponentSelected('kodi') then
    Args := Args + ' -InstallKodi';
  if WizardIsComponentSelected('kodi\elementum') then
    Args := Args + ' -InstallElementum';
  // A silent update must not ask for administrator rights, nor turn the helper on again after the user turned it off
  if WizardIsComponentSelected('adminhotkeys') and not IsSilentUpdate() then
    Args := Args + ' -InstallAdminHotkeys';
  Result := Args;
end;

// The helper for games that run as administrator has these rights itself, so removing it takes them too. Windows asks for
// them even when the uninstaller is silent: otherwise a task that starts as administrator would stay here for good.
procedure RemoveAdminHelper();
var
  ResultCode: Integer;
begin
  if not Exec(ExpandConstant('{sys}\schtasks.exe'), '/Query /TN "YTMusicHotkeysAdmin"', '', SW_HIDE, ewWaitUntilTerminated, ResultCode) then Exit;
  if ResultCode <> 0 then Exit;
  SuppressibleMsgBox(CustomMessage('UninstHotkeys'), mbInformation, MB_OK, IDOK);
  if Exec(ExpandConstant('{#PowerShell}'), '-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "' + ExpandConstant('{userappdata}\Rainmeter\AdminGameHotkeys.ps1') + '" -Disable', '',
    SW_HIDE, ewWaitUntilTerminated, ResultCode) and (ResultCode = 0) then Exit;
  Log('The task YTMusicHotkeysAdmin is still there.');
  SuppressibleMsgBox(CustomMessage('UninstHotkeysKept'), mbError, MB_OK, IDOK);
end;

// Rainmeter.ini has a section for every skin, with Active=1 or higher while the skin is shown. It also names skins
// that were never there: a new Rainmeter lists its own, but does not bring them when it finds a skins folder.
function OtherSkinsShown(): Boolean;
var
  Lines: TStringList;
  Line, Skin, SkinsFolder: String;
  I: Integer;
begin
  Result := False;
  Skin := '';
  SkinsFolder := ExtractFileDir(SkinDir(''));
  Lines := TStringList.Create;
  try
    try
      Lines.LoadFromFile(ExpandConstant('{userappdata}\Rainmeter\Rainmeter.ini'));
      for I := 0 to Lines.Count - 1 do
      begin
        Line := Lowercase(Trim(Lines[I]));
        if Pos('[', Line) = 1 then
          Skin := Copy(Line, 2, Length(Line) - 2)
        else if (Pos('active=', Line) = 1) and (Line <> 'active=0') and (Skin <> 'ytmusictaskbar') and
          (Pos('ytmusictaskbar\', Skin) <> 1) and DirExists(SkinsFolder + '\' + Skin) then
          Result := True;
      end;
    except
      Log('Rainmeter.ini cannot be read: ' + GetExceptionMessage);
    end;
  finally
    Lines.Free;
  end;
end;

procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
var
  Exe, SharedPlugin: String;
  ResultCode: Integer;
begin
  // Other skins may need this plugin, so it is out of the way while the files are deleted
  SharedPlugin := ExpandConstant('{userappdata}\Rainmeter\Plugins\WebNowPlaying.dll');
  if CurUninstallStep = usUninstall then
  begin
    RainmeterWasOpen := (FindWindowByClassName('DummyRainWClass') <> 0);
    RemoveAdminHelper();
    RenameFile(SharedPlugin, SharedPlugin + '.keep');
  end
  else if CurUninstallStep = usPostUninstall then
  begin
    RenameFile(SharedPlugin + '.keep', SharedPlugin);
    // uninstall_cleanup.ps1 has closed Rainmeter. It comes back only for other skins: without any it shows an error.
    if not RainmeterWasOpen or not OtherSkinsShown() then Exit;
    Exe := ExpandConstant('{commonpf64}\Rainmeter\Rainmeter.exe');
    if not FileExists(Exe) then Exe := ExpandConstant('{commonpf32}\Rainmeter\Rainmeter.exe');
    if not FileExists(Exe) then Exit;
    if not Exec(Exe, '', '', SW_SHOWNORMAL, ewNoWait, ResultCode) then Log('Rainmeter did not start: ' + SysErrorMessage(ResultCode));
  end;
end;
