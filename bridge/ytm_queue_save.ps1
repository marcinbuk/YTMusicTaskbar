param(
    [int]$Port = 26539,
    [string]$Initial = "Queue",
    [int]$OffsetX = 12,
    [int]$Total = 0,
    [int]$FromCurCount = 0
)

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Net.Http

Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class DpiHelperSave {
    [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
    [DllImport("dwmapi.dll")] public static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref int val, int size);
}
"@
try { [DpiHelperSave]::SetProcessDPIAware() | Out-Null } catch {}

$createdNew = $false
$mutex = New-Object System.Threading.Mutex($true, "Local\YTMQueueSavePlaylistBox", [ref]$createdNew)
if (-not $createdNew) { exit 0 }

try {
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

    $showFromCur = ($FromCurCount -gt 0 -and $FromCurCount -lt $Total)
    $w = [int][Math]::Round(366 * $scale)
    $h = [int][Math]::Round((if ($showFromCur) { 108 } else { 84 }) * $scale)
    $x = $bounds.X + [int][Math]::Round($OffsetX * $scale)
    $y = $wa.Y + $wa.Height - $h - [int][Math]::Round(8 * $scale)

    $bgCol = if ($isLight) { [System.Drawing.Color]::FromArgb(249, 249, 249) } else { [System.Drawing.Color]::FromArgb(32, 32, 32) }
    $inpBg = if ($isLight) { [System.Drawing.Color]::FromArgb(236, 236, 236) } else { [System.Drawing.Color]::FromArgb(46, 46, 46) }
    $fgCol = if ($isLight) { [System.Drawing.Color]::FromArgb(20, 20, 20) } else { [System.Drawing.Color]::FromArgb(245, 245, 245) }
    $subCol = if ($isLight) { [System.Drawing.Color]::FromArgb(95, 95, 95) } else { [System.Drawing.Color]::FromArgb(170, 170, 170) }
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
    $form.Text = "Save Queue as Playlist"
    $form.KeyPreview = $true

    $form.Add_HandleCreated({
        try {
            $pref = 2
            [DpiHelperSave]::DwmSetWindowAttribute($form.Handle, 33, [ref]$pref, 4) | Out-Null
            $dark = if ($isLight) { 0 } else { 1 }
            [DpiHelperSave]::DwmSetWindowAttribute($form.Handle, 20, [ref]$dark, 4) | Out-Null
        } catch {}
    })

    $form.Add_Paint({
        param($s, $e)
        $pen = New-Object System.Drawing.Pen($bdCol, 1)
        $e.Graphics.DrawRectangle($pen, 0, 0, $form.Width - 1, $form.Height - 1)
        $pen.Dispose()
    })

    $pad = [int][Math]::Round(11 * $scale)
    $lbl = New-Object System.Windows.Forms.Label
    $lbl.Text = if ($Total -gt 0) { "Save queue ($Total $(if ($Total -eq 1) { 'track' } else { 'tracks' })) as a new playlist:" } else { "New playlist name:" }
    $lbl.ForeColor = $subCol
    $lbl.BackColor = $bgCol
    $lbl.Font = New-Object System.Drawing.Font("Segoe UI", [float]8.8)
    $lbl.Location = New-Object System.Drawing.Point($pad, [int][Math]::Round(8 * $scale))
    $lbl.Size = New-Object System.Drawing.Size(($w - $pad * 2), [int][Math]::Round(20 * $scale))
    $form.Controls.Add($lbl)

    $btnW = [int][Math]::Round(74 * $scale)
    $inpH = [int][Math]::Round(32 * $scale)
    $inpY = [int][Math]::Round(32 * $scale)

    $panel = New-Object System.Windows.Forms.Panel
    $panel.Location = New-Object System.Drawing.Point($pad, $inpY)
    $panel.Size = New-Object System.Drawing.Size(($w - $pad * 3 - $btnW), $inpH)
    $panel.BackColor = $inpBg

    $tb = New-Object System.Windows.Forms.TextBox
    $tb.BorderStyle = [System.Windows.Forms.BorderStyle]::None
    $tb.BackColor = $inpBg
    $tb.ForeColor = $fgCol
    $tb.Font = New-Object System.Drawing.Font("Segoe UI", [float]10.0)
    $tb.Location = New-Object System.Drawing.Point([int][Math]::Round(8 * $scale), [int][Math]::Round(6 * $scale))
    $tb.Size = New-Object System.Drawing.Size(($panel.Width - [int][Math]::Round(16 * $scale)), ($inpH - [int][Math]::Round(10 * $scale)))
    $tb.Text = $Initial
    $tb.MaxLength = 140
    $panel.Controls.Add($tb)
    $form.Controls.Add($panel)

    $btn = New-Object System.Windows.Forms.Button
    $btn.Text = "Save"
    $btn.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat
    $btn.FlatAppearance.BorderSize = 0
    $btn.BackColor = $accCol
    $btn.ForeColor = [System.Drawing.Color]::White
    $btn.Font = New-Object System.Drawing.Font("Segoe UI", [float]9.2, [System.Drawing.FontStyle]::Bold)
    $btn.Location = New-Object System.Drawing.Point(($panel.Right + $pad), $inpY)
    $btn.Size = New-Object System.Drawing.Size($btnW, $inpH)
    $btn.Cursor = [System.Windows.Forms.Cursors]::Hand
    $form.Controls.Add($btn)

    $cb = $null
    if ($showFromCur) {
        $cb = New-Object System.Windows.Forms.CheckBox
        $cb.Text = "Only from current track ($FromCurCount)"
        $cb.ForeColor = $subCol
        $cb.BackColor = $bgCol
        $cb.Font = New-Object System.Drawing.Font("Segoe UI", [float]8.5)
        $cb.Location = New-Object System.Drawing.Point($pad, [int][Math]::Round(72 * $scale))
        $cb.Size = New-Object System.Drawing.Size(($w - $pad * 2), [int][Math]::Round(24 * $scale))
        $cb.Checked = $false
        $form.Controls.Add($cb)
    }

    $script:submitted = $false
    $doSubmit = {
        if ($script:submitted) { return }
        $name = $tb.Text.Trim()
        if ([string]::IsNullOrWhiteSpace($name)) { return }
        $script:submitted = $true
        $fc = if ($cb -ne $null -and $cb.Checked) { "1" } else { "0" }
        try {
            $client = New-Object System.Net.Http.HttpClient
            $client.Timeout = [TimeSpan]::FromSeconds(4)
            $req = New-Object System.Net.Http.HttpRequestMessage([System.Net.Http.HttpMethod]::Get, "http://127.0.0.1:$Port/queue/save?title=$([Uri]::EscapeDataString($name))&fromCur=$fc")
            $req.Headers.Add("X-YTM-Bridge", "1")
            $client.SendAsync($req).Wait(3000) | Out-Null
            $client.Dispose()
        } catch {}
        $form.Close()
    }

    $btn.Add_Click($doSubmit)
    $form.Add_KeyDown({
        param($s, $e)
        if ($e.KeyCode -eq [System.Windows.Forms.Keys]::Enter) {
            $e.Handled = $true
            $e.SuppressKeyPress = $true
            & $doSubmit
        } elseif ($e.KeyCode -eq [System.Windows.Forms.Keys]::Escape) {
            $e.Handled = $true
            $form.Close()
        }
    })
    $form.Add_Shown({
        $form.Activate()
        $tb.Focus() | Out-Null
        $tb.SelectAll()
    })
    $form.Add_Deactivate({
        if (-not $script:submitted) { $form.Close() }
    })

    [System.Windows.Forms.Application]::Run($form)
} finally {
    try { $mutex.ReleaseMutex() } catch {}
    try { $mutex.Dispose() } catch {}
}
