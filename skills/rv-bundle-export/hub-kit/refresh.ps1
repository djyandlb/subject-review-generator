# 刷新目录.ps1
# 作用：扫描根目录标题与 data/ 下各学科，提取真实主题色与考点/题量统计并写入 index.html
$ErrorActionPreference = 'Stop'
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch {}

$Root = $PSScriptRoot
$HubPath = Join-Path $Root 'index.html'
if (-not (Test-Path -LiteralPath $HubPath -PathType Leaf)) {
  Write-Host "找不到根目录 index.html，请确认脚本位于总集根目录。" -ForegroundColor Red
  exit 1
}

function Get-ThemeHex($dirPath, $htmlText, $varName, $fallback) {
  $sources = @()
  $themePath = Join-Path $dirPath 'theme.css'
  if (Test-Path -LiteralPath $themePath -PathType Leaf) {
    $sources += [IO.File]::ReadAllText($themePath, [Text.Encoding]::UTF8)
  }
  $sources += $htmlText.Substring(0, [Math]::Min(80000, $htmlText.Length))
  $pat = [regex]::Escape($varName) + '\s*:\s*(#[0-9a-fA-F]{6}|#[0-9a-fA-F]{3})\b'
  foreach ($s in $sources) {
    $m = [regex]::Match($s, $pat)
    if ($m.Success) {
      $hex = $m.Groups[1].Value.ToUpper()
      if ($hex.Length -eq 4) { $hex = '#' + $hex[1] + $hex[1] + $hex[2] + $hex[2] + $hex[3] + $hex[3] }
      return $hex
    }
  }
  return $fallback
}

$title = '复习总集'
$titleDir = Get-ChildItem -LiteralPath $Root -Directory -Force |
  Where-Object { $_.Name -notin @('data', 'index') -and -not $_.Name.StartsWith('.') } |
  Sort-Object Name | Select-Object -First 1
if ($titleDir -and $titleDir.Name -ne '复习网页名称') { $title = $titleDir.Name }

$folders = New-Object System.Collections.ArrayList
$latest = $null
$dataDir = Join-Path $Root 'data'
if (Test-Path -LiteralPath $dataDir -PathType Container) {
  foreach ($d in (Get-ChildItem -LiteralPath $dataDir -Directory -Force | Sort-Object Name)) {
    if ($d.Name.StartsWith('.')) { continue }
    $page = Join-Path $d.FullName 'index.html'
    $has = Test-Path -LiteralPath $page -PathType Leaf
    $pageTitle = ''
    $headerColor = '#0F2744'
    $accentColor = '#2563EB'
    $concepts = 0
    $questions = 0
    if ($has) {
      try {
        $raw = [IO.File]::ReadAllText($page, [Text.Encoding]::UTF8)
        $m = [regex]::Match($raw, '<title>\s*(.*?)\s*</title>', 'IgnoreCase,Singleline')
        if ($m.Success) { $pageTitle = [System.Net.WebUtility]::HtmlDecode($m.Groups[1].Value.Trim()) }
        $headerColor = Get-ThemeHex $d.FullName $raw '--color-header' '#0F2744'
        $accentColor = Get-ThemeHex $d.FullName $raw '--color-accent' $headerColor
        $concepts = [regex]::Matches($raw, '"mastery"\s*:').Count
        $questions = [regex]::Matches($raw, '"stem"\s*:').Count
      } catch {}
      $mt = (Get-Item -LiteralPath $page).LastWriteTime
      if ($null -eq $latest -or $mt -gt $latest) { $latest = $mt }
    }
    [void]$folders.Add([ordered]@{
      name = $d.Name
      hasPage = $has
      pageTitle = $pageTitle
      headerColor = $headerColor
      accentColor = $accentColor
      concepts = $concepts
      questions = $questions
    })
  }
}
$updatedStr = if ($null -ne $latest) { ([datetime]$latest).ToString('yyyy-MM-dd HH:mm') } else { '' }

$snap = [ordered]@{ title = $title; updatedAt = $updatedStr; folders = @($folders) }
$json = ($snap | ConvertTo-Json -Depth 5 -Compress).Replace('</', '<\/')

$html = [IO.File]::ReadAllText($HubPath, [Text.Encoding]::UTF8)
$pattern = '(?s)window\.__HUB_SNAPSHOT__ = \{.*?\};'
if (-not [regex]::IsMatch($html, $pattern)) {
  Write-Host "根目录 index.html 中未找到 window.__HUB_SNAPSHOT__ 占位。" -ForegroundColor Red
  exit 1
}
$replacement = 'window.__HUB_SNAPSHOT__ = ' + $json + ';'
$newHtml = [regex]::Replace($html, $pattern, [System.Text.RegularExpressions.MatchEvaluator]{ param($m) $replacement })
if ($newHtml -ne $html) {
  [IO.File]::WriteAllText($HubPath, $newHtml, (New-Object Text.UTF8Encoding($false)))
}
Write-Host ("已更新总集目录：{0}（{1} 门学科）" -f $title, $folders.Count) -ForegroundColor Green
