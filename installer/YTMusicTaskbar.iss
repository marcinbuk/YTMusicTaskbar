; =============================================================================
; YTMusicTaskbar — One-File Windows Installer (Inno Setup 6)
; =============================================================================
; Compiles all components (Rainmeter skin, Node.js bridge, custom DLL plugins,
; WebNowPlaying.dll, Pear Desktop ASAR patcher, Watchlist Wallpapers Studio,
; Chrome/Edge extension, and optional Kodi/Elementum PiP addon) into a single
; self-contained Setup.exe.
;
; Build locally:  powershell -ExecutionPolicy Bypass -File installer\build_installer.ps1
; Build on CI:    .github/workflows/release.yml (windows-latest)
; =============================================================================

#ifndef MyAppVersion
  #define MyAppVersion "2.3.0"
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
polish.CompCore=Widżet paska zadań Rainmeter, mostek, wtyczki i Studio Tapet (wymagane)
english.CompCore=Rainmeter taskbar widget, bridge, plugins and Wallpapers Studio (required)
polish.CompDeps=Automatycznie doinstaluj brakujące wymagania przez winget (Rainmeter, Node.js, YouTube Music)
english.CompDeps=Automatically install missing prerequisites via winget (Rainmeter, Node.js, YouTube Music)
polish.CompPear=Skonfiguruj i spatchuj YouTube Music (Pear Desktop) do pracy w tle, playlist i shuffle
english.CompPear=Configure and patch YouTube Music (Pear Desktop) for hidden mode, playlists and shuffle
polish.CompAutostart=Uruchamiaj mostek automatycznie wraz ze startem Windows
english.CompAutostart=Start the background bridge automatically with Windows
polish.CompKodi=Kodi + dodatek Obraz w obrazie (PiP) i integracja z paskiem zadań (doinstaluje Kodi jeśli brak)
english.CompKodi=Kodi + Picture-in-Picture (PiP) addon and taskbar integration (installs Kodi if missing)
polish.CompElementum=Elementum + Elementum Burst + TMDb Helper + player Elementum dla Kodi
english.CompElementum=Elementum + Elementum Burst + TMDb Helper + Elementum player for Kodi
polish.CompHotkeys=Skróty Page Up / Page Down także w grach uruchamianych jako Administrator (wymaga UAC)
english.CompHotkeys=Page Up / Page Down hotkeys inside Administrator / anti-cheat games (prompts UAC)
polish.StatusConfig=Konfigurowanie wymagań, tapet, Pear Desktop, mostka i uruchamianie widżetu Rainmeter...
english.StatusConfig=Configuring prerequisites, wallpapers, Pear Desktop, bridge and launching Rainmeter widget...
polish.RunExtSetup=Otwórz instrukcję dodania rozszerzenia przeglądarki (YouTube, Spotify, Twitch, Kick, PiP)
english.RunExtSetup=Open browser extension setup (YouTube, Spotify, Twitch, Kick, PiP)
polish.RunExtStore=Zainstaluj rozszerzenie YTMusicTaskbar Bridge ze sklepu przeglądarki
english.RunExtStore=Install YTMusicTaskbar Bridge browser extension from the store
polish.RunWallStudio=Otwórz Studio Tapet (wyszukaj tapety z filmów, seriali, gier lub watchlisty IMDb)
english.RunWallStudio=Open Wallpapers Studio (find HD/4K wallpapers from movies, TV, games or IMDb watchlist)
polish.RunSettings=Otwórz plik ustawień widżetu (Settings.inc)
english.RunSettings=Open widget settings file (Settings.inc)
polish.WallPageTitle=Ustawienia tapet pulpitu
english.WallPageTitle=Desktop Wallpaper Settings
polish.WallPageDesc=Skonfiguruj tapety z okładek utworów oraz folder tapet wyświetlanych, gdy muzyka jest zatrzymana.
english.WallPageDesc=Configure live cover-art wallpapers and the fallback wallpaper folder shown while music is paused.
polish.WallModeLbl=Tapeta z okładki podczas odtwarzania muzyki:
english.WallModeLbl=Cover art wallpaper while playing music:
polish.WallModeAmbient=Ambient — rozmyte tło + okładka na środku (zalecane)
english.WallModeAmbient=Ambient — blurred ambient backdrop + cover art in center (recommended)
polish.WallModeCenter=Center — czysta okładka na ciemnym tle
english.WallModeCenter=Center — clean uncropped cover art on dark background
polish.WallModeFill=Fill — okładka wypełnia cały ekran
english.WallModeFill=Fill — cover art fills the entire screen
polish.WallModeOff=Off — wyłączone (zostawia standardową tapetę Windows)
english.WallModeOff=Off — disabled (keeps your regular Windows wallpaper)
polish.WallFolderLbl=Folder tapet rezerwowych (pauza / start Windows — zostaw puste, aby wyłączyć):
english.WallFolderLbl=Fallback wallpapers folder (when paused / on startup — leave blank to disable):
polish.WallBrowseBtn=Przeglądaj...
english.WallBrowseBtn=Browse...
polish.WallBrowsePrompt=Wybierz folder z tapetami rezerwowymi dla YTMusicTaskbar:
english.WallBrowsePrompt=Choose fallback wallpapers folder for YTMusicTaskbar:
polish.WallMinLbl=Automatyczna zmiana tapety rezerwowej co (minuty, 0 = tylko na pauzie/starcie):
english.WallMinLbl=Rotate fallback wallpaper every (minutes, 0 = only on pause/startup):
polish.WallHint=Wskazówka: po instalacji możesz kliknąć PPM na widżet → „Watchlist Wallpapers Studio”, aby jednym kliknięciem zebrać tapety Full HD / 4K ze swojej watchlisty IMDb albo z dowolnych filmów, seriali i gier.
english.WallHint=Tip: after installation, right-click the widget → "Watchlist Wallpapers Studio" to build your wallpaper folder from an IMDb watchlist CSV or any movie, TV series, or game.

[Components]
Name: "core"; Description: "{cm:CompCore}"; Types: full compact custom; Flags: fixed
Name: "deps"; Description: "{cm:CompDeps}"; Types: full compact
Name: "pear"; Description: "{cm:CompPear}"; Types: full compact
Name: "autostart"; Description: "{cm:CompAutostart}"; Types: full compact
Name: "kodi"; Description: "{cm:CompKodi}"; Types: full
Name: "kodi\elementum"; Description: "{cm:CompElementum}"; Types: full
Name: "adminhotkeys"; Description: "{cm:CompHotkeys}"; Types: custom

[Files]
; Rainmeter skin (preserve existing Settings.inc on upgrades!)
Source: "..\skin\*"; DestDir: "{userdocs}\Rainmeter\Skins\YTMusicTaskbar"; Excludes: "@Resources\Settings.inc,@Resources\KodiData.inc"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "..\skin\@Resources\Settings.inc"; DestDir: "{userdocs}\Rainmeter\Skins\YTMusicTaskbar\@Resources"; Flags: onlyifdoesntexist

; Bridge scripts, Pear Desktop ASAR patcher, wallpaper helper, auto-updater, bug reporter, and launchers
Source: "..\bridge\*"; DestDir: "{userappdata}\Rainmeter"; Excludes: "*.log,*.bak,*.tmp,ytm_history.json,ytm_kodi_history.json,ytm_startup_state.json,ytm_extras_state.json"; Flags: ignoreversion
Source: "..\version.json"; DestDir: "{userappdata}\Rainmeter"; Flags: ignoreversion
Source: "..\version.json"; DestDir: "{app}"; Flags: ignoreversion

; Custom Rainmeter 64-bit plugins
Source: "..\plugins\*.dll"; DestDir: "{userappdata}\Rainmeter\Plugins"; Flags: ignoreversion

; Bundled WebNowPlaying.dll (MIT-licensed Rainmeter adapter fetched during build)
#if FileExists("vendor\WebNowPlaying.dll")
Source: "vendor\WebNowPlaying.dll"; DestDir: "{userappdata}\Rainmeter\Plugins"; Flags: ignoreversion
#endif

; Built-in Watchlist Wallpapers Studio (pure Node.js, zero API keys, zero Python needed)
Source: "..\wallpapers\*"; DestDir: "{app}\wallpapers"; Excludes: "cache\*,audit_state.json,watchlist.csv"; Flags: ignoreversion recursesubdirs createallsubdirs

; Standalone publishable browser extension (kept locally for easy unpacked install / offline fallback)
Source: "..\extension\ytmusic-taskbar-bridge\*"; DestDir: "{app}\extension"; Flags: ignoreversion recursesubdirs createallsubdirs

; Bundled Kodi Picture-in-Picture addon & TMDb Helper Elementum player (kept available for one-click Kodi setup anytime)
Source: "..\kodi\*"; DestDir: "{app}\kodi"; Flags: ignoreversion recursesubdirs createallsubdirs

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
Name: "{userprograms}\{#MyAppName}\Odśwież mostek i widżet"; Filename: "{userappdata}\Rainmeter\OdswiezMostek.cmd"; IconFilename: "{app}\ytmusic-taskbar.ico"
Name: "{userprograms}\{#MyAppName}\Studio Tapet (Tapety z Watchlisty)"; Filename: "powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File ""{userappdata}\Rainmeter\ytm_wall_tool.ps1"" -Action OpenStudio"; IconFilename: "{app}\ytmusic-taskbar.ico"
Name: "{userprograms}\{#MyAppName}\Sprawdź aktualizacje"; Filename: "powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File ""{userappdata}\Rainmeter\ytm_updater.ps1"" -Mode Manual"; IconFilename: "{app}\ytmusic-taskbar.ico"
Name: "{userprograms}\{#MyAppName}\Zgłoś błąd (Wyślij logi)"; Filename: "powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File ""{userappdata}\Rainmeter\ytm_report_bug.ps1"""; IconFilename: "{app}\ytmusic-taskbar.ico"
Name: "{userprograms}\{#MyAppName}\Zainstaluj lub napraw Kodi + PiP + Elementum"; Filename: "powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -File ""{app}\install_kodi_stack.ps1"" -InstallKodiApp -InstallPiP -InstallElementum -KodiPayloadDir ""{app}\kodi"""; IconFilename: "{app}\ytmusic-taskbar.ico"
Name: "{userprograms}\{#MyAppName}\Ustawienia widżetu (Settings.inc)"; Filename: "notepad.exe"; Parameters: """{userdocs}\Rainmeter\Skins\YTMusicTaskbar\@Resources\Settings.inc"""
Name: "{userprograms}\{#MyAppName}\Rozszerzenie przeglądarki"; Filename: "{app}\extension_setup.html"; IconFilename: "{app}\ytmusic-taskbar.ico"
Name: "{userprograms}\{#MyAppName}\Odinstaluj {#MyAppName}"; Filename: "{uninstallexe}"

[Run]
; Main post-install setup (winget deps, wallpaper settings, WebNowPlaying.dll check, Pear patch, autostart, Kodi, launch Rainmeter + widget)
Filename: "powershell.exe"; Parameters: "{code:GetPostInstallArgs}"; StatusMsg: "{cm:StatusConfig}"; Flags: runhidden waituntilterminated

; Optional finish-page actions
#if ExtStoreUrl != ""
Filename: "{#ExtStoreUrl}"; Description: "{cm:RunExtStore}"; Flags: shellexec postinstall skipifsilent
#else
Filename: "{app}\extension_setup.html"; Description: "{cm:RunExtSetup}"; Flags: shellexec postinstall skipifsilent
#endif
Filename: "powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File ""{userappdata}\Rainmeter\ytm_wall_tool.ps1"" -Action OpenStudio"; Description: "{cm:RunWallStudio}"; Flags: runhidden postinstall skipifsilent unchecked
Filename: "notepad.exe"; Parameters: """{userdocs}\Rainmeter\Skins\YTMusicTaskbar\@Resources\Settings.inc"""; Description: "{cm:RunSettings}"; Flags: postinstall skipifsilent unchecked

[UninstallRun]
Filename: "powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File ""{app}\uninstall_cleanup.ps1"""; Flags: runhidden waituntilterminated; RunOnceId: "YTMusicTaskbarCleanup"

[Code]
var
  WallPage: TWizardPage;
  WallModeCombo: TNewComboBox;
  WallFolderEdit: TEdit;
  WallMinEdit: TEdit;

function GetDefaultWallFolder(): String;
var
  PicsDir: String;
begin
  PicsDir := '';
  if RegQueryStringValue(HKCU, 'Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders', 'My Pictures', PicsDir) then
  begin
    StringChangeEx(PicsDir, '%USERPROFILE%', GetEnv('USERPROFILE'), True);
  end;
  if (PicsDir = '') or (Pos('%', PicsDir) > 0) then
    PicsDir := AddBackslash(GetEnv('USERPROFILE')) + 'Pictures';
  Result := AddBackslash(PicsDir) + 'Tapety z watchlisty';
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

procedure ReadExistingWallpaperSettings(var ModeVal, FolderVal, MinVal: String; var FoundExisting: Boolean);
var
  SettingsFile, Content, Line, Key, Val: String;
  Raw: AnsiString;
  P, EqPos: Integer;
begin
  FoundExisting := False;
  SettingsFile := ExpandConstant('{userdocs}\Rainmeter\Skins\YTMusicTaskbar\@Resources\Settings.inc');
  if not FileExists(SettingsFile) then Exit;
  if not LoadStringFromFile(SettingsFile, Raw) then Exit;
  Content := DecodeSettingsContent(Raw);
  StringChangeEx(Content, #13#10, #10, True);
  StringChangeEx(Content, #13, #10, True);
  FoundExisting := True;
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
      if Key = 'wallpapermode' then ModeVal := Val
      else if Key = 'moviewallfolder' then FolderVal := Val
      else if Key = 'moviewallminutes' then MinVal := Val;
    end;
  end;
end;

procedure OnWallBrowseClick(Sender: TObject);
var
  Dir: String;
begin
  Dir := Trim(WallFolderEdit.Text);
  if (Dir = '') or (not DirExists(Dir)) then
    Dir := ExtractFileDir(GetDefaultWallFolder());
  if BrowseForFolder(ExpandConstant('{cm:WallBrowsePrompt}'), Dir, True) then
    WallFolderEdit.Text := Dir;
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
  HasKodi, FoundExisting: Boolean;
  ModeVal, FolderVal, MinVal: String;
  LblMode, LblFolder, LblMin, LblHint: TNewStaticText;
  BrowseBtn: TNewButton;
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

  // Read existing Settings.inc on upgrade so user settings are never lost
  ModeVal := 'Ambient';
  FolderVal := GetDefaultWallFolder();
  MinVal := '30';
  ReadExistingWallpaperSettings(ModeVal, FolderVal, MinVal, FoundExisting);

  // Build dedicated Wallpaper Settings wizard page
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
  LblMode.Caption := ExpandConstant('{cm:WallModeLbl}');

  WallModeCombo := TNewComboBox.Create(WallPage);
  WallModeCombo.Parent := WallPage.Surface;
  WallModeCombo.Left := 0;
  WallModeCombo.Top := LblMode.Top + LblMode.Height + ScaleY(4);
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

  LblFolder := TNewStaticText.Create(WallPage);
  LblFolder.Parent := WallPage.Surface;
  LblFolder.Left := 0;
  LblFolder.Top := WallModeCombo.Top + WallModeCombo.Height + ScaleY(14);
  LblFolder.Width := WallPage.SurfaceWidth;
  LblFolder.Caption := ExpandConstant('{cm:WallFolderLbl}');

  BrowseBtn := TNewButton.Create(WallPage);
  BrowseBtn.Parent := WallPage.Surface;
  BrowseBtn.Width := ScaleX(92);
  BrowseBtn.Height := ScaleY(23);
  BrowseBtn.Left := WallPage.SurfaceWidth - BrowseBtn.Width;
  BrowseBtn.Top := LblFolder.Top + LblFolder.Height + ScaleY(4);
  BrowseBtn.Caption := ExpandConstant('{cm:WallBrowseBtn}');
  BrowseBtn.OnClick := @OnWallBrowseClick;

  WallFolderEdit := TEdit.Create(WallPage);
  WallFolderEdit.Parent := WallPage.Surface;
  WallFolderEdit.Left := 0;
  WallFolderEdit.Top := BrowseBtn.Top;
  WallFolderEdit.Width := BrowseBtn.Left - ScaleX(8);
  WallFolderEdit.Text := FolderVal;

  LblMin := TNewStaticText.Create(WallPage);
  LblMin.Parent := WallPage.Surface;
  LblMin.Left := 0;
  LblMin.Top := WallFolderEdit.Top + WallFolderEdit.Height + ScaleY(14);
  LblMin.Width := WallPage.SurfaceWidth;
  LblMin.Caption := ExpandConstant('{cm:WallMinLbl}');

  WallMinEdit := TEdit.Create(WallPage);
  WallMinEdit.Parent := WallPage.Surface;
  WallMinEdit.Left := 0;
  WallMinEdit.Top := LblMin.Top + LblMin.Height + ScaleY(4);
  WallMinEdit.Width := ScaleX(80);
  WallMinEdit.Text := MinVal;

  LblHint := TNewStaticText.Create(WallPage);
  LblHint.Parent := WallPage.Surface;
  LblHint.Left := 0;
  LblHint.Top := WallMinEdit.Top + WallMinEdit.Height + ScaleY(16);
  LblHint.Width := WallPage.SurfaceWidth;
  LblHint.Height := ScaleY(54);
  LblHint.AutoSize := False;
  LblHint.WordWrap := True;
  LblHint.Caption := ExpandConstant('{cm:WallHint}');
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  ResultCode: Integer;
begin
  Result := '';
  // Stop Rainmeter, bridge, Wallpapers Studio, hotkeys, and Pear Desktop cleanly before overwriting files
  Exec('taskkill.exe', '/IM Rainmeter.exe /F', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
  Exec('taskkill.exe', '/IM YTMHotkeys.exe /F', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
  Exec('taskkill.exe', '/IM "YouTube Music.exe" /F', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
  Exec('powershell.exe', '-NoProfile -WindowStyle Hidden -Command "Get-CimInstance Win32_Process | Where-Object { $_.Name -eq ''node.exe'' -and ($_.CommandLine -like ''*ytm_pear_bridge.mjs*'' -or $_.CommandLine -like ''*wallpapers\server.mjs*'') } | Stop-Process -Force -ErrorAction SilentlyContinue"', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
  Sleep(900);
end;

function GetPostInstallArgs(Param: String): String;
var
  Args, FolderVal, MinVal: String;
begin
  Args := '-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "' + ExpandConstant('{app}\post_install.ps1') + '"';
  Args := Args + ' -InstallRoot "' + ExpandConstant('{app}') + '"';
  Args := Args + ' -RainmeterAppData "' + ExpandConstant('{userappdata}\Rainmeter') + '"';
  Args := Args + ' -RainmeterSkinsDir "' + ExpandConstant('{userdocs}\Rainmeter\Skins\YTMusicTaskbar') + '"';
  Args := Args + ' -WallpaperMode "' + GetSelectedWallMode() + '"';
  FolderVal := Trim(WallFolderEdit.Text);
  if FolderVal <> '' then
    Args := Args + ' -MovieWallFolder "' + FolderVal + '"'
  else
    Args := Args + ' -ClearMovieWallFolder';
  MinVal := Trim(WallMinEdit.Text);
  if MinVal = '' then MinVal := '30';
  Args := Args + ' -MovieWallMinutes "' + MinVal + '"';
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
  if WizardIsComponentSelected('adminhotkeys') then
    Args := Args + ' -InstallAdminHotkeys';
  Result := Args;
end;
