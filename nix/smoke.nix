# Package smoke: launcher + ELF exist (GUI launch fails in the Nix build sandbox).
{
  pkgs,
  fuwa-cards,
}:

pkgs.runCommand "fuwa-cards-smoke"
  {
    nativeBuildInputs = [ pkgs.file ];
  }
  ''
    set -euo pipefail
    launcher="${fuwa-cards}/bin/fuwa-cards"
    elf="${fuwa-cards}/bin/.fuwa-cards-wrapped"
    if [ ! -x "$launcher" ] || [ ! -f "$elf" ]; then
      echo "expected gapps-wrapped fuwa-cards at $launcher and $elf" >&2
      exit 1
    fi
    if ! file -b "$elf" | grep -q 'ELF 64-bit'; then
      echo "expected 64-bit ELF at $elf" >&2
      exit 1
    fi
    syncd=$(ls "${fuwa-cards}/bin"/fuwa-syncd-* 2>/dev/null | head -1)
    if [ -z "$syncd" ] || [ ! -x "$syncd" ]; then
      echo "expected fuwa-syncd sidecar in ${fuwa-cards}/bin" >&2
      exit 1
    fi
    touch $out
  ''