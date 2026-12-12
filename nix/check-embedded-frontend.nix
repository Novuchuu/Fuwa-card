# Fails when the Nix build used plain `cargo build` without embedding the SvelteKit output
# (the broken path that loads devUrl and shows "Connection refused" on NixOS).
{
  pkgs,
  fuwa-cards,
}:

pkgs.runCommand "fuwa-cards-embedded-frontend-check"
  {
    nativeBuildInputs = [ pkgs.binutils ];
  }
  ''
    set -euo pipefail
    launcher="${fuwa-cards}/bin/fuwa-cards"
    if [ ! -x "$launcher" ]; then
      echo "expected fuwa-cards launcher at $launcher" >&2
      exit 1
    fi

  # wrapGAppsHook leaves the ELF at .fuwa-cards-wrapped; strings on the shell wrapper is useless.
    elf="${fuwa-cards}/bin/.fuwa-cards-wrapped"
    if [ ! -f "$elf" ]; then
      echo "expected ELF at $elf (gapps-wrapped Tauri binary)" >&2
      exit 1
    fi

  # Release `cargo tauri build` embeds the Vite output; plain cargo builds do not ship this copy text.
    if ! strings "$elf" | grep -Fq 'Lay out your cards'; then
      echo "fuwa-cards ELF is missing embedded frontend assets (custom-protocol / tauri build likely skipped)" >&2
      exit 1
    fi

    if strings "$elf" | grep -Fq 'http://localhost:1470'; then
      echo "fuwa-cards ELF still contains devUrl http://localhost:1470" >&2
      exit 1
    fi

    touch $out
  ''