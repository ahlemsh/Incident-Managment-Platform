# shellcheck shell=bash
# Charge un fichier .env dans l'environnement courant.
# Contrairement à `export $(grep | xargs)`, gère les espaces, quotes et # dans les valeurs.
load_env_file() {
  local file="$1"
  local line key
  [ -f "$file" ] || return 0
  while IFS= read -r line || [ -n "$line" ]; do
    line="${line%$'\r'}"
    case "$line" in
      ''|\#*) continue ;;
    esac
    case "$line" in
      [A-Za-z_]*=*)
        key="${line%%=*}"
        case "$key" in
          *[!A-Za-z0-9_]*) continue ;;
        esac
        export "$line"
        ;;
    esac
  done < "$file"
}
