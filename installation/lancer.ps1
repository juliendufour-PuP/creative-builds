# Lance Creative Builds sur ce poste (Windows) et l'ouvre dans le navigateur.
# Fermer cette fenêtre arrête l'application. -SansNavigateur : pour les essais, n'ouvre pas le navigateur.
param([switch]$SansNavigateur)
$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$Host.UI.RawUI.WindowTitle = "Creative Builds"

$Racine = Split-Path -Parent $PSScriptRoot
$Port = 4527
$Adresse = "http://127.0.0.1:$Port/"

function Test-Ouvert {
  try {
    $r = Invoke-RestMethod -Uri "${Adresse}api/sante" -TimeoutSec 2
    return [bool]$r.ok
  } catch { return $false }
}

# Déjà lancé (dans une autre fenêtre) : on ouvre seulement le navigateur.
if (Test-Ouvert) {
  if (-not $SansNavigateur) { Start-Process $Adresse }
  Write-Host "Creative Builds tourne déjà : ouvert dans le navigateur."
  Start-Sleep -Seconds 2
  exit 0
}

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Host "Node.js est introuvable. Lancez d'abord « Installer Creative Builds »." -ForegroundColor Red
  Read-Host "Appuyez sur Entrée pour fermer"
  exit 1
}
if (-not (Test-Path (Join-Path $Racine "node_modules"))) {
  Write-Host "L'application n'est pas installée. Lancez d'abord « Installer Creative Builds »." -ForegroundColor Red
  Read-Host "Appuyez sur Entrée pour fermer"
  exit 1
}

# Données dans le profil : une nouvelle version de l'application ne les efface pas.
$env:CB_DONNEES = Join-Path $env:LOCALAPPDATA "CreativeBuilds"
$env:PORT = "$Port"
$env:PORT_IDENTIFIE = "aucun"
$env:CB_UTILISATEUR_LOCAL = $env:USERNAME

Write-Host "Démarrage de Creative Builds…"
$serveur = Start-Process -FilePath "node" -ArgumentList "serveur/principal.ts" -WorkingDirectory $Racine -NoNewWindow -PassThru

$pret = $false
for ($i = 0; $i -lt 60; $i++) {
  Start-Sleep -Milliseconds 500
  if ($serveur.HasExited) { break }
  if (Test-Ouvert) { $pret = $true; break }
}
if (-not $pret) {
  Write-Host "Creative Builds n'a pas démarré. Le port $Port est peut-être pris par un autre programme." -ForegroundColor Red
  if (-not $serveur.HasExited) { Stop-Process -Id $serveur.Id -Force }
  Read-Host "Appuyez sur Entrée pour fermer"
  exit 1
}

if (-not $SansNavigateur) { Start-Process $Adresse }
Write-Host ""
Write-Host "Creative Builds est ouvert dans votre navigateur : $Adresse" -ForegroundColor Green
Write-Host "Gardez cette fenêtre ouverte pendant que vous travaillez. La fermer arrête l'application."
Wait-Process -Id $serveur.Id
