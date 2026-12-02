<#
.SYNOPSIS
  Creates GitHub labels, milestones and issues for the ATOL platform from backlog.csv.

.DESCRIPTION
  Reads docs/process/backlog.csv (columns: id, title, body, labels, milestone, estimate) and uses the
  GitHub CLI (gh) to:
    1. create every label found in the CSV (colour by prefix) plus severity and type labels,
    2. create one milestone per sprint (optionally with due dates computed from -StartDate),
    3. create one issue per row, titled "[ATOL-nnn] title".
  The script is safe to re-run: existing labels, milestones and issues (matched by the "[ATOL-nnn]" prefix) are skipped.

.PARAMETER Repo       owner/name of the repository (default vishal0573/atol-platform).
.PARAMETER Csv        Path to the CSV (default: backlog.csv next to this script).
.PARAMETER StartDate  Project Start Date (yyyy-MM-dd). If given, sprint milestones get due dates (Sprint n ends StartDate + 14*n days - 1; S0 ends the day before).
.PARAMETER DryRun     Print what would be done without calling gh create commands.
.PARAMETER OnlySprint Create only the issues of one sprint milestone prefix, e.g. "S1".
.PARAMETER DelayMs    Pause between issue creations to stay under GitHub secondary rate limits (default 1500).

.EXAMPLE
  ./create-issues.ps1 -DryRun
  ./create-issues.ps1 -StartDate 2026-12-14 -OnlySprint S0
  ./create-issues.ps1 -StartDate 2026-12-14

  Requires: gh CLI authenticated (gh auth login) with write access to the repo. Do not run until the PM approves the backlog.
#>
[CmdletBinding()]
param(
  [string]$Repo = 'vishal0573/atol-platform',
  [string]$Csv = (Join-Path $PSScriptRoot 'backlog.csv'),
  [string]$StartDate = '',
  [switch]$DryRun,
  [string]$OnlySprint = '',
  [int]$DelayMs = 1500
)

$ErrorActionPreference = 'Stop'

if (-not (Get-Command gh -ErrorAction SilentlyContinue)) { throw 'GitHub CLI (gh) not found. Install it and run gh auth login.' }
if (-not (Test-Path $Csv)) { throw "CSV not found: $Csv" }

$rows = Import-Csv -Path $Csv -Encoding UTF8
if ($OnlySprint) { $rows = $rows | Where-Object { $_.milestone -like "$OnlySprint -*" } }
Write-Host ("Rows to process: {0}" -f @($rows).Count)

function Invoke-Gh {
  param([string[]]$GhArgs)
  if ($DryRun) { Write-Host ('[dry-run] gh ' + ($GhArgs -join ' ')); return '' }
  $out = & gh @GhArgs
  if ($LASTEXITCODE -ne 0) { throw "gh failed: gh $($GhArgs -join ' ')" }
  return $out
}

# ---------- labels ----------
$colours = @{
  'area:api'='1D76DB'; 'area:web'='0E8A16'; 'area:desktop'='5319E7'; 'area:mobile'='FBCA04'; 'area:devops'='B60205';
  'area:qa'='D93F0B'; 'area:design'='F9D0C4'; 'area:pm'='C5DEF5'; 'area:data'='BFD4F2'; 'area:training'='D4C5F9';
  'phase:1'='0052CC'; 'phase:2'='5319E7'; 'phase:3'='7057FF';
  'type:feature'='A2EEEF'; 'type:task'='CFD3D7'; 'type:buffer'='E4E669'; 'type:bug'='D73A4A'; 'type:change-request'='FF9F1C';
  'foundation'='006B75'; 'blocked'='000000';
  'severity:critical'='B60205'; 'severity:high'='D93F0B'; 'severity:medium'='FBCA04'; 'severity:low'='C2E0C6'
}
$labelSet = New-Object System.Collections.Generic.HashSet[string]
foreach ($k in $colours.Keys) { [void]$labelSet.Add($k) }
foreach ($r in $rows) { foreach ($l in ($r.labels -split ';')) { if ($l) { [void]$labelSet.Add($l) } } }

$existingLabels = @()
if (-not $DryRun) { $existingLabels = (& gh label list --repo $Repo --limit 500 --json name | ConvertFrom-Json).name }
foreach ($l in $labelSet) {
  if ($existingLabels -contains $l) { continue }
  $c = '8B949E'
  if ($colours.ContainsKey($l)) { $c = $colours[$l] } elseif ($l -like 'module:*') { $c = '0366D6' }
  Invoke-Gh @('label','create',$l,'--repo',$Repo,'--color',$c) | Out-Null
  Write-Host "label: $l"
}

# ---------- milestones ----------
$msTitles = $rows | Select-Object -ExpandProperty milestone -Unique
$existingMs = @()
if (-not $DryRun) { $existingMs = (& gh api "repos/$Repo/milestones?state=all&per_page=100" | ConvertFrom-Json).title }
$start = $null
if ($StartDate) { $start = [datetime]::ParseExact($StartDate,'yyyy-MM-dd',$null) }
foreach ($m in $msTitles) {
  if ($existingMs -contains $m) { continue }
  $ghArgs = @('api',"repos/$Repo/milestones",'-X','POST','-f',"title=$m",'-f','state=open')
  if ($start -and $m -match '^S(\d+) ') {
    $n = [int]$Matches[1]
    $due = if ($n -eq 0) { $start.AddDays(-1) } else { $start.AddDays(14 * $n - 1) }
    $ghArgs += @('-f',('due_on=' + $due.ToString('yyyy-MM-dd') + 'T18:30:00Z'))
  }
  Invoke-Gh $ghArgs | Out-Null
  Write-Host "milestone: $m"
}

# ---------- issues ----------
$existingTitles = @()
if (-not $DryRun) {
  $existingTitles = (& gh issue list --repo $Repo --state all --limit 2000 --json title | ConvertFrom-Json).title
}
$created = 0; $skipped = 0
foreach ($r in $rows) {
  $title = '[{0}] {1}' -f $r.id, $r.title
  if ($existingTitles | Where-Object { $_ -like ('[' + $r.id + ']*') }) { $skipped++; continue }
  $bodyFile = New-TemporaryFile
  try {
    $body = $r.body + "`n`n---`nBacklog ID: $($r.id) | Estimate: $($r.estimate) person-days | Source: docs/process/01-sprint-backlog.md"
    Set-Content -Path $bodyFile -Value $body -Encoding UTF8
    $labels = ($r.labels -split ';' | Where-Object { $_ }) -join ','
    Invoke-Gh @('issue','create','--repo',$Repo,'--title',$title,'--body-file',$bodyFile.FullName,'--label',$labels,'--milestone',$r.milestone) | Out-Null
    $created++
    Write-Host ("issue: {0}" -f $title)
    if (-not $DryRun) { Start-Sleep -Milliseconds $DelayMs }
  } finally { Remove-Item $bodyFile -Force -ErrorAction SilentlyContinue }
}
Write-Host ("Done. Created: {0}  Skipped (already exist): {1}" -f $created, $skipped)
