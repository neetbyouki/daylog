# Daylog PCの見張り役
# 1分ごとに「最後に操作してから何秒たったか」と「ゲームが起動しているか」を記録する。
# 触っていなくても音が鳴っている間（動画・音楽・ASMR）は「空白時間」（~blank）として記録し、睡眠と分ける。
# 記録はこのPCの %LOCALAPPDATA%\Daylog にだけ置かれる。キー入力の中身や画面は一切記録しない。

$ErrorActionPreference = 'SilentlyContinue'
$Base = Join-Path $env:LOCALAPPDATA 'Daylog'
$LogDir = Join-Path $Base 'log'
New-Item -ItemType Directory -Force -Path $LogDir | Out-Null
$ConfigPath = Join-Path $Base 'config.json'
$Heart = Join-Path $Base 'heartbeat.txt'
$DefaultUrl = 'https://claude.ai/artifact/BNdsmZvSnxT2NK5Z4j6kKk'

Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class DaylogIdle {
  [StructLayout(LayoutKind.Sequential)]
  public struct LASTINPUTINFO { public uint cbSize; public uint dwTime; }
  [DllImport("user32.dll")]
  public static extern bool GetLastInputInfo(ref LASTINPUTINFO plii);
  public static uint IdleSeconds() {
    LASTINPUTINFO l = new LASTINPUTINFO();
    l.cbSize = (uint)Marshal.SizeOf(typeof(LASTINPUTINFO));
    if (!GetLastInputInfo(ref l)) return 0;
    return unchecked((uint)Environment.TickCount - l.dwTime) / 1000;
  }
}
[ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IDaylogMMDeviceEnumerator { int NotImpl1(); [PreserveSig] int GetDefaultAudioEndpoint(int dataFlow, int role, out IDaylogMMDevice ppDevice); }
[ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IDaylogMMDevice { [PreserveSig] int Activate(ref Guid iid, int dwClsCtx, IntPtr p, [MarshalAs(UnmanagedType.IUnknown)] out object o); }
[ComImport, Guid("C02216F6-8C67-4B5B-9D00-D008E73E0064"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IDaylogAudioMeter { [PreserveSig] int GetPeakValue(out float peak); }
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class DaylogMMDeviceEnumeratorCo {}
public static class DaylogAudio {
  // 既定のスピーカーで今、音が鳴っているか（音量の針の値。音の中身は聞かない）
  public static float Peak() {
    try {
      var en = (IDaylogMMDeviceEnumerator)(new DaylogMMDeviceEnumeratorCo());
      IDaylogMMDevice dev; if (en.GetDefaultAudioEndpoint(0, 1, out dev) != 0 || dev == null) return 0;
      Guid iid = typeof(IDaylogAudioMeter).GUID; object o;
      if (dev.Activate(ref iid, 23, IntPtr.Zero, out o) != 0 || o == null) return 0;
      float v; ((IDaylogAudioMeter)o).GetPeakValue(out v); return v;
    } catch { return 0; }
  }
}
"@

function Get-Config {
  $c = @{ autoOpenBoot = $true; gameExes = @('VALORANT-Win64-Shipping'); bedtime = $null; bedtimeDate = $null; notify = $true; quiet = $false; daylogUrl = $DefaultUrl }
  if (Test-Path $ConfigPath) {
    try {
      $j = Get-Content $ConfigPath -Raw -Encoding UTF8 | ConvertFrom-Json
      foreach ($p in $j.PSObject.Properties) { if ($null -ne $p.Value -or $p.Name -eq 'bedtime') { $c[$p.Name] = $p.Value } }
    } catch {}
  }
  if (-not $c.daylogUrl) { $c.daylogUrl = $DefaultUrl }
  return $c
}

function Get-LogicalDate([datetime]$t) { return $t.AddHours(-6).ToString('yyyy-MM-dd') }

function Test-Quiet($cfg) { return ($cfg.quiet -eq $true) -and ($cfg.bedtimeDate -eq (Get-LogicalDate (Get-Date))) }

function Show-Toast([string]$title, [string]$body) {
  try {
    [Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null
    [Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] | Out-Null
    $t = [System.Security.SecurityElement]::Escape($title)
    $b = [System.Security.SecurityElement]::Escape($body)
    $xml = New-Object Windows.Data.Xml.Dom.XmlDocument
    $xml.LoadXml("<toast><visual><binding template=`"ToastGeneric`"><text>$t</text><text>$b</text></binding></visual></toast>")
    $toast = New-Object Windows.UI.Notifications.ToastNotification $xml
    $appId = '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\WindowsPowerShell\v1.0\powershell.exe'
    [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($appId).Show($toast)
  } catch {}
}

$Version = '2.4'
function Write-Event([string]$msg) {
  try { Add-Content -Path (Join-Path $Base 'events.log') -Value ("{0}`t{1}" -f (Get-Date).ToString('yyyy-MM-dd HH:mm:ss'), $msg) -Encoding UTF8 } catch {}
}

# いつも使っているブラウザが「アプリの窓」で開ける種類（Chrome・Edgeなど）なら、その実行ファイルを返す
function Get-BrowserApp {
  try {
    $progId = (Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\Shell\Associations\UrlAssociations\https\UserChoice' -ErrorAction Stop).ProgId
    $cmd = (Get-ItemProperty ("Registry::HKEY_CLASSES_ROOT\$progId\shell\open\command") -ErrorAction Stop).'(default)'
    if ($cmd -match '^"([^"]+)"') { $exe = $Matches[1] } else { $exe = ($cmd -split ' ')[0] }
    $name = [IO.Path]::GetFileNameWithoutExtension($exe).ToLower()
    if ((@('chrome', 'msedge', 'brave', 'vivaldi') -contains $name) -and (Test-Path $exe)) { return $exe }
  } catch {}
  return $null
}

# Daylogを、アドレスバーのない専用の窓で開く（だめなら普通にブラウザで開く）
function Open-Daylog($cfg, [string]$reason) {
  $url = [string]$cfg.daylogUrl
  $exe = Get-BrowserApp
  if ($exe) {
    try { Start-Process -FilePath $exe -ArgumentList ('--app=' + $url) -ErrorAction Stop; Write-Event "open $reason ok (app)"; return }
    catch { Write-Event ("open $reason app failed: " + $_.Exception.Message) }
  }
  try { Start-Process $url -ErrorAction Stop; Write-Event "open $reason ok" }
  catch {
    Write-Event ("open $reason start-process failed: " + $_.Exception.Message)
    try { Start-Process 'rundll32.exe' -ArgumentList ('url.dll,FileProtocolHandler ' + $url) -ErrorAction Stop; Write-Event "open $reason ok (rundll32)" }
    catch { Write-Event ("open $reason failed: " + $_.Exception.Message) }
  }
}

# デスクトップとスタートメニューに「Daylog」を置く（最初の1回だけ。消したら作り直さない）
function Install-Shortcuts($cfg) {
  $flag = Join-Path $Base 'shortcuts.done'
  if ((Test-Path $flag) -and ((Get-Content $flag -Raw -ErrorAction SilentlyContinue) -match [regex]::Escape([string]$cfg.daylogUrl))) { return }
  try {
    $url = [string]$cfg.daylogUrl
    $ico = Join-Path $Base 'daylog.ico'
    $exe = Get-BrowserApp
    $dirs = @([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('Programs'))
    $sh = New-Object -ComObject WScript.Shell
    foreach ($dir in $dirs) {
      if (-not $dir -or -not (Test-Path $dir)) { continue }
      if ($exe) {
        $s = $sh.CreateShortcut((Join-Path $dir 'Daylog.lnk'))
        $s.TargetPath = $exe
        $s.Arguments = '--app=' + $url
        $s.Description = 'Daylog'
        if (Test-Path $ico) { $s.IconLocation = $ico + ',0' }
        $s.Save()
      } else {
        $lines = @('[InternetShortcut]', ('URL=' + $url))
        if (Test-Path $ico) { $lines += ('IconFile=' + $ico); $lines += 'IconIndex=0' }
        Set-Content -Path (Join-Path $dir 'Daylog.url') -Value $lines -Encoding ASCII
      }
    }
    Set-Content -Path $flag -Value ((Get-Date).ToString('s') + ' ' + $url) -Encoding UTF8
    Write-Event ('shortcuts created' + $(if ($exe) { ' (app: ' + [IO.Path]::GetFileName($exe) + ')' } else { ' (browser)' }))
  } catch { Write-Event ('shortcuts failed: ' + $_.Exception.Message) }
}

if ($args -contains '-TestToast') { Show-Toast 'Daylog' 'PCの見張り役が動き始めた。'; exit }

# 二重に起動しないようにする
$created = $false
$mutex = New-Object System.Threading.Mutex($true, 'Local\DaylogWatcher', [ref]$created)
if (-not $created) { exit }
Write-Event "start v$Version"
$SelfPath = $MyInvocation.MyCommand.Path
$SelfStamp = (Get-Item $SelfPath).LastWriteTimeUtc


# Steamのフォルダにあってもゲームではないもの（作業用ツールなど）
$SteamExclude = @('wallpaper32','wallpaper64','ui32','blender','obs32','obs64','aseprite','krita','vtube studio','soundpad','steamvr','vrserver','vrmonitor','vrcompositor','vrdashboard','crashhandler','unitycrashhandler64','unitycrashhandler32','easyanticheat','easyanticheat_eos','beservice')

# 今動いているゲームを集める。値が $true のものはゲーム時間に数える（マイクラは仕事なので数えない）
function Get-RunningGames($cfg) {
  $found = @{}
  foreach ($name in @($cfg.gameExes)) {
    if ($name -and (Get-Process -Name ([string]$name) -ErrorAction SilentlyContinue)) { $found[[string]$name] = $true }
  }
  if ($cfg.watchSteam -ne $false) {
    foreach ($p in (Get-Process -ErrorAction SilentlyContinue)) {
      $path = $null
      try { $path = $p.Path } catch {}
      if ($path -and $path -like '*\steamapps\common\*' -and ($SteamExclude -notcontains $p.ProcessName.ToLower())) { $found[$p.ProcessName] = $true }
    }
  }
  if ($cfg.watchMinecraft -ne $false) {
    $mc = Get-Process -Name 'javaw', 'java', 'Minecraft.Windows' -ErrorAction SilentlyContinue |
      Where-Object { $_.ProcessName -eq 'Minecraft.Windows' -or $_.MainWindowTitle -like '*Minecraft*' }
    if ($mc) { $found['Minecraft'] = $false }
  }
  return $found
}

# PCを起動したとき（ログインしたとき）に開く
# ── 新しいDaylog（Supabase）へ記録を送る・設定を受け取る
$SentFile = Join-Path $Base 'cloud-sent.txt'
function Invoke-Daylog($cfg, [string]$fn, $body) {
  $url = ([string]$cfg.supabaseUrl).TrimEnd('/') + '/rest/v1/rpc/' + $fn
  $h = @{ apikey = [string]$cfg.supabaseKey; Authorization = 'Bearer ' + [string]$cfg.supabaseKey }
  $json = $body | ConvertTo-Json -Depth 6 -Compress
  return Invoke-RestMethod -Method Post -Uri $url -Headers $h -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes($json)) -TimeoutSec 30
}
function J($x) { if ($null -eq $x) { return 'null' } return (ConvertTo-Json -InputObject $x -Compress -Depth 5) }
function Sync-Cloud($cfg) {
  if (-not $cfg.supabaseUrl -or -not $cfg.supabaseKey -or -not $cfg.deviceToken) { return }
  $last = 0
  try { $last = [int64]((Get-Content $SentFile -Raw -ErrorAction Stop).Trim()) } catch { $last = [DateTimeOffset]::Now.AddDays(-45).ToUnixTimeMilliseconds() }
  $rows = New-Object System.Collections.Generic.List[object]
  $files = Get-ChildItem -Path $LogDir -Filter '*.tsv' -ErrorAction SilentlyContinue | Sort-Object Name
  $fromDay = [DateTimeOffset]::FromUnixTimeMilliseconds($last).LocalDateTime.AddDays(-1).ToString('yyyy-MM-dd')
  foreach ($f in $files) {
    if ($f.BaseName -lt $fromDay) { continue }
    foreach ($line in (Get-Content $f.FullName -Encoding UTF8)) {
      $p = $line.Split("`t"); if ($p.Count -lt 2) { continue }
      $t = 0L; if (-not [int64]::TryParse($p[0].Trim([char]0xFEFF), [ref]$t)) { continue }
      if ($t -le $last) { continue }
      $rows.Add(@{ t = $t; idle = [int]$p[1]; game = $(if ($p.Count -gt 2) { $p[2] } else { '-' }) })
    }
  }
  $maxT = $last
  for ($i = 0; $i -lt $rows.Count; $i += 2000) {
    $chunk = $rows.GetRange($i, [Math]::Min(2000, $rows.Count - $i))
    Invoke-Daylog $cfg 'pc_ingest' @{ p_token = [string]$cfg.deviceToken; p_rows = $chunk.ToArray() } | Out-Null
    $maxT = [int64](($chunk | ForEach-Object { $_.t } | Measure-Object -Maximum).Maximum)
    Set-Content -Path $SentFile -Value $maxT -Encoding ASCII
  }
  # 寝る時刻などの設定を受け取って、手元の設定に入れる
  $remote = Invoke-Daylog $cfg 'pc_config' @{ p_token = [string]$cfg.deviceToken }
  if ($remote) {
    $local = @{}
    try { $j = Get-Content $ConfigPath -Raw -Encoding UTF8 | ConvertFrom-Json; foreach ($p in $j.PSObject.Properties) { $local[$p.Name] = $p.Value } } catch {}
    $changed = $false
    foreach ($k in @('autoOpenBoot', 'gameExes', 'bedtime', 'bedtimeDate', 'notify', 'quiet', 'shutdown', 'valo')) {
      $prop = $remote.PSObject.Properties[$k]
      if ($prop) { $v = $prop.Value; if ((J $local[$k]) -ne (J $v)) { $local[$k] = $v; $changed = $true } }
    }
    # 設定を受け取れた時刻（自動シャットダウンは、6時間受け取れていなければ動かない）
    $local['configOkAt'] = [DateTimeOffset]::Now.ToUnixTimeMilliseconds(); $changed = $true
    if ($changed) { ($local | ConvertTo-Json -Depth 5) | Set-Content -Path $ConfigPath -Encoding UTF8 }
  }
  Send-SdPending $cfg
  Send-ValoPending $cfg
}
$lastCloud = (Get-Date).AddMinutes(-10)
# 1日1回、新しいDaylogの全データを backup フォルダに日付つきで置く
function Save-Backup($cfg) {
  if (-not $cfg.supabaseUrl -or -not $cfg.deviceToken) { return }
  $dir = Join-Path $Base 'backup'
  New-Item -ItemType Directory -Force -Path $dir | Out-Null
  $file = Join-Path $dir ('backup-' + (Get-Date).ToString('yyyy-MM-dd') + '.json')
  if (Test-Path $file) { return }
  $data = Invoke-Daylog $cfg 'pc_backup' @{ p_token = [string]$cfg.deviceToken }
  if ($data) { ($data | ConvertTo-Json -Depth 30) | Set-Content -Path $file -Encoding UTF8; Write-Event ('backup saved ' + (Split-Path $file -Leaf)) }
}

# ── VALO の解禁（v2.4・2027-01-02）
# ・解禁かどうかはサーバーが決める（pc_config の valo：今日の必須タスクがぜんぶ完了なら open）。起動を見つけたら、その場でもう一度聞く
# ・ロック中（必須タスク未設定もロック扱い）に起動したら、起動ごとに1回だけ警告して、Daylog の記録（days.valo.hits）に残す。強制終了はしない
# ・サーバーに聞けず、手元の valo も今日の分でなければ何もしない（判定できないときは警告しない）。配信中（quiet）は警告を出さず、記録だけ
$script:ValoRun = $false
$script:ValoPend = @()
function Get-ValoExe($cfg, $games) { foreach ($n in @($cfg.gameExes)) { if ($n -and $games[[string]$n]) { return [string]$n } }; return $null }
function Invoke-ValoGate($cfg, [datetime]$now, $games) {
  $exe = Get-ValoExe $cfg $games
  if (-not $exe) { $script:ValoRun = $false; return }
  if ($script:ValoRun) { return }
  $script:ValoRun = $true
  $d = Get-LogicalDate $now
  $v = $null
  try { $r = Invoke-Daylog $cfg 'pc_config' @{ p_token = [string]$cfg.deviceToken }; if ($r) { $v = $r.valo } } catch { Write-Event ('valo check failed: ' + $_.Exception.Message) }
  if (-not $v -and $cfg.valo -and [string]$cfg.valo.date -eq $d) { $v = $cfg.valo }
  if (-not $v -or [string]$v.date -ne $d) { Write-Event 'valo unknown'; return }
  if ([string]$v.state -eq 'open') { Write-Event 'valo open'; return }
  $need = [int]$v.need; $done = [int]$v.done
  $msg = if ($need -gt 0) { 'VALO ロック中（必須タスク {0}/{1}）' -f $done, $need } else { 'VALO ロック中（今日の必須タスク未設定）' }
  if (-not (Test-Quiet $cfg)) { Show-Toast 'Daylog' $msg }
  Write-Event ('valo locked launch ' + $exe)
  $hit = @{ at = [DateTimeOffset]::new($now).ToUnixTimeMilliseconds(); exe = $exe; state = [string]$v.state; need = $need; done = $done }
  try { Invoke-Daylog $cfg 'pc_valo' @{ p_token = [string]$cfg.deviceToken; p_date = $d; p_data = $hit } | Out-Null }
  catch { Write-Event ('valo send failed: ' + $_.Exception.Message); $script:ValoPend += ,@{ d = $d; data = $hit } }
}
function Send-ValoPending($cfg) { # 送れなかった記録は、次の同期でもう一度（見張り役を起動し直すと消える）
  if (-not $script:ValoPend.Count) { return }
  $old = Get-LogicalDate ((Get-Date).AddDays(-1)); $left = @()
  foreach ($it in $script:ValoPend) {
    if ([string]$it.d -lt $old) { continue }
    try { Invoke-Daylog $cfg 'pc_valo' @{ p_token = [string]$cfg.deviceToken; p_date = [string]$it.d; p_data = $it.data } | Out-Null } catch { $left += ,$it }
  }
  $script:ValoPend = $left
}

# ── PCの自動シャットダウン（v2.2・2026-12-06）
# ・時刻と オンオフ は Daylog の設定（pcconfig の shutdown）。10分前と1分前に知らせてから終わらせる
# ・終わらせ方：休止状態（開いていたものは次に電源を入れたときそのまま戻る）。休止状態が使えないPCは、強制しないシャットダウン（shutdown /s /t 0）。
#   shutdown /t を0より大きくすると強制終了（/f）扱いになり、保存していない作業が消えるので使わない
# ・延長は1晩に1回・15分（警告の窓のボタン）
# ・OBS が開いている間は待ち、閉じてから30分後に終わらせる。時刻になったら1回だけスマホに知らせる（days.shutdown.noticeAt → daylog-push）
# ・0時を過ぎたら、その時点の設定を「今夜の分」として覚える。あとから届いたゆるい変更（オフ・遅らせる）はその夜は無視する。きびしくする変更はすぐ効く
# ・6時間設定を受け取れていない（オフライン）ときは何もしない
# ・その夜のうちに電源を入れ直した・休止から戻ったときは、もう一度10分前から知らせて終わらせる
# ・試すとき：-DryRunShutdown（終わらせずに知らせるだけ）、-SdTestAt HH:MM（その時刻で試す。終わらせない）
$SdStatePath = Join-Path $Base 'shutdown-state.json'
$SdFlag = Join-Path $Base 'sd-extend.txt'
$SdWarnScript = Join-Path $Base 'sd-warn.ps1'
$SdWarnData = Join-Path $Base 'sd-warn.json'
$SdPending = Join-Path $Base 'sd-pending.json'
$SdDry = ($args -contains '-DryRunShutdown')
$SdTestAt = $null
$SdTestIdx = [array]::IndexOf(@($args), '-SdTestAt')
if ($SdTestIdx -ge 0 -and $SdTestIdx + 1 -lt @($args).Count -and ([string]@($args)[$SdTestIdx + 1]) -match '^\d{2}:\d{2}$') { $SdTestAt = [string]@($args)[$SdTestIdx + 1]; $SdDry = $true }
$SdFresh = $true
$SdLastLoop = $null
$SdWarnProc = $null
$SdOfflineLogged = ''
$SdWorkApps = [ordered]@{ 'blender' = 'Blender'; 'Blockbench' = 'Blockbench'; 'Adobe Premiere Pro' = 'Premiere Pro'; 'AfterFX' = 'After Effects'; 'Resolve' = 'DaVinci Resolve'; 'aviutl' = 'AviUtl'; 'aviutl2' = 'AviUtl2'; 'Photoshop' = 'Photoshop'; 'CLIPStudioPaint' = 'CLIP STUDIO' }

# 警告の窓（別のプロセスで出す。見張り役の1分ごとの記録を止めない）
$SdWarnBody = @'
$ErrorActionPreference = 'SilentlyContinue'
$d = Get-Content -Raw -Encoding UTF8 (Join-Path $env:LOCALAPPDATA 'Daylog\sd-warn.json') | ConvertFrom-Json
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
try { [System.Media.SystemSounds]::Exclamation.Play() } catch {}
$f = New-Object System.Windows.Forms.Form
$f.Text = 'Daylog'; $f.TopMost = $true; $f.StartPosition = 'CenterScreen'; $f.FormBorderStyle = 'FixedDialog'; $f.MaximizeBox = $false; $f.MinimizeBox = $false; $f.ShowInTaskbar = $true
$f.ClientSize = New-Object System.Drawing.Size(470, 220)
$t = New-Object System.Windows.Forms.Label; $t.Text = [string]$d.msg; $t.Font = New-Object System.Drawing.Font('Yu Gothic UI', 13, [System.Drawing.FontStyle]::Bold); $t.SetBounds(18, 16, 434, 32)
$s = New-Object System.Windows.Forms.Label; $s.Text = [string]$d.sub; $s.Font = New-Object System.Drawing.Font('Yu Gothic UI', 10.5); $s.SetBounds(18, 54, 434, 104)
$f.Controls.Add($t); $f.Controls.Add($s)
$ok = New-Object System.Windows.Forms.Button; $ok.Text = 'わかった'; $ok.Font = New-Object System.Drawing.Font('Yu Gothic UI', 10.5); $ok.SetBounds(342, 168, 110, 36); $ok.Add_Click({ $f.Close() }); $f.Controls.Add($ok); $f.AcceptButton = $ok
if ($d.canExt -eq $true) {
  $ex = New-Object System.Windows.Forms.Button; $ex.Text = '15分のばす（今夜1回だけ）'; $ex.Font = New-Object System.Drawing.Font('Yu Gothic UI', 10.5); $ex.SetBounds(18, 168, 250, 36)
  $ex.Add_Click({ Set-Content -Path ([string]$d.flag) -Value ([string]$d.date) -Encoding ASCII; $f.Close() }); $f.Controls.Add($ex)
}
$f.Add_Shown({ $f.Activate() })
[void]$f.ShowDialog()
'@
try { Set-Content -Path $SdWarnScript -Value $SdWarnBody -Encoding UTF8 } catch {}

function Get-SdMin([string]$t) { $p = $t.Split(':'); $m = [int]$p[0] * 60 + [int]$p[1]; return (($m - 360) % 1440 + 1440) % 1440 }
function Get-SdBase($c) {
  if (-not $c) { return @{ on = $false; time = '01:30' } }
  $t = [string]$c.time; if ($t -notmatch '^\d{2}:\d{2}$') { $t = '01:30' }
  return @{ on = ($c.on -eq $true); time = $t }
}
function Get-SdStricter($a, $b) {
  if (-not $a.on) { return $b }
  if (-not $b.on) { return $a }
  if ((Get-SdMin $b.time) -lt (Get-SdMin $a.time)) { return $b }
  return $a
}
# その夜（日付 d）に効く設定。Daylog が書いた「今夜の分」（night）があれば、きびしい方
function Get-SdEffective($sd, [string]$d) {
  $base = Get-SdBase $sd
  if ($sd -and $sd.night -and ([string]$sd.night.date -eq $d)) { return Get-SdStricter (Get-SdBase $sd.night) $base }
  return $base
}
function Get-SdTarget([string]$d, [string]$time) {
  $day = [datetime]::ParseExact($d, 'yyyy-MM-dd', $null); $p = $time.Split(':'); $h = [int]$p[0]; $m = [int]$p[1]
  if ($h -lt 6) { $day = $day.AddDays(1) }
  return $day.Date.AddHours($h).AddMinutes($m)
}
function From-Ms($ms) { return [DateTimeOffset]::FromUnixTimeMilliseconds([int64]$ms).LocalDateTime }
function Test-Obs { return [bool](Get-Process -Name 'obs64', 'obs32', 'obs' -ErrorAction SilentlyContinue) }
function Test-Hibernate {
  try {
    $k = Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\Power' -ErrorAction Stop
    if ($null -ne $k.HibernateEnabled) { return ([int]$k.HibernateEnabled -eq 1) }
    if ($null -ne $k.HibernateEnabledDefault) { return ([int]$k.HibernateEnabledDefault -eq 1) }
  } catch {}
  return $false
}
function Get-WorkApps {
  $out = @()
  foreach ($k in $SdWorkApps.Keys) { if (Get-Process -Name $k -ErrorAction SilentlyContinue) { $out += $SdWorkApps[$k] } }
  $mc = Get-Process -Name 'javaw', 'java', 'Minecraft.Windows' -ErrorAction SilentlyContinue | Where-Object { $_.ProcessName -eq 'Minecraft.Windows' -or $_.MainWindowTitle -like '*Minecraft*' }
  if ($mc) { $out += 'Minecraft' }
  return $out
}
function Get-SdState([string]$d) {
  $s = $null
  try { $s = Get-Content $SdStatePath -Raw -Encoding UTF8 -ErrorAction Stop | ConvertFrom-Json } catch {}
  if (-not $s -or [string]$s.date -ne $d) { return @{ date = $d; ext = $false; obsSeenAt = 0; obsWait = $false; lock = $null; armAt = 0; warned = @(); notice = $false; lastTry = 0; tries = 0 } }
  $h = @{}; foreach ($p in $s.PSObject.Properties) { $h[$p.Name] = $p.Value }
  if ($h.lock) { $h.lock = @{ on = ($h.lock.on -eq $true); time = [string]$h.lock.time } }
  $h.warned = @(@($h.warned) | Where-Object { $_ })
  return $h
}
function Save-SdState($st) { try { (ConvertTo-Json -InputObject $st -Depth 5) | Set-Content -Path $SdStatePath -Encoding UTF8 } catch {} }
function Get-SdPending { try { $j = Get-Content $SdPending -Raw -Encoding UTF8 -ErrorAction Stop | ConvertFrom-Json; return @($j) } catch { return @() } }
# その日の記録（days/<日付>.shutdown）に送る。送れなければ手元にためて、次に同期するときに送る
function Send-Sd($cfg, [string]$d, $data) {
  try {
    if (-not $cfg.supabaseUrl -or -not $cfg.supabaseKey -or -not $cfg.deviceToken) { throw 'no cloud' }
    Invoke-Daylog $cfg 'pc_shutdown' @{ p_token = [string]$cfg.deviceToken; p_date = $d; p_data = $data } | Out-Null
    return $true
  } catch {
    Write-Event ('sd send failed: ' + $_)
    $q = @(Get-SdPending) + @(@{ d = $d; data = $data })
    try { (ConvertTo-Json -InputObject @($q) -Depth 5) | Set-Content -Path $SdPending -Encoding UTF8 } catch {}
    return $false
  }
}
function Send-SdPending($cfg) {
  $q = @(Get-SdPending); if (-not $q.Count) { return }
  $old = Get-LogicalDate ((Get-Date).AddDays(-1)); $left = @()
  foreach ($it in $q) {
    if (-not $it -or -not $it.d -or [string]$it.d -lt $old) { continue } # 2日より前の分は送れないので捨てる
    $data = @{}; foreach ($p in $it.data.PSObject.Properties) { $data[$p.Name] = $p.Value }
    try { Invoke-Daylog $cfg 'pc_shutdown' @{ p_token = [string]$cfg.deviceToken; p_date = [string]$it.d; p_data = $data } | Out-Null } catch { $left += $it }
  }
  if ($left.Count) { (ConvertTo-Json -InputObject @($left) -Depth 5) | Set-Content -Path $SdPending -Encoding UTF8 } else { Remove-Item $SdPending -Force -ErrorAction SilentlyContinue }
}
function Stop-SdWarn { try { if ($script:SdWarnProc -and -not $script:SdWarnProc.HasExited) { $script:SdWarnProc.Kill() } } catch {} }
function Show-SdWarn([int]$min, [datetime]$due, [bool]$canExt, [string]$d) {
  $apps = @(Get-WorkApps)
  $msg = 'あと{0}分で、PCを終わらせる（{1}）。' -f $min, $due.ToString('H:mm')
  $sub = if (Test-Hibernate) { '休止状態にするので、開いているものは次に電源を入れたときそのまま戻る。念のため保存してね。' } else { '保存していない作業は、いま保存してね。' }
  if ($apps.Count) { $sub += "`n開いている作業：" + ($apps -join '、') }
  if ($SdDry) { $msg = '（試し）' + $msg }
  Show-Toast 'Daylog' $msg
  try { (ConvertTo-Json -InputObject @{ msg = $msg; sub = $sub; canExt = $canExt; date = $d; flag = $SdFlag }) | Set-Content -Path $SdWarnData -Encoding UTF8 } catch {}
  Stop-SdWarn
  try { $script:SdWarnProc = Start-Process powershell.exe -ArgumentList ('-NoProfile -STA -ExecutionPolicy Bypass -WindowStyle Hidden -File "' + $SdWarnScript + '"') -PassThru -WindowStyle Hidden } catch { Write-Event ('sd warn failed: ' + $_.Exception.Message) }
}
function Invoke-AutoShutdown($cfg, [datetime]$now) {
  $d = Get-LogicalDate $now; $nowMs = [DateTimeOffset]::new($now).ToUnixTimeMilliseconds()
  $st = Get-SdState $d
  # 起動し直した・休止から戻った（前の回から3分以上あいた）：もう一度10分前から知らせる
  if ($script:SdFresh -or ($script:SdLastLoop -and ($now - $script:SdLastLoop).TotalMinutes -gt 3)) { $st.armAt = 0; $st.warned = @(); $st.lastTry = 0 }
  $script:SdFresh = $false; $script:SdLastLoop = $now
  # 延長の申し込み（警告の窓のボタン）。1晩に1回だけ
  if (Test-Path $SdFlag) {
    $v = [string](Get-Content $SdFlag -Raw -ErrorAction SilentlyContinue); Remove-Item $SdFlag -Force -ErrorAction SilentlyContinue
    if ($v.Trim() -eq $d -and -not $st.ext) { $st.ext = $true; $st.warned = @(); Write-Event 'sd extended 15min'; Show-Toast 'Daylog' '15分のばした。今夜の延長はこれで最後。' }
  }
  $eff = if ($SdTestAt) { @{ on = $true; time = $SdTestAt } } else { Get-SdEffective $cfg.shutdown $d }
  # 0時を過ぎたら、今夜の分を覚える（あとから届いたゆるい変更は、その夜は効かない）
  if ($now.Hour -lt 6 -and -not $SdTestAt) { if (-not $st.lock) { $st.lock = $eff } else { $eff = Get-SdStricter $st.lock $eff } }
  if (-not $eff.on) { $st.armAt = 0; Save-SdState $st; return }
  if (-not $SdTestAt) {
    $okAt = 0L; try { $okAt = [int64]$cfg.configOkAt } catch {}
    if ($nowMs - $okAt -gt 6 * 3600000) { if ($script:SdOfflineLogged -ne $d) { $script:SdOfflineLogged = $d; Write-Event 'sd skipped: no config for 6h (offline)' }; Save-SdState $st; return }
  }
  $dayEnd = [datetime]::ParseExact($d, 'yyyy-MM-dd', $null).AddDays(1).AddHours(6)
  if ($now -ge $dayEnd) { return }
  $planned = Get-SdTarget $d $eff.time
  if ($st.ext) { $planned = $planned.AddMinutes(15) }
  # 配信・録画中（OBS が開いている）：閉じてから30分後まで待つ。時刻になったら1回だけスマホに知らせる
  if (Test-Obs) {
    $st.obsSeenAt = $nowMs
    if ($now -ge $planned -and -not $st.notice) { $st.notice = $true; $st.obsWait = $true; Send-Sd $cfg $d @{ planned = $eff.time; noticeAt = $nowMs; obs = $true } | Out-Null; Write-Event 'sd waiting for OBS' }
    $st.armAt = 0; $st.warned = @(); Save-SdState $st; return
  }
  $target = $planned
  if ($st.obsSeenAt) { $oe = (From-Ms $st.obsSeenAt).AddMinutes(30); if ($oe -gt $target) { $target = $oe } }
  if ($now -lt $target.AddMinutes(-10)) { $st.armAt = 0; Save-SdState $st; return }
  if (-not $st.armAt) { $st.armAt = $nowMs }
  $due = $target; $armDue = (From-Ms $st.armAt).AddMinutes(10); if ($armDue -gt $due) { $due = $armDue }
  $left = ($due - $now).TotalMinutes; $key = $due.ToString('MMddHHmm')
  if ($left -gt 10.5) { }
  elseif ($left -gt 1.5) { if ($st.warned -notcontains "10-$key") { $st.warned += "10-$key"; Show-SdWarn ([int][Math]::Ceiling($left)) $due (-not $st.ext) $d } }
  elseif ($left -gt 0) { if ($st.warned -notcontains "1-$key") { $st.warned += "1-$key"; Show-SdWarn 1 $due (-not $st.ext) $d } }
  else {
    if ($st.lastTry -and ($nowMs - [int64]$st.lastTry) -lt 5 * 60000) { Save-SdState $st; return } # 止められた（保存していないアプリなど）ときは5分おきに試し直す
    $st.lastTry = $nowMs; $st.tries = [int]$st.tries + 1
    $how = if (Test-Hibernate) { 'hibernate' } else { 'shutdown' }
    $data = @{ planned = $eff.time; at = $nowMs; ext = [bool]$st.ext; obs = [bool]$st.obsWait; how = $how }
    if (-not $st.notice) { $st.notice = $true; $data.noticeAt = $nowMs }
    Save-SdState $st
    Send-Sd $cfg $d $data | Out-Null
    Write-Event ("sd {0} (planned {1}, ext {2}, try {3})" -f $how, $eff.time, $st.ext, $st.tries)
    Stop-SdWarn
    if ($SdDry) { Show-Toast 'Daylog' ('（試し）ここでPCを終わらせる：' + $(if ($how -eq 'hibernate') { '休止状態' } else { 'シャットダウン' })); return }
    if ($how -eq 'hibernate') {
      & shutdown.exe /h | Out-Null
      if ($LASTEXITCODE -ne 0) { Write-Event ('sd hibernate failed: ' + $LASTEXITCODE); Send-Sd $cfg $d @{ how = 'shutdown' } | Out-Null; & shutdown.exe /s /t 0 | Out-Null }
    } else { & shutdown.exe /s /t 0 | Out-Null }
    return
  }
  Save-SdState $st
}

$cfg = Get-Config
Install-Shortcuts $cfg
$lastAutoOpen = (Get-Date).AddHours(-1)
if ($cfg.autoOpenBoot -and -not (Test-Quiet $cfg) -and -not ($args -contains '-NoBootOpen')) { Start-Sleep -Seconds 20; Open-Daylog $cfg 'boot' }

$sent = @{}
$audioHit = $false
$blankRun = 0
$lastPrune = (Get-Date).AddDays(-1)

while ($true) {
  $now = Get-Date
  $cfg = Get-Config
  $idle = [DaylogIdle]::IdleSeconds()

  $games = Get-RunningGames $cfg
  $game = '-'
  foreach ($k in $games.Keys) { if ($games[$k]) { $game = [string]$k; break } }

  # 触っていないけれど音が鳴っていた（動画・音楽・ASMR）→ 空白時間。寝落ちに備えて、続けて3時間までにする
  if ($idle -lt 300 -or -not $audioHit) { $blankRun = 0 }
  if ($game -eq '-' -and $idle -ge 300 -and $audioHit) {
    $blankRun++
    if ($blankRun -le 180) { $game = '~blank' }
  }
  $audioHit = $false

  $ms = [DateTimeOffset]::new($now).ToUnixTimeMilliseconds()
  $file = Join-Path $LogDir ($now.ToString('yyyy-MM-dd') + '.tsv')
  Add-Content -Path $file -Value ("{0}`t{1}`t{2}" -f $ms, $idle, $game) -Encoding UTF8
  Set-Content -Path $Heart -Value $ms -Encoding ASCII

  # 5分ごとに新しいDaylogへ送る（つながらなくても次の回にまとめて送る）
  if (($now - $lastCloud).TotalMinutes -ge 5) {
    $lastCloud = $now
    try { Sync-Cloud $cfg } catch { Write-Event ('cloud sync failed: ' + $_.Exception.Message) }
    try { Save-Backup $cfg } catch { Write-Event ('backup failed: ' + $_.Exception.Message) }
  }

  # 見張り役のファイルが新しくなっていたら、入れ替えて起動し直す
  try {
    if ((Get-Item $SelfPath).LastWriteTimeUtc -ne $SelfStamp) {
      Write-Event 'restart (updated)'
      $mutex.ReleaseMutex(); $mutex.Dispose()
      Start-Process 'powershell.exe' -ArgumentList ('-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "' + $SelfPath + '" -NoBootOpen') -WindowStyle Hidden
      exit
    }
  } catch {}

  # 寝る時刻の30分前と、その時刻に知らせる
  if ($cfg.notify -and $cfg.bedtime -and $cfg.bedtimeDate -and -not (Test-Quiet $cfg)) {
    try {
      $parts = ([string]$cfg.bedtime).Split(':')
      $h = [int]$parts[0]; $m = [int]$parts[1]
      $day = [datetime]::ParseExact([string]$cfg.bedtimeDate, 'yyyy-MM-dd', $null)
      if ($h -lt 6) { $day = $day.AddDays(1) }
      $target = $day.Date.AddHours($h).AddMinutes($m)
      $diff = ($target - $now).TotalMinutes
      $k1 = "$($cfg.bedtimeDate) $($cfg.bedtime) 30"
      $k2 = "$($cfg.bedtimeDate) $($cfg.bedtime) 0"
      if ($diff -le 30 -and $diff -gt 24 -and -not $sent[$k1]) { $sent[$k1] = $true; Show-Toast 'Daylog' ("あと30分で寝る時刻（{0}）。" -f $cfg.bedtime) }
      if ($diff -le 0 -and $diff -gt -6 -and -not $sent[$k2]) { $sent[$k2] = $true; Show-Toast 'Daylog' ("寝る時刻の{0}になった。夜モードで締められる。" -f $cfg.bedtime) }
    } catch {}
  }

  # PCの自動シャットダウン（決めた時刻・OBS・延長を見て、10分前と1分前に知らせてから終わらせる）
  try { Invoke-AutoShutdown $cfg $now } catch { Write-Event ('sd failed: ' + $_.Exception.Message) }

  # VALO の解禁：ロック中に起動したら警告して記録（起動ごとに1回）
  try { Invoke-ValoGate $cfg $now $games } catch { Write-Event ('valo failed: ' + $_.Exception.Message) }

  # 40日より古い記録を消す（1日1回）
  if (($now - $lastPrune).TotalHours -ge 24) {
    $lastPrune = $now
    Get-ChildItem $LogDir -Filter *.tsv | Where-Object { $_.LastWriteTime -lt $now.AddDays(-40) } | Remove-Item -Force -ErrorAction SilentlyContinue
  }

  # 次の1分まで待つあいだ、5秒ごとに音が鳴っているかを見る
  $until = $now.Date.AddHours($now.Hour).AddMinutes($now.Minute + 1)
  if (($until - (Get-Date)).TotalSeconds -lt 5) { $until = $until.AddMinutes(1) }
  while ((Get-Date) -lt $until) {
    if (-not $audioHit) { try { if ([DaylogAudio]::Peak() -gt 0.002) { $audioHit = $true } } catch {} }
    $left = ($until - (Get-Date)).TotalSeconds
    if ($left -le 0) { break }
    Start-Sleep -Milliseconds ([int]([Math]::Min(5, $left) * 1000))
  }
}
