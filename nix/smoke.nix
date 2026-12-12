# Headless smoke: the wrapped binary stays alive under xvfb (Tauri has no --version flag).
{
  pkgs,
  fuwa-cards,
}:

pkgs.runCommand "fuwa-cards-smoke"
  {
    nativeBuildInputs = [ pkgs.xvfb-run ];
  }
  ''
    set -euo pipefail
    set +e
    timeout 12s xvfb-run -a ${fuwa-cards}/bin/fuwa-cards &
    pid=$!
    sleep 4
    if kill -0 "$pid" 2>/dev/null; then
      kill "$pid" 2>/dev/null || true
      wait "$pid" 2>/dev/null || true
      touch $out
    else
      echo "fuwa-cards exited before the smoke window elapsed" >&2
      exit 1
    fi
  ''