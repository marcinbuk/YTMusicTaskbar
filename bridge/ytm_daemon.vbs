Set sh = CreateObject("WScript.Shell")
app = sh.ExpandEnvironmentStrings("%LOCALAPPDATA%\Programs\youtube-music\YouTube Music.exe")
sh.Run """" & app & """", 0, False