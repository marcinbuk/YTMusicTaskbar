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
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr hwnd);
    [DllImport("user32.dll")] static extern void mouse_event(uint flags, int dx, int dy, uint data, UIntPtr extra);
    // The box opens a moment after the click in the widget, so Windows may refuse it the keyboard.
    // An empty mouse event (no move, no button) counts as input to this process and lifts that limit.
    public static void TakeKeyboard(IntPtr hwnd) {
        if (GetForegroundWindow() == hwnd) return;
        mouse_event(0, 0, 0, 0, UIntPtr.Zero);
        SetForegroundWindow(hwnd);
    }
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
    $w = [int][Math]::Round(356 * $scale)
    $h = [int][Math]::Round($(if ($showFromCur) { 104 } else { 76 }) * $scale)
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
    $form.Text = "Save queue as playlist"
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

    $pad = [int][Math]::Round(8 * $scale)
    $lbl = New-Object System.Windows.Forms.Label
    $lbl.Text = if ($Total -gt 0) { "Save $Total $(if ($Total -eq 1) { 'song' } else { 'songs' }) as a new playlist" } else { "New playlist" }
    $lbl.ForeColor = $subCol
    $lbl.BackColor = $bgCol
    $lbl.Font = New-Object System.Drawing.Font("Segoe UI", [float]9)
    $lbl.Location = New-Object System.Drawing.Point(([int][Math]::Round(16 * $scale) - 3), [int][Math]::Round(8 * $scale))
    $lbl.Size = New-Object System.Drawing.Size(($w - [int][Math]::Round(24 * $scale)), [int][Math]::Round(20 * $scale))
    $form.Controls.Add($lbl)

    $btnW = [int][Math]::Round(72 * $scale)
    $inpH = [int][Math]::Round(32 * $scale)
    $inpY = [int][Math]::Round(36 * $scale)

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
    $tb.AccessibleName = "Playlist name"
    $tb.Location = New-Object System.Drawing.Point([int][Math]::Round(8 * $scale), [int][Math]::Round(6 * $scale))
    $tb.Size = New-Object System.Drawing.Size(($panel.Width - [int][Math]::Round(16 * $scale)), ($inpH - [int][Math]::Round(10 * $scale)))
    $tb.Text = $Initial
    $tb.MaxLength = 140
    $tb.Add_GotFocus({ $panel.Invalidate() })
    $tb.Add_LostFocus({ $panel.Invalidate() })
    $panel.Controls.Add($tb)
    $form.Controls.Add($panel)

    $btn = New-Object System.Windows.Forms.Button
    $btn.Text = "Save"
    $btn.AccessibleName = "Save playlist"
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
    $btn.Location = New-Object System.Drawing.Point(($panel.Right + $pad), $inpY)
    $btn.Size = New-Object System.Drawing.Size($btnW, $inpH)
    $btn.Cursor = [System.Windows.Forms.Cursors]::Hand
    $form.Controls.Add($btn)

    $cb = $null
    if ($showFromCur) {
        $cb = New-Object System.Windows.Forms.CheckBox
        $cb.Text = "Start from the playing song ($FromCurCount $(if ($FromCurCount -eq 1) { 'song' } else { 'songs' }))"
        $cb.AccessibleName = $cb.Text
        $cb.ForeColor = $subCol
        $cb.BackColor = $bgCol
        $cb.Font = $lbl.Font
        $cb.Cursor = [System.Windows.Forms.Cursors]::Hand
        $cb.Add_GotFocus({ $cb.Invalidate() })
        $cb.Add_LostFocus({ $cb.Invalidate() })
        $cb.Add_Paint({
            param($s, $e)
            $g = $e.Graphics
            $g.Clear($bgCol)
            $box = [int][Math]::Round(14 * $scale)
            $top = [int](($cb.Height - $box) / 2)
            $pen = New-Object System.Drawing.Pen($(if ($cb.Focused) { $fgCol } else { $subCol }), 1)
            if ($cb.Checked) {
                $brush = New-Object System.Drawing.SolidBrush($btnCol)
                $g.FillRectangle($brush, 0, $top, $box, $box)
                $brush.Dispose()
                $tick = New-Object System.Drawing.Pen($btnFg, [single](1.5 * $scale))
                $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
                $points = [System.Drawing.PointF[]]@(
                    (New-Object System.Drawing.PointF([single]($box * 0.22), [single]($top + $box * 0.52))),
                    (New-Object System.Drawing.PointF([single]($box * 0.42), [single]($top + $box * 0.72))),
                    (New-Object System.Drawing.PointF([single]($box * 0.78), [single]($top + $box * 0.30))))
                $g.DrawLines($tick, $points)
                $tick.Dispose()
            } else {
                $g.DrawRectangle($pen, 0, $top, $box - 1, $box - 1)
            }
            $pen.Dispose()
            $left = $box + [int][Math]::Round(6 * $scale)
            $rect = New-Object System.Drawing.Rectangle($left, 0, ($cb.Width - $left), $cb.Height)
            $txtCol = if ($cb.Checked -or $cb.Focused) { $fgCol } else { $subCol }
            $flags = [System.Windows.Forms.TextFormatFlags]"Left, VerticalCenter, SingleLine, EndEllipsis"
            [System.Windows.Forms.TextRenderer]::DrawText($g, $cb.Text, $cb.Font, $rect, $txtCol, $flags)
        })
        $cb.Location = New-Object System.Drawing.Point([int][Math]::Round(16 * $scale), [int][Math]::Round(74 * $scale))
        $cb.Size = New-Object System.Drawing.Size(($w - [int][Math]::Round(24 * $scale)), [int][Math]::Round(24 * $scale))
        $cb.Checked = $false
        $form.Controls.Add($cb)
    }

    $script:submitted = $false
    $doSubmit = {
        if ($script:submitted) { return }
        $name = $tb.Text.Trim()
        if ([string]::IsNullOrWhiteSpace($name)) { $tb.Focus() | Out-Null; return }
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
        [DpiHelperSave]::TakeKeyboard($form.Handle)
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
