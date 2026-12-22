# The search box of the Kodi popup. With -Front <process name> it only brings that program's window to the front.
param(
    [int]$Port = 26539,
    [string]$Initial = "",
    [int]$OffsetX = 12,
    [string]$Front = ""
)

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Net.Http

# Enable Per-Monitor DPI awareness so positioning above the taskbar matches Rainmeter
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class DpiHelper {
    [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
    [DllImport("dwmapi.dll")] public static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref int val, int size);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr hwnd);
    [DllImport("user32.dll")] static extern void mouse_event(uint flags, int dx, int dy, uint data, UIntPtr extra);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr hwnd);
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr hwnd, int cmd);
    // Only a minimized window is restored: a maximized or full-screen one keeps its size
    public static void BringToFront(IntPtr hwnd) {
        if (IsIconic(hwnd)) ShowWindow(hwnd, 9);
        TakeKeyboard(hwnd);
    }
    // The box opens a moment after the click in the widget, so Windows may refuse it the keyboard.
    // An empty mouse event (no move, no button) counts as input to this process and lifts that limit.
    public static void TakeKeyboard(IntPtr hwnd) {
        if (GetForegroundWindow() == hwnd) return;
        mouse_event(0, 0, 0, 0, UIntPtr.Zero);
        SetForegroundWindow(hwnd);
    }
}
"@
if ($Front) {
    # The program may just be opening its window
    for ($i = 0; $i -lt 20; $i++) {
        $p = Get-Process -Name $Front -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne [IntPtr]::Zero } | Select-Object -First 1
        if ($p) { [DpiHelper]::BringToFront($p.MainWindowHandle); exit 0 }
        Start-Sleep -Milliseconds 300
    }
    exit 1
}

try { [DpiHelper]::SetProcessDPIAware() | Out-Null } catch {}

# Prevent multiple overlapping search boxes
$createdNew = $false
$mutex = New-Object System.Threading.Mutex($true, "Local\YTMKodiElementumSearchBox", [ref]$createdNew)
if (-not $createdNew) { exit 0 }

try {
    # Detect Windows light/dark taskbar theme
    $isLight = $false
    try {
        $regVal = (Get-ItemProperty -Path "HKCU:\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize" -Name "SystemUsesLightTheme" -ErrorAction SilentlyContinue).SystemUsesLightTheme
        if ($regVal -eq 1) { $isLight = $true }
    } catch {}

    $screen = [System.Windows.Forms.Screen]::PrimaryScreen
    $wa = $screen.WorkingArea
    $bounds = $screen.Bounds
    $tbH = $bounds.Height - $wa.Height
    $scale = if ($tbH -gt 0) { $tbH / 48.0 } else { 1.0 }
    if ($scale -lt 0.75 -or $scale -gt 3.0) { $scale = 1.0 }

    $w = [int][Math]::Round(384 * $scale)
    $h = [int][Math]::Round(48 * $scale)
    $x = $bounds.X + [int][Math]::Round($OffsetX * $scale)
    $y = $wa.Y + $wa.Height - $h - [int][Math]::Round(8 * $scale)

    $rgb = { param($d, $l) $c = if ($isLight) { $l } else { $d }; [System.Drawing.Color]::FromArgb($c[0], $c[1], $c[2]) }
    $bgCol = & $rgb (28, 29, 34) (250, 251, 253)
    $inpBg = & $rgb (40, 41, 46) (238, 239, 241)
    $bdCol = & $rgb (51, 52, 57) (225, 226, 228)
    $fgCol = & $rgb (243, 244, 246) (20, 21, 26)
    $subCol = & $rgb (170, 176, 188) (85, 91, 105)
    $btnCol = $fgCol
    $btnHot = & $rgb (222, 224, 228) (48, 50, 58)
    $btnDown = & $rgb (200, 203, 209) (72, 75, 85)
    $btnFg = & $rgb (20, 21, 26) (250, 251, 253)

    # Fills a control with a box whose corners are rounded like the buttons in the widget
    $fillRound = {
        param($g, $ctl, $color, $strokeColor)
        $r = [int][Math]::Round(8 * $scale)
        $cw = $ctl.Width - 1; $ch = $ctl.Height - 1
        $path = New-Object System.Drawing.Drawing2D.GraphicsPath
        $path.AddArc(0, 0, $r, $r, 180, 90)
        $path.AddArc($cw - $r, 0, $r, $r, 270, 90)
        $path.AddArc($cw - $r, $ch - $r, $r, $r, 0, 90)
        $path.AddArc(0, $ch - $r, $r, $r, 90, 90)
        $path.CloseFigure()
        $brush = New-Object System.Drawing.SolidBrush($color)
        $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
        $g.Clear($bgCol)
        $g.FillPath($brush, $path)
        if ($strokeColor -ne $null) {
            $spen = New-Object System.Drawing.Pen($strokeColor, [single](1.5 * $scale))
            $g.DrawPath($spen, $path)
            $spen.Dispose()
        }
        $brush.Dispose(); $path.Dispose()
    }

    $form = New-Object System.Windows.Forms.Form
    $form.FormBorderStyle = [System.Windows.Forms.FormBorderStyle]::None
    $form.StartPosition = [System.Windows.Forms.FormStartPosition]::Manual
    $form.Location = New-Object System.Drawing.Point($x, $y)
    $form.Size = New-Object System.Drawing.Size($w, $h)
    $form.BackColor = $bgCol
    $form.TopMost = $true
    $form.ShowInTaskbar = $false
    $form.Text = "Search movies and shows"
    $form.KeyPreview = $true

    # Windows 11 rounded corners + dark mode frame
    $form.Add_HandleCreated({
        try {
            $pref = 2 # DWMWCP_ROUND
            [DpiHelper]::DwmSetWindowAttribute($form.Handle, 33, [ref]$pref, 4) | Out-Null
            $dark = if ($isLight) { 0 } else { 1 }
            [DpiHelper]::DwmSetWindowAttribute($form.Handle, 20, [ref]$dark, 4) | Out-Null
        } catch {}
    })

    $form.Add_Paint({
        param($s, $e)
        $pen = New-Object System.Drawing.Pen($bdCol, 1)
        $e.Graphics.DrawRectangle($pen, 0, 0, $form.Width - 1, $form.Height - 1)
        $pen.Dispose()
    })

    $pad = [int][Math]::Round(8 * $scale)
    $btnW = [int][Math]::Round(72 * $scale)
    $inpH = [int][Math]::Round(32 * $scale)
    $inpY = [int][Math]::Round(($h - $inpH) / 2.0)

    $panel = New-Object System.Windows.Forms.Panel
    $panel.Location = New-Object System.Drawing.Point($pad, $inpY)
    $panel.Size = New-Object System.Drawing.Size(($w - $pad * 3 - $btnW), $inpH)
    $panel.BackColor = $bgCol
    $panel.Add_Paint({ param($s, $e) & $fillRound $e.Graphics $panel $inpBg $(if ($tb.Focused) { $subCol } else { $bdCol }) })

    $tb = New-Object System.Windows.Forms.TextBox
    $tb.BorderStyle = [System.Windows.Forms.BorderStyle]::None
    $tb.BackColor = $inpBg
    $tb.ForeColor = $fgCol
    $tb.Font = New-Object System.Drawing.Font("Segoe UI", [float]9.75)
    $tb.AccessibleName = "Search movies and shows"
    $tb.Location = New-Object System.Drawing.Point([int][Math]::Round(8 * $scale), [int][Math]::Round(6 * $scale))
    $tb.Size = New-Object System.Drawing.Size(($panel.Width - [int][Math]::Round(16 * $scale)), ($inpH - [int][Math]::Round(10 * $scale)))
    $tb.Text = $Initial
    $tb.Add_GotFocus({ $panel.Invalidate() })
    $tb.Add_LostFocus({ $panel.Invalidate() })
    $panel.Controls.Add($tb)

    $ph = New-Object System.Windows.Forms.Label
    $ph.Text = "Search movies and shows"
    $ph.ForeColor = $subCol
    $ph.BackColor = $inpBg
    $ph.Font = $tb.Font
    $ph.AutoSize = $false
    $ph.Location = New-Object System.Drawing.Point(($tb.Left - 2), $tb.Top)
    $ph.Size = $tb.Size
    $ph.Visible = [string]::IsNullOrEmpty($Initial)
    $ph.Add_Click({ $tb.Focus() | Out-Null })
    $panel.Controls.Add($ph)
    $ph.BringToFront()

    $tb.Add_TextChanged({
        $ph.Visible = [string]::IsNullOrEmpty($tb.Text)
    })

    $btn = New-Object System.Windows.Forms.Button
    $btn.Text = "Search"
    $btn.AccessibleName = "Search"
    $btn.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat
    $btn.FlatAppearance.BorderSize = 0
    $btn.BackColor = $bgCol
    $btn.Font = New-Object System.Drawing.Font("Segoe UI Semibold", [float]9)
    $script:btnHover = $false
    $script:btnPressed = $false
    $btn.Add_MouseEnter({ $script:btnHover = $true; $btn.Invalidate() })
    $btn.Add_MouseLeave({ $script:btnHover = $false; $btn.Invalidate() })
    $btn.Add_MouseDown({ $script:btnPressed = $true; $btn.Invalidate() })
    $btn.Add_MouseUp({ $script:btnPressed = $false; $btn.Invalidate() })
    $btn.Add_GotFocus({ $btn.Invalidate() })
    $btn.Add_LostFocus({ $btn.Invalidate() })
    $btn.Add_Paint({
        param($s, $e)
        $fill = if ($script:btnPressed) { $btnDown } elseif ($script:btnHover -or $btn.Focused) { $btnHot } else { $btnCol }
        & $fillRound $e.Graphics $btn $fill $(if ($btn.Focused) { $btnFg } else { $null })
        $flags = [System.Windows.Forms.TextFormatFlags]"HorizontalCenter, VerticalCenter, SingleLine"
        [System.Windows.Forms.TextRenderer]::DrawText($e.Graphics, $btn.Text, $btn.Font, $btn.ClientRectangle, $btnFg, $flags)
    })
    $btn.Location = New-Object System.Drawing.Point(($w - $pad - $btnW), $inpY)
    $btn.Size = New-Object System.Drawing.Size($btnW, $inpH)
    $btn.Cursor = [System.Windows.Forms.Cursors]::Hand

    $script:submittedQuery = $null
    $doSubmit = {
        $q = $tb.Text.Trim()
        if ($q.Length -gt 0) {
            $script:submittedQuery = $q
            $form.Close()
        } else {
            $tb.Focus() | Out-Null
        }
    }

    $btn.Add_Click($doSubmit)
    $form.Add_KeyDown({
        param($s, $e)
        if ($e.KeyCode -eq [System.Windows.Forms.Keys]::Escape) {
            $e.SuppressKeyPress = $true
            $form.Close()
        } elseif ($e.KeyCode -eq [System.Windows.Forms.Keys]::Enter) {
            $e.SuppressKeyPress = $true
            & $doSubmit
        }
    })
    $form.Add_Shown({
        $form.Activate()
        [DpiHelper]::TakeKeyboard($form.Handle)
        $tb.Focus() | Out-Null
        if ($tb.Text.Length -gt 0) { $tb.SelectAll() }
    })
    $form.Add_Deactivate({
        $form.Close()
    })

    $form.Controls.Add($panel)
    $form.Controls.Add($btn)
    [void]$form.ShowDialog()

    if ($script:submittedQuery) {
        $enc = [System.Uri]::EscapeDataString($script:submittedQuery)
        $url = "http://127.0.0.1:$Port/kodi/search?q=$enc"
        try {
            $client = New-Object System.Net.Http.HttpClient
            $client.Timeout = [TimeSpan]::FromSeconds(4)
            $req = New-Object System.Net.Http.HttpRequestMessage([System.Net.Http.HttpMethod]::Get, $url)
            $req.Headers.Add("X-YTM-Bridge", "1")
            $client.SendAsync($req).GetAwaiter().GetResult() | Out-Null
            $client.Dispose()
        } catch {}
    }
} finally {
    try { $mutex.ReleaseMutex() } catch {}
    $mutex.Dispose()
}
