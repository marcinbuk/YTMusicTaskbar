' Portable silent launcher for the YouTube Music Taskbar Widget bridge.
' Auto-discovers node.exe from PATH, standard install folders, or %USERPROFILE%\.tools\node.
Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")

bridge = sh.ExpandEnvironmentStrings("%APPDATA%\Rainmeter\ytm_pear_bridge.mjs")
If Not fso.FileExists(bridge) Then WScript.Quit 1

Function FindNode()
    Dim pathEnv, dirs, d, candidate
    Dim pf, pf86, lad, up, nvmSym, cands, p, toolsDir, subf

    ' 1. Search PATH directly (no console flash)
    pathEnv = sh.ExpandEnvironmentStrings("%PATH%")
    dirs = Split(pathEnv, ";")
    For Each d In dirs
        d = Replace(Trim(d), """", "")
        If Len(d) > 0 Then
            If Right(d, 1) = "\" Then d = Left(d, Len(d) - 1)
            candidate = d & "\node.exe"
            If fso.FileExists(candidate) Then
                FindNode = candidate
                Exit Function
            End If
        End If
    Next

    ' 2. Standard Windows / NVM / Scoop / Volta installation folders
    pf = sh.ExpandEnvironmentStrings("%ProgramFiles%")
    pf86 = sh.ExpandEnvironmentStrings("%ProgramFiles(x86)%")
    lad = sh.ExpandEnvironmentStrings("%LOCALAPPDATA%")
    up = sh.ExpandEnvironmentStrings("%USERPROFILE%")
    nvmSym = sh.ExpandEnvironmentStrings("%NVM_SYMLINK%")

    cands = Array( _
        pf & "\nodejs\node.exe", _
        lad & "\Programs\nodejs\node.exe", _
        pf86 & "\nodejs\node.exe", _
        nvmSym & "\node.exe", _
        up & "\scoop\shims\node.exe", _
        up & "\.volta\bin\node.exe" _
    )
    For Each p In cands
        If InStr(p, "%") = 0 And fso.FileExists(p) Then
            FindNode = p
            Exit Function
        End If
    Next

    ' 3. Portable Node.js under %USERPROFILE%\.tools\node\*\node.exe
    toolsDir = up & "\.tools\node"
    If fso.FolderExists(toolsDir) Then
        For Each subf In fso.GetFolder(toolsDir).SubFolders
            candidate = subf.Path & "\node.exe"
            If fso.FileExists(candidate) Then
                FindNode = candidate
                Exit Function
            End If
        Next
    End If

    ' 4. Fallback to bare node.exe
    FindNode = "node.exe"
End Function

nodeExe = FindNode()
sh.Run """" & nodeExe & """ """ & bridge & """", 0, False
