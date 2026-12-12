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
    bin="${fuwa-cards}/bin/fuwa-cards"
    if [ ! -x "$bin" ]; then
      echo "expected wrapped fuwa-cards binary at $bin" >&2
      exit 1
    fi

  # Release Tauri builds with custom-protocol embed `app/build`; dev-only builds do not.
    if ! strings "$bin" | grep -Fq 'data-skin="bouquet"'; then
      echo "fuwa-cards binary is missing embedded frontend markup (custom-protocol / tauri build likely skipped)" >&2
      exit 1
    fi

    if strings "$bin" | grep -Fq 'http://localhost:1470'; then
      echo "fuwa-cards binary still contains devUrl http://localhost:1470" >&2
      exit 1
    fi

    touch $out
  ''