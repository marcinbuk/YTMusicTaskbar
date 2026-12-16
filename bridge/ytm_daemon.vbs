' Silent launcher for YouTube Music Desktop App (Pear Desktop).
Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")

lad = sh.ExpandEnvironmentStrings("%LOCALAPPDATA%")
pf = sh.ExpandEnvironmentStrings("%ProgramFiles%")

cands = Array( _
    lad & "\Programs\youtube-music\YouTube Music.exe", _
    lad & "\Programs\pear-desktop\Pear Desktop.exe", _
    lad & "\Programs\pear-desktop\YouTube Music.exe", _
    pf & "\YouTube Music\YouTube Music.exe" _
)

For Each app In cands
    If fso.FileExists(app) Then
        sh.Run """" & app & """", 0, False
        WScript.Quit 0
    End If
Next
WScript.Quit 1
