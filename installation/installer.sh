#!/bin/bash
# Installe Creative Builds sur ce poste (macOS) : Node.js, FFmpeg, Claude Code, connexion à Claude, dépendances.
# Chaque installation de logiciel est demandée avant d'être faite. Relançable sans risque.
set -u
RACINE="$(cd "$(dirname "$0")/.." && pwd)"
export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.local/bin:$PATH"

etape() { echo ""; echo "== $1"; }
ok() { echo "   OK : $1"; }
arret() { echo ""; echo "$1"; read -r -p "Appuyez sur Entrée pour fermer"; exit 1; }
oui() { read -r -p "$1 (o/n) " r; [[ "$r" =~ ^([oO]|oui|[yY]|yes)$ ]]; }
version_node() { command -v node >/dev/null 2>&1 && node --version | sed 's/^v//' | cut -d. -f1 || echo 0; }

echo "Installation de Creative Builds dans : $RACINE"

# 1. Node.js 24 ou plus récent
etape "Node.js"
if [ "$(version_node)" -ge 24 ]; then
  ok "Node.js $(node --version)"
else
  if ! command -v brew >/dev/null 2>&1; then
    arret "Node.js 24 ou plus récent est nécessaire. Installez la version LTS depuis https://nodejs.org puis relancez cette installation."
  fi
  oui "Node.js 24 ou plus récent est nécessaire. L'installer maintenant avec Homebrew ?" || arret "Installation arrêtée. Installez Node.js (version LTS, https://nodejs.org) puis relancez."
  brew install node || arret "L'installation de Node.js a échoué."
  [ "$(version_node)" -ge 24 ] || arret "Node.js 24 n'est toujours pas disponible. Installez-le depuis https://nodejs.org puis relancez."
  ok "Node.js $(node --version)"
fi

# 1 bis. FFmpeg, pour les vidéos motion design (facultatif : la rédaction marche sans)
etape "FFmpeg"
if command -v ffmpeg >/dev/null 2>&1; then
  ok "FFmpeg présent"
elif ! command -v brew >/dev/null 2>&1; then
  echo "   FFmpeg manque : les vidéos motion design ne pourront pas être rendues. Installez Homebrew (https://brew.sh) puis « brew install ffmpeg », et relancez."
elif oui "FFmpeg sert à rendre les vidéos motion design. L'installer maintenant avec Homebrew ?"; then
  if brew install ffmpeg && command -v ffmpeg >/dev/null 2>&1; then ok "FFmpeg installé"
  else echo "   L'installation de FFmpeg a échoué : tout marche sauf les vidéos motion design. Relancez cette installation pour réessayer."; fi
else
  echo "   FFmpeg non installé : tout marche sauf les vidéos motion design. Relancez cette installation pour l'ajouter."
fi

# 2. Claude Code (programme officiel d'Anthropic)
etape "Claude Code"
if ! command -v claude >/dev/null 2>&1; then
  echo "   Claude Code rédige les concepts et les hooks avec votre propre compte Claude."
  echo "   Installation officielle : curl -fsSL https://claude.ai/install.sh | bash"
  oui "L'installer maintenant ?" || arret "Installation arrêtée. Installez Claude Code (https://claude.com/claude-code) puis relancez."
  curl -fsSL https://claude.ai/install.sh | bash || arret "L'installation de Claude Code a échoué."
  command -v claude >/dev/null 2>&1 || arret "Claude Code n'est pas encore visible. Fermez cette fenêtre, rouvrez-la et relancez l'installation."
fi
ok "Claude Code $(claude --version)"

# 3. Connexion à Claude avec le compte de la personne (jamais celui d'un collègue)
etape "Connexion à Claude"
connecte() { claude auth status 2>/dev/null | grep -q '"loggedIn": *true'; }
if ! connecte; then
  echo "   Une page de connexion va s'ouvrir dans le navigateur : connectez-vous avec VOTRE compte Claude (adresse PumpUp)."
  read -r -p "   Appuyez sur Entrée pour ouvrir la connexion"
  claude auth login --claudeai
  connecte || arret "La connexion à Claude n'a pas abouti. Relancez l'installation pour réessayer."
fi
if claude auth status 2>/dev/null | grep -q '"authMethod": *"claude.ai"'; then
  ok "connecté avec votre abonnement Claude"
else
  echo "   Attention : Claude Code n'est pas connecté par un abonnement Claude. La rédaction serait facturée à l'usage."
fi

# 4. Dépendances de l'application
etape "Application"
(cd "$RACINE" && npm ci --no-audit --no-fund) || arret "L'installation des dépendances a échoué. Vérifiez la connexion internet et relancez."
chmod +x "$RACINE/installation/"*.sh "$RACINE/"*.command 2>/dev/null
ok "dépendances installées"

echo ""
echo "Creative Builds est installé. Pour le lancer : double-cliquez sur « Creative Builds.command »."
echo "Vos lancements sont rangés dans « $HOME/Library/Application Support/CreativeBuilds »."
if oui "Lancer Creative Builds maintenant ?"; then
  exec "$RACINE/installation/lancer.sh"
fi
