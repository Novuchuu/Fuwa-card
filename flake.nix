{
  description = "Fuwa Cards — local-first flashcard app (Linux desktop)";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
    flake-utils.url = "github:numtide/flake-utils";
    fuwa-core.url = "github:Novuchuu/fuwa-core";
  };

  outputs = { self, nixpkgs, flake-utils, fuwa-core, ... }:
    flake-utils.lib.eachSystem [ "x86_64-linux" ] (system:
      let
        pkgs = import nixpkgs {
          inherit system;
          config.allowUnfree = false;
        };
        lib = pkgs.lib;
        rustPlatform = pkgs.rustPlatform;
        stdenv = pkgs.stdenv;

        fuwaLib = fuwa-core.lib.${system};
        tauriDeps = fuwaLib.tauriLinuxDeps pkgs;

        version =
          (builtins.fromJSON (builtins.readFile ./app/package.json)).version;

        rustcHost = stdenv.hostPlatform.rust.rustcTarget;

        # Repo tree without build outputs (fuwa-core is supplied separately as a sibling).
        appTreeFilter = path: type:
          let
            p = toString path;
            base = baseNameOf p;
          in
            base != "node_modules"
            && base != "build"
            && base != ".git"
            && base != "result"
            && base != "target"
            && !lib.hasSuffix ".nix~" p;

        appSrc = lib.cleanSourceWith {
          src = ./.;
          filter = appTreeFilter;
        };

        npmSrc = lib.cleanSourceWith {
          src = ./app;
          filter = appTreeFilter;
        };

        npmDeps = pkgs.fetchNpmDeps {
          src = npmSrc;
          npmRoot = ".";
          hash = "sha256-/RIhZhTcUud2nS+GjntKF4Mh2Qv0VSxhxuetceXz9dI=";
        };

        layoutSrc = pkgs.runCommand "fuwa-cards-layout-src" { } ''
          mkdir -p "$out/Fuwa-card" "$out/fuwa-core"
          cp -r ${appSrc}/* "$out/Fuwa-card/"
          cp -r ${fuwaLib.flakeSource}/* "$out/fuwa-core/"
        '';

        fuwa-syncd = fuwa-core.packages.${system}.fuwa-syncd;

        fuwa-cards = rustPlatform.buildRustPackage {
          pname = "fuwa-cards";
          inherit version;
          src = layoutSrc;

          cargoRoot = "Fuwa-card/app/src-tauri";
          cargoLock.lockFile = ./app/src-tauri/Cargo.lock;

          nativeBuildInputs = with pkgs; [
            nodejs_22
            npmHooks.npmConfigHook
            pkg-config
            installShellFiles
            makeWrapper
          ] ++ tauriDeps;

          buildInputs = with pkgs; [
            openssl
          ] ++ tauriDeps;

          inherit npmDeps;

          npmRoot = "Fuwa-card/app";
          npmPrefix = "Fuwa-card/app";

          cargoBuildFlags = [ "-p" "fuwa-cards" "--bin" "fuwa-cards" ];
          cargoInstallFlags = [ "--bin" "fuwa-cards" ];

          preBuild = ''
            cd Fuwa-card/app
            export npm_config_cache="$TMPDIR/.npm"
            npm run build
            cd src-tauri
            mkdir -p binaries
            install -Dm755 ${fuwa-syncd}/bin/fuwa-syncd "binaries/fuwa-syncd-${rustcHost}"
          '';

          # buildRustPackage runs cargo in cargoRoot after preBuild.
          doCheck = false;
          postInstall = ''
            mv $out/bin/fuwa-cards $out/bin/.fuwa-cards-unwrapped

            rm -f $out/bin/fuwa-syncd
            install -Dm755 ${fuwa-syncd}/bin/fuwa-syncd \
              $out/bin/fuwa-syncd-${rustcHost}

            # Launcher env for Wayland + NVIDIA WebKit (Tauri uses WebKitGTK).
            makeWrapper $out/bin/.fuwa-cards-unwrapped $out/bin/fuwa-cards \
              --set WEBKIT_DISABLE_DMABUF_RENDERER 1 \
              --prefix PATH : "$out/bin" \
              --prefix GSETTINGS_SCHEMA_DIR : "${pkgs.gsettings-desktop-schemas}/share/gsettings-schemas/${pkgs.gsettings-desktop-schemas.name}/glib-2.0/schemas" \
              --suffix XDG_DATA_DIRS : "${pkgs.gsettings-desktop-schemas}/share/gsettings-schemas/${pkgs.gsettings-desktop-schemas.name}:${pkgs.adwaita-icon-theme}/share:${pkgs.gtk3}/share"

            install -Dm644 ${./app/src-tauri/icons/128x128.png} \
              $out/share/icons/hicolor/128x128/apps/fuwa-cards.png
            install -Dm644 ${./app/src-tauri/icons/32x32.png} \
              $out/share/icons/hicolor/32x32/apps/fuwa-cards.png

            install -Dm644 /dev/stdin $out/share/applications/fuwa-cards.desktop <<EOF
            [Desktop Entry]
            Type=Application
            Name=Fuwa Cards
            Comment=A soft flashcard app
            Exec=fuwa-cards
            Icon=fuwa-cards
            Categories=Education;
            StartupWMClass=Fuwa Cards
            EOF
          '';

          meta = with lib; {
            description = "Local-first anime-styled flashcard app";
            homepage = "https://github.com/Novuchuu/Fuwa-card";
            license = licenses.mit;
            platforms = [ "x86_64-linux" ];
            mainProgram = "fuwa-cards";
          };
        };
      in {
        packages = {
          inherit fuwa-cards;
          default = fuwa-cards;
        };

        apps.default = {
          type = "app";
          program = "${fuwa-cards}/bin/fuwa-cards";
        };

        devShells.default = pkgs.mkShell {
          packages = with pkgs; [
            rustc
            cargo
            rustfmt
            clippy
            nodejs_22
            xvfb-run
          ] ++ tauriDeps;

          shellHook = ''
            if [ ! -d ../fuwa-core ]; then
              echo "hint: symlink or clone fuwa-core beside this repo (../fuwa-core)"
            fi
            echo "Fuwa Cards dev shell (Tauri Linux deps + Node + Rust)"
          '';
        };
      })
    // {
      overlays.default = final: prev: {
        fuwa-cards = self.packages.x86_64-linux.fuwa-cards;
      };

      nixosModules.default = { config, lib, pkgs, ... }: let
        cfg = config.programs.fuwa-cards;
      in {
        options.programs.fuwa-cards = {
          enable = lib.mkEnableOption "Fuwa Cards local-first flashcard app";
          package = lib.mkOption {
            type = lib.types.package;
            default = pkgs.fuwa-cards;
            description = "Fuwa Cards package (import the flake overlay or pass this flake's package).";
          };
          autostart = lib.mkEnableOption "Fuwa Cards at graphical session start";
        };
        config = lib.mkIf cfg.enable {
          environment.systemPackages = [ cfg.package ];
          systemd.user.services.fuwa-cards-autostart = lib.mkIf cfg.autostart {
            description = "Fuwa Cards";
            wantedBy = [ "graphical-session.target" ];
            serviceConfig = {
              ExecStart = lib.getExe cfg.package;
              Restart = "on-failure";
            };
          };
        };
      };

      homeManagerModules.default = { config, lib, pkgs, ... }: let
        cfg = config.programs.fuwa-cards;
      in {
        options.programs.fuwa-cards = {
          enable = lib.mkEnableOption "Fuwa Cards local-first flashcard app";
          package = lib.mkOption {
            type = lib.types.package;
            default = pkgs.fuwa-cards;
            description = "Fuwa Cards package (import the flake overlay or pass this flake's package).";
          };
          autostart = lib.mkEnableOption "Fuwa Cards when the graphical session starts";
        };
        config = lib.mkIf cfg.enable {
          home.packages = [ cfg.package ];
          xdg.autostart.entries = lib.mkIf cfg.autostart {
            fuwa-cards = {
              name = "Fuwa Cards";
              command = lib.getExe cfg.package;
              comment = "Local-first flashcard app";
            };
          };
        };
      };
    };
}