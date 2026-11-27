# Values come from environment variables so task names never pass through a command line.
param(
  [string]$Image = $env:SHIBA_IMAGE,
  [string]$Subject = $env:SHIBA_SUBJECT,
  [string]$Line = $env:SHIBA_LINE,
  [string]$Title = $env:SHIBA_TITLE,
  [int]$Seconds = 6
)
if (-not $Subject) { $Subject = 'Task done' }
if (-not $Title) { $Title = 'Task done!' }
if (-not $Line) { $Line = 'much complete. wow.' }

Add-Type -AssemblyName System.Windows.Forms, System.Drawing
if (-not ('QuietForm' -as [type])) {
Add-Type -WarningAction SilentlyContinue -ReferencedAssemblies System.Windows.Forms, System.Drawing -TypeDefinition @'
using System.Windows.Forms;
public class QuietForm : Form {
  // Show on top without stealing focus from the terminal.
  protected override bool ShowWithoutActivation { get { return true; } }
  protected override CreateParams CreateParams {
    get {
      CreateParams cp = base.CreateParams;
      cp.ExStyle |= 0x08000000 | 0x00000008 | 0x00000080; // NOACTIVATE | TOPMOST | TOOLWINDOW
      return cp;
    }
  }
}
'@
}

[System.Windows.Forms.Application]::EnableVisualStyles()

$W = 300; $H = 380; $R = 28
$form = New-Object QuietForm
$form.FormBorderStyle = 'None'
$form.StartPosition = 'Manual'
$form.ShowInTaskbar = $false
$form.TopMost = $true
$form.BackColor = [System.Drawing.Color]::FromArgb(255, 250, 240)
$form.Size = New-Object System.Drawing.Size($W, $H)
$form.Opacity = 0

# Rounded corners
$path = New-Object System.Drawing.Drawing2D.GraphicsPath
$d = $R * 2
$path.AddArc(0, 0, $d, $d, 180, 90)
$path.AddArc($W - $d, 0, $d, $d, 270, 90)
$path.AddArc($W - $d, $H - $d, $d, $d, 0, 90)
$path.AddArc(0, $H - $d, $d, $d, 90, 90)
$path.CloseFigure()
$form.Region = New-Object System.Drawing.Region($path)

# Orange border drawn on the card
$form.Add_Paint({
  param($s, $e)
  $e.Graphics.SmoothingMode = 'AntiAlias'
  $pen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(224, 123, 36), 6)
  $e.Graphics.DrawPath($pen, $path)
})

$pic = New-Object System.Windows.Forms.PictureBox
$pic.SizeMode = 'Zoom'
$pic.Size = New-Object System.Drawing.Size(220, 220)
$pic.Location = New-Object System.Drawing.Point((($W - 220) / 2), 14)
$pic.BackColor = $form.BackColor
if ($Image -and (Test-Path $Image)) { $pic.Image = [System.Drawing.Image]::FromFile($Image) }
$form.Controls.Add($pic)

function New-Label($text, $y, $size, $style, $color, $height = 30) {
  $l = New-Object System.Windows.Forms.Label
  $l.Text = $text
  $l.AutoSize = $false
  $l.TextAlign = 'MiddleCenter'
  $l.Font = New-Object System.Drawing.Font('Segoe UI', $size, $style)
  $l.ForeColor = $color
  $l.BackColor = $form.BackColor
  $l.Size = New-Object System.Drawing.Size(($W - 30), $height)
  $l.Location = New-Object System.Drawing.Point(15, $y)
  $l.AutoEllipsis = $true
  $form.Controls.Add($l)
  return $l
}
$brown = [System.Drawing.Color]::FromArgb(59, 35, 20)
[void](New-Label $Title 236 16 ([System.Drawing.FontStyle]::Bold) ([System.Drawing.Color]::FromArgb(224, 123, 36)))
[void](New-Label $Subject 268 11 ([System.Drawing.FontStyle]::Regular) $brown 48)
[void](New-Label $Line 320 10 ([System.Drawing.FontStyle]::Italic) ([System.Drawing.Color]::FromArgb(140, 110, 90)))

# Bottom-right of the screen the cursor is on, sliding up into place
$screen = [System.Windows.Forms.Screen]::FromPoint([System.Windows.Forms.Cursor]::Position).WorkingArea
$x = $screen.Right - $W - 24
$yEnd = $screen.Bottom - $H - 24
$yStart = $yEnd + 60
$form.Location = New-Object System.Drawing.Point($x, $yStart)

$script:t = 0
$script:closing = $false
$timer = New-Object System.Windows.Forms.Timer
$timer.Interval = 16
$timer.Add_Tick({
  $script:t += 16
  if (-not $script:closing) {
    $p = [Math]::Min(1.0, $script:t / 350.0)
    $ease = 1 - [Math]::Pow(1 - $p, 3)
    $form.Opacity = $p
    $form.Top = [int]($yStart + ($yEnd - $yStart) * $ease)
    if ($script:t -ge $Seconds * 1000) { $script:closing = $true; $script:t = 0 }
  } else {
    $form.Opacity = [Math]::Max(0, 1 - $script:t / 300.0)
    if ($form.Opacity -le 0) { $timer.Stop(); $form.Close() }
  }
})

$close = { $script:closing = $true; $script:t = 0 }
$form.Add_Click($close); $pic.Add_Click($close)
foreach ($c in $form.Controls) { $c.Add_Click($close) }

$form.Add_Shown({ $timer.Start() })
[System.Windows.Forms.Application]::Run($form)
