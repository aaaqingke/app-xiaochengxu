Set sh = CreateObject("WScript.Shell")
sh.CurrentDirectory = "D:\st-alive-pilates"
sh.Run """D:\AI\node.exe"" ""D:\st-alive-pilates\scripts\sync-github.mjs""", 0, False
