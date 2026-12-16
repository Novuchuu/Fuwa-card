# Fuwa Cards for Linux (Nix / NixOS). fuwa-core comes from the flake input as sibling ../fuwa-core.
{
  lib,
  pkgs,
  stdenv,
  rustPlatform,
  cargo-tauri,
  fuwaCoreLib,
  fuwa-syncd,
  nodejs,
  fetchNpmDeps,
  npmHooks,
  pkg-config,
  wrapGAppsHook4,
  glib-networking,
  openssl,
  runCommand,
}:

let
  repo = lib.cleanSourceWith {
    src = ../.;
    filter =
      path: type:
      let
        p = toString path;
        base = baseNameOf p;
      in
        base != ".git"
        && base != "node_modules"
        && base != "result"
        && base != "target"
        && !lib.hasSuffix ".nix~" p
        && !lib.hasInfix "/app/node_modules" p
        && !lib.hasInfix "/app/build" p
        && !lib.hasInfix "/app/.svelte-kit" p
        && !lib.hasInfix "/app/src-tauri/target" p
        && !lib.hasInfix "/app/src-tauri/gen/android" p;
  };

  # Tarball src so stdenv unpack + sourceRoot = "fuwa-card/app" works (directory src breaks chmod).
  src = runCommand "fuwa-cards-src.tar.gz" { } ''
    root=$(mktemp -d)
    mkdir -p "$root/fuwa-card" "$root/fuwa-core"
    cp -ra ${repo}/. "$root/fuwa-card/"
    cp -ra ${fuwaCoreLib.flakeSource}/. "$root/fuwa-core/"
    tar -C "$root" -czf $out .
  '';

  npmSrc = lib.cleanSourceWith {
    src = ../app;
    filter =
      path: type:
      let
        p = toString path;
        base = baseNameOf p;
      in
        base != "node_modules"
        && base != "build"
        && base != ".svelte-kit"
        && base != "target"
        && !lib.hasSuffix ".nix~" p;
  };

  npmDeps = fetchNpmDeps {
    src = npmSrc;
    npmRoot = ".";
    hash = "sha256-ca6V4s8OkizLErxCUhJJMKXLDxDi1/FGzEeKsuOq0CY=";
  };

  hostTriple = stdenv.hostPlatform.rust.rustcTarget;
  linuxDeps = fuwaCoreLib.tauriLinuxDeps pkgs;

in
rustPlatform.buildRustPackage (finalAttrs: {
  pname = "fuwa-cards";
  version = (lib.importJSON "${repo}/app/package.json").version;

  inherit src;
  sourceRoot = "fuwa-card/app";

  cargoLock.lockFile = "${repo}/app/src-tauri/Cargo.lock";
  inherit npmDeps;
  # sourceRoot is fuwa-card/app; npmConfigHook pushd's npmRoot from that directory.
  npmRoot = ".";

  cargoRoot = "src-tauri";
  buildAndTestSubdir = finalAttrs.cargoRoot;

  nativeBuildInputs = [
    cargo-tauri.hook
    nodejs
    npmHooks.npmConfigHook
    pkg-config
    wrapGAppsHook4
  ];

  buildInputs =
    (lib.subtractLists (with pkgs; [ pkg-config wrapGAppsHook3 ]) linuxDeps)
    ++ [
      glib-networking
      openssl
    ];

  # Nix stages fuwa-syncd from the fuwa-core flake; skip the npm sidecar build in Tauri's hook.
  patchPhase = ''
    runHook prePatch
    substituteInPlace src-tauri/tauri.conf.json \
      --replace-fail '"beforeBuildCommand": "npm run build:syncd && npm run build"' \
                      '"beforeBuildCommand": "npm run build"'
    runHook postPatch
  '';

  preBuild = ''
    host="${hostTriple}"
    mkdir -p src-tauri/binaries
    install -m755 ${fuwa-syncd}/bin/fuwa-syncd "src-tauri/binaries/fuwa-syncd-$host"
    chmod u+w ../../fuwa-core
    ln -sfn "$(pwd)/node_modules" ../../fuwa-core/node_modules
  '';

  tauriBundleType = "deb";
  buildFeatures = [ "custom-protocol" ];

  preFixup = ''
    gappsWrapperArgs+=(--set-default WEBKIT_DISABLE_DMABUF_RENDERER 1)
  '';

  postInstall = lib.optionalString stdenv.hostPlatform.isLinux ''
    if [ -f "$out/bin/fuwa-cards" ] && [ -f "src-tauri/binaries/fuwa-syncd-${hostTriple}" ]; then
      install -m755 "src-tauri/binaries/fuwa-syncd-${hostTriple}" "$out/bin/fuwa-syncd-${hostTriple}"
    fi
  '';

  doCheck = false;

  meta = {
    description = "Local-first anime-styled flashcard app";
    homepage = "https://github.com/Novuchuu/Fuwa-card";
    license = lib.licenses.mit;
    mainProgram = "fuwa-cards";
    platforms = lib.platforms.linux;
  };
})