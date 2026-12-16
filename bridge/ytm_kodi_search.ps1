param(
    [int]$Port = 26539,
    [string]$Initial = "",
    [int]$OffsetX = 12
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
}
"@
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
    $h = [int][Math]::Round(54 * $scale)
    $x = $bounds.X + [int][Math]::Round($OffsetX * $scale)
    $y = $wa.Y + $wa.Height - $h - [int][Math]::Round(8 * $scale)

    $bgCol = if ($isLight) { [System.Drawing.Color]::FromArgb(249, 249, 249) } else { [System.Drawing.Color]::FromArgb(32, 32, 32) }
    $inpBg = if ($isLight) { [System.Drawing.Color]::FromArgb(236, 236, 236) } else { [System.Drawing.Color]::FromArgb(46, 46, 46) }
    $fgCol = if ($isLight) { [System.Drawing.Color]::FromArgb(20, 20, 20) } else { [System.Drawing.Color]::FromArgb(245, 245, 245) }
    $phCol = if ($isLight) { [System.Drawing.Color]::FromArgb(115, 115, 115) } else { [System.Drawing.Color]::FromArgb(155, 155, 155) }
    $bdCol = if ($isLight) { [System.Drawing.Color]::FromArgb(205, 205, 205) } else { [System.Drawing.Color]::FromArgb(68, 68, 68) }
    $accCol = [System.Drawing.Color]::FromArgb(255, 45, 85)

    $form = New-Object System.Windows.Forms.Form
    $form.FormBorderStyle = [System.Windows.Forms.FormBorderStyle]::None
    $form.StartPosition = [System.Windows.Forms.FormStartPosition]::Manual
    $form.Location = New-Object System.Drawing.Point($x, $y)
    $form.Size = New-Object System.Drawing.Size($w, $h)
    $form.BackColor = $bgCol
    $form.TopMost = $true
    $form.ShowInTaskbar = $false
    $form.Text = "Search Elementum (Kodi)"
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

    $pad = [int][Math]::Round(10 * $scale)
    $btnW = [int][Math]::Round(72 * $scale)
    $inpH = [int][Math]::Round(32 * $scale)
    $inpY = [int][Math]::Round(($h - $inpH) / 2.0)

    $panel = New-Object System.Windows.Forms.Panel
    $panel.Location = New-Object System.Drawing.Point($pad, $inpY)
    $panel.Size = New-Object System.Drawing.Size(($w - $pad * 3 - $btnW), $inpH)
    $panel.BackColor = $inpBg

    $fontSz = [float](10.0)
    $tb = New-Object System.Windows.Forms.TextBox
    $tb.BorderStyle = [System.Windows.Forms.BorderStyle]::None
    $tb.BackColor = $inpBg
    $tb.ForeColor = $fgCol
    $tb.Font = New-Object System.Drawing.Font("Segoe UI", $fontSz)
    $tb.Location = New-Object System.Drawing.Point([int][Math]::Round(8 * $scale), [int][Math]::Round(6 * $scale))
    $tb.Size = New-Object System.Drawing.Size(($panel.Width - [int][Math]::Round(16 * $scale)), ($inpH - [int][Math]::Round(10 * $scale)))
    $tb.Text = $Initial
    $panel.Controls.Add($tb)

    $ph = New-Object System.Windows.Forms.Label
    $ph.Text = "Search movies or TV shows in Elementum..."
    $ph.ForeColor = $phCol
    $ph.BackColor = $inpBg
    $ph.Font = New-Object System.Drawing.Font("Segoe UI", [float](9.5))
    $ph.AutoSize = $false
    $ph.Location = $tb.Location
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
    $btn.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat
    $btn.FlatAppearance.BorderSize = 0
    $btn.BackColor = $accCol
    $btn.ForeColor = [System.Drawing.Color]::White
    $btn.Font = New-Object System.Drawing.Font("Segoe UI Semibold", [float](9.5))
    $btn.Location = New-Object System.Drawing.Point(($w - $pad - $btnW), $inpY)
    $btn.Size = New-Object System.Drawing.Size($btnW, $inpH)
    $btn.Cursor = [System.Windows.Forms.Cursors]::Hand

    $script:submittedQuery = $null
    $doSubmit = {
        $q = $tb.Text.Trim()
        if ($q.Length -gt 0) {
            $script:submittedQuery = $q
            $form.Close()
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
