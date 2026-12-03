<#
  Membuat seluruh ikon aplikasi dari SATU berkas lambang (design/logo/lambang-singkawang.png):
    - Android: ikon peluncur adaptif + lawas (bulat dan kotak), layar pembuka (splash) semua kerapatan
    - Web: favicon.ico, favicon 16/32/96/128, ikon sentuh Apple 180
    - Play Store: ikon 512x512 (design/logo/ikon-play-store-512.png)

  Pemakaian (PowerShell 5.1+ di Windows; hanya memakai System.Drawing, tanpa unduhan):
    powershell -ExecutionPolicy Bypass -File scripts\buat-ikon.ps1
    powershell -ExecutionPolicy Bypass -File scripts\buat-ikon.ps1 -Tujuan C:\folder\uji   # keluaran ke folder lain

  Mengganti lambang: timpa berkas sumber (SVG/PNG latar transparan resolusi tinggi lebih baik; skrip ini
  membaca PNG), jalankan ulang skrip, lalu bangun ulang aplikasi. Keluaran di folder tujuan mengikuti
  susunan repo (src-capacitor/..., public/..., design/logo/...).
#>
param(
  [string]$Sumber = (Join-Path $PSScriptRoot '..\design\logo\lambang-singkawang.png'),
  [string]$Tujuan = (Join-Path $PSScriptRoot '..')
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$Tujuan = [System.IO.Path]::GetFullPath($Tujuan)
$logo = [System.Drawing.Image]::FromFile((Resolve-Path $Sumber).Path)
$rasio = $logo.Width / $logo.Height

$putih = [System.Drawing.Color]::White
$tepi = [System.Drawing.Color]::FromArgb(255, 218, 220, 224)   # garis tipis agar ikon putih terlihat di latar terang

function Jalur-Kotak-Bulat([double]$x, [double]$y, [double]$w, [double]$h, [double]$r) {
  $p = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = $r * 2
  $p.AddArc($x, $y, $d, $d, 180, 90)
  $p.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
  $p.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90)
  $p.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
  $p.CloseFigure()
  return $p
}

# bentuk: 'penuh' (latar putih seluruh kanvas), 'transparan' (tanpa latar), 'kotak' (kotak bulat putih berbingkai),
# 'bulat' (lingkaran putih berbingkai). tinggiLogo = tinggi lambang sebagai pecahan sisi terpendek kanvas.
function Buat-Kanvas([int]$w, [int]$h, [string]$bentuk, [double]$tinggiLogo) {
  $bmp = New-Object System.Drawing.Bitmap $w, $h, ([System.Drawing.Imaging.PixelFormat]::Format32bppPArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = 'HighQuality'
  $g.InterpolationMode = 'HighQualityBicubic'
  $g.PixelOffsetMode = 'HighQuality'
  $g.CompositingQuality = 'HighQuality'
  $g.Clear([System.Drawing.Color]::Transparent)
  $sisi = [Math]::Min($w, $h)

  switch ($bentuk) {
    'penuh' { $g.Clear($putih) }
    'kotak' {
      $inset = [Math]::Max(1, $sisi * 0.03)
      $jalur = Jalur-Kotak-Bulat $inset $inset ($w - 2 * $inset) ($h - 2 * $inset) ($sisi * 0.18)
      $g.FillPath((New-Object System.Drawing.SolidBrush $putih), $jalur)
      $g.DrawPath((New-Object System.Drawing.Pen $tepi, ([Math]::Max(1, $sisi / 96))), $jalur)
    }
    'bulat' {
      $inset = [Math]::Max(1, $sisi * 0.03)
      $g.FillEllipse((New-Object System.Drawing.SolidBrush $putih), $inset, $inset, $w - 2 * $inset, $h - 2 * $inset)
      $g.DrawEllipse((New-Object System.Drawing.Pen $tepi, ([Math]::Max(1, $sisi / 96))), $inset, $inset, $w - 2 * $inset - 1, $h - 2 * $inset - 1)
    }
  }

  $tinggi = [int][Math]::Round($tinggiLogo * $sisi)
  $lebar = [int][Math]::Round($tinggi * $rasio)
  $x = [int][Math]::Round(($w - $lebar) / 2)
  $y = [int][Math]::Round(($h - $tinggi) / 2)
  $ia = New-Object System.Drawing.Imaging.ImageAttributes
  $ia.SetWrapMode([System.Drawing.Drawing2D.WrapMode]::TileFlipXY)   # cegah pinggiran gelap pada tepi transparan
  $g.DrawImage($logo, [System.Drawing.Rectangle]::new($x, $y, $lebar, $tinggi), 0, 0, $logo.Width, $logo.Height, [System.Drawing.GraphicsUnit]::Pixel, $ia)
  $ia.Dispose(); $g.Dispose()
  return $bmp
}

function Simpan-Png($bmp, [string]$relatif) {
  $jalan = Join-Path $Tujuan $relatif
  New-Item -ItemType Directory -Force -Path (Split-Path $jalan) | Out-Null
  $bmp.Save($jalan, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
  Write-Host ('  {0}' -f $relatif)
}

function Bytes-Png($bmp) {
  $ms = New-Object System.IO.MemoryStream
  $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
  return , $ms.ToArray()
}

$res = 'src-capacitor/android/app/src/main/res'

Write-Host 'Android: ikon peluncur'
# kerapatan => (sisi ikon lawas dp*, sisi latar depan adaptif); adaptif = 108dp * skala
$kerapatan = [ordered]@{ mdpi = @(48, 108); hdpi = @(72, 162); xhdpi = @(96, 216); xxhdpi = @(144, 324); xxxhdpi = @(192, 432) }
foreach ($k in $kerapatan.Keys) {
  $lawas = $kerapatan[$k][0]; $depan = $kerapatan[$k][1]
  # Adaptif: zona aman = lingkaran 66/108 dari kanvas; lambang <= 0,52 tinggi kanvas supaya tidak terpotong topeng apa pun.
  Simpan-Png (Buat-Kanvas $depan $depan 'transparan' 0.52) "$res/mipmap-$k/ic_launcher_foreground.png"
  Simpan-Png (Buat-Kanvas $lawas $lawas 'kotak' 0.74) "$res/mipmap-$k/ic_launcher.png"
  Simpan-Png (Buat-Kanvas $lawas $lawas 'bulat' 0.62) "$res/mipmap-$k/ic_launcher_round.png"
}

Write-Host 'Android: layar pembuka (splash)'
$splash = [ordered]@{
  'drawable'              = @(480, 320)
  'drawable-port-mdpi'    = @(320, 480);   'drawable-land-mdpi'    = @(480, 320)
  'drawable-port-hdpi'    = @(480, 800);   'drawable-land-hdpi'    = @(800, 480)
  'drawable-port-xhdpi'   = @(720, 1280);  'drawable-land-xhdpi'   = @(1280, 720)
  'drawable-port-xxhdpi'  = @(960, 1600);  'drawable-land-xxhdpi'  = @(1600, 960)
  'drawable-port-xxxhdpi' = @(1280, 1920); 'drawable-land-xxxhdpi' = @(1920, 1280)
}
foreach ($d in $splash.Keys) {
  Simpan-Png (Buat-Kanvas $splash[$d][0] $splash[$d][1] 'penuh' 0.20) "$res/$d/splash.png"
}

Write-Host 'Web: favicon dan ikon sentuh'
foreach ($s in 16, 32, 96, 128) {
  Simpan-Png (Buat-Kanvas $s $s 'transparan' 0.94) "public/icons/favicon-${s}x${s}.png"
}
Simpan-Png (Buat-Kanvas 180 180 'penuh' 0.76) 'public/icons/apple-icon-180x180.png'

# favicon.ico: tiga ukuran, tiap entri berisi PNG (didukung semua peramban modern).
$ukuranIco = 16, 32, 48
$blob = foreach ($s in $ukuranIco) { , (Bytes-Png (Buat-Kanvas $s $s 'transparan' 0.94)) }
$ms = New-Object System.IO.MemoryStream
$bw = New-Object System.IO.BinaryWriter $ms
$bw.Write([uint16]0); $bw.Write([uint16]1); $bw.Write([uint16]$ukuranIco.Count)
$offset = 6 + 16 * $ukuranIco.Count
for ($i = 0; $i -lt $ukuranIco.Count; $i++) {
  $s = $ukuranIco[$i]
  $bw.Write([byte]$s); $bw.Write([byte]$s); $bw.Write([byte]0); $bw.Write([byte]0)
  $bw.Write([uint16]1); $bw.Write([uint16]32)
  $bw.Write([uint32]$blob[$i].Length); $bw.Write([uint32]$offset)
  $offset += $blob[$i].Length
}
foreach ($b in $blob) { $bw.Write([byte[]]$b) }
$bw.Flush()
$jalanIco = Join-Path $Tujuan 'public/favicon.ico'
New-Item -ItemType Directory -Force -Path (Split-Path $jalanIco) | Out-Null
[System.IO.File]::WriteAllBytes($jalanIco, $ms.ToArray())
Write-Host '  public/favicon.ico'

Write-Host 'Play Store: ikon 512x512'
Simpan-Png (Buat-Kanvas 512 512 'penuh' 0.66) 'design/logo/ikon-play-store-512.png'

$logo.Dispose()
Write-Host ('Selesai. Keluaran di: {0}' -f $Tujuan)
