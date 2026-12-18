# Installe Creative Builds sur ce poste (Windows) : Node.js, FFmpeg, Claude Code, connexion à Claude, dépendances, raccourci.
# Chaque installation de logiciel est demandée avant d'être faite. Relançable sans risque.
param([switch]$SansRaccourci)
$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$Host.UI.RawUI.WindowTitle = "Installer Creative Builds"
$Racine = Split-Path -Parent $PSScriptRoot

function Write-Etape($texte) { Write-Host ""; Write-Host "== $texte" -ForegroundColor Cyan }
function Write-Ok($texte) { Write-Host "   OK : $texte" -ForegroundColor Green }
function Stop-Installation($texte) {
  Write-Host ""
  Write-Host $texte -ForegroundColor Red
  Read-Host "Appuyez sur Entrée pour fermer"
  exit 1
}
function Confirm-Choix($question) {
  $r = Read-Host "$question (O/N)"
  return $r -match '^(o|oui|y|yes)$'
}
# Relit le PATH après une installation, sans rouvrir la fenêtre.
function Update-Chemin {
  $env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User")
  $local = Join-Path $env:USERPROFILE ".local\bin"
  if ((Test-Path $local) -and ($env:Path -notlike "*$local*")) { $env:Path += ";$local" }
}
function Get-VersionNode {
  if (-not (Get-Command node -ErrorAction SilentlyContinue)) { return 0 }
  $v = (& node --version) -replace '^v', ''
  return [int]($v.Split('.')[0])
}

Write-Host "Installation de Creative Builds dans : $Racine"

# 1. Node.js 24 ou plus récent
Write-Etape "Node.js"
Update-Chemin
if ((Get-VersionNode) -ge 24) {
  Write-Ok "Node.js $(& node --version)"
} else {
  if (-not (Get-Command winget -ErrorAction SilentlyContinue)) {
    Stop-Installation "Node.js 24 ou plus récent est nécessaire. Installez la version LTS depuis https://nodejs.org puis relancez cette installation."
  }
  if (-not (Confirm-Choix "Node.js 24 ou plus récent est nécessaire. L'installer maintenant avec winget ?")) {
    Stop-Installation "Installation arrêtée. Installez Node.js (version LTS, https://nodejs.org) puis relancez."
  }
  winget install --id OpenJS.NodeJS.LTS -e --accept-package-agreements --accept-source-agreements
  Update-Chemin
  if ((Get-VersionNode) -lt 24) { Stop-Installation "Node.js n'est toujours pas disponible. Fermez cette fenêtre, rouvrez-la et relancez l'installation." }
  Write-Ok "Node.js $(& node --version)"
}

# 1 bis. FFmpeg, pour les vidéos motion design (facultatif : la rédaction marche sans)
Write-Etape "FFmpeg"
function Test-Ffmpeg {
  if (Get-Command ffmpeg -ErrorAction SilentlyContinue) { return $true }
  $paquets = Join-Path $env:LOCALAPPDATA "Microsoft\WinGet\Packages"
  if (-not (Test-Path $paquets)) { return $false }
  return [bool](Get-ChildItem $paquets -Directory -Filter "Gyan.FFmpeg*" -ErrorAction SilentlyContinue |
    ForEach-Object { Get-ChildItem $_.FullName -Recurse -Filter ffmpeg.exe -ErrorAction SilentlyContinue } | Select-Object -First 1)
}
if (Test-Ffmpeg) {
  Write-Ok "FFmpeg présent"
} elseif (-not (Get-Command winget -ErrorAction SilentlyContinue)) {
  Write-Host "   FFmpeg manque : les vidéos motion design ne pourront pas être rendues. Installez-le depuis https://www.gyan.dev/ffmpeg/builds/ puis relancez." -ForegroundColor Yellow
} elseif (Confirm-Choix "FFmpeg sert à rendre les vidéos motion design. L'installer maintenant avec winget ?") {
  winget install --id Gyan.FFmpeg -e --accept-package-agreements --accept-source-agreements
  Update-Chemin
  if (Test-Ffmpeg) { Write-Ok "FFmpeg installé" }
  else { Write-Host "   FFmpeg n'est pas encore visible. Les vidéos ne marcheront qu'après avoir relancé cette installation." -ForegroundColor Yellow }
} else {
  Write-Host "   FFmpeg non installé : tout marche sauf les vidéos motion design. Relancez cette installation pour l'ajouter." -ForegroundColor Yellow
}

# 2. Claude Code (programme officiel d'Anthropic)
Write-Etape "Claude Code"
$claude = Get-Command claude -ErrorAction SilentlyContinue
if (-not $claude) {
  Write-Host "   Claude Code rédige les concepts et les hooks avec votre propre compte Claude."
  Write-Host "   Installation officielle : irm https://claude.ai/install.ps1 | iex"
  if (-not (Confirm-Choix "L'installer maintenant ?")) { Stop-Installation "Installation arrêtée. Installez Claude Code (https://claude.com/claude-code) puis relancez." }
  Invoke-RestMethod https://claude.ai/install.ps1 | Invoke-Expression
  Update-Chemin
  $claude = Get-Command claude -ErrorAction SilentlyContinue
  if (-not $claude) { Stop-Installation "Claude Code n'est pas encore visible. Fermez cette fenêtre, rouvrez-la et relancez l'installation." }
}
Write-Ok "Claude Code $((& claude --version) -join ' ')"

# 3. Connexion à Claude avec le compte de la personne (jamais celui d'un collègue)
Write-Etape "Connexion à Claude"
function Get-EtatClaude {
  try { return (& claude auth status) -join "`n" | ConvertFrom-Json } catch { return $null }
}
$etat = Get-EtatClaude
if (-not $etat -or -not $etat.loggedIn) {
  Write-Host "   Une page de connexion va s'ouvrir dans le navigateur : connectez-vous avec VOTRE compte Claude (adresse PumpUp)."
  Read-Host "   Appuyez sur Entrée pour ouvrir la connexion"
  & claude auth login --claudeai
  $etat = Get-EtatClaude
  if (-not $etat -or -not $etat.loggedIn) { Stop-Installation "La connexion à Claude n'a pas abouti. Relancez l'installation pour réessayer." }
}
if ($etat.authMethod -ne "claude.ai") {
  Write-Host "   Attention : Claude Code est connecté par « $($etat.authMethod) », pas par un abonnement Claude. La rédaction serait facturée à l'usage." -ForegroundColor Yellow
} else {
  Write-Ok "connecté avec votre abonnement Claude"
}
if ($env:ANTHROPIC_API_KEY) {
  Write-Host "   Une clé ANTHROPIC_API_KEY est définie sur ce poste : Creative Builds l'ignore et passe par votre abonnement." -ForegroundColor Yellow
}

# 4. Dépendances de l'application
Write-Etape "Application"
Push-Location $Racine
try {
  & npm ci --no-audit --no-fund
  if ($LASTEXITCODE -ne 0) { throw "npm ci a échoué" }
} catch {
  Pop-Location
  Stop-Installation "L'installation des dépendances a échoué. Vérifiez la connexion internet et relancez."
}
Pop-Location
Write-Ok "dépendances installées"

# 5. Raccourci sur le bureau
if (-not $SansRaccourci) {
  Write-Etape "Raccourci"
  $bureau = [Environment]::GetFolderPath("Desktop")
  $lien = Join-Path $bureau "Creative Builds.lnk"
  $shell = New-Object -ComObject WScript.Shell
  $raccourci = $shell.CreateShortcut($lien)
  $raccourci.TargetPath = "powershell.exe"
  $raccourci.Arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$(Join-Path $PSScriptRoot 'lancer.ps1')`""
  $raccourci.WorkingDirectory = $Racine
  $raccourci.Description = "Lancer Creative Builds"
  $raccourci.Save()
  Write-Ok "raccourci « Creative Builds » posé sur le bureau"
}

Write-Host ""
Write-Host "Creative Builds est installé." -ForegroundColor Green
Write-Host "Vos lancements sont rangés dans $(Join-Path $env:LOCALAPPDATA 'CreativeBuilds')."
if (Confirm-Choix "Lancer Creative Builds maintenant ?") {
  & (Join-Path $PSScriptRoot "lancer.ps1")
}
