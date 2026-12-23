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

        fuwaLib = fuwa-core.lib.${system};
        tauriDeps = fuwaLib.tauriLinuxDeps pkgs;

        fuwa-cards = pkgs.callPackage ./nix/package.nix {
          fuwaCoreLib = fuwaLib;
          fuwa-syncd = fuwa-core.packages.${system}.fuwa-syncd;
        };
      in {
        packages = {
          inherit fuwa-cards;
          default = fuwa-cards;
        };

        checks = {
          default = fuwa-cards;
          embedded-frontend = import ./nix/check-embedded-frontend.nix {
            inherit pkgs fuwa-cards;
          };
          smoke = import ./nix/smoke.nix {
            inherit pkgs fuwa-cards;
          };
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
            cargo-tauri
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
        fuwa-cards =
          let
            system = final.stdenv.hostPlatform.system;
          in
          final.callPackage ./nix/package.nix {
            fuwaCoreLib = fuwa-core.lib.${system};
            fuwa-syncd = fuwa-core.packages.${system}.fuwa-syncd;
          };
      };

      nixosModules.default = { config, lib, pkgs, ... }: let
        cfg = config.programs.fuwa-cards;
      in {
        options.programs.fuwa-cards = {
          enable = lib.mkEnableOption "Fuwa Cards local-first flashcard app";
          package = lib.mkOption {
            type = lib.types.package;
            default = pkgs.fuwa-cards;
            defaultText = lib.literalExpression "pkgs.fuwa-cards";
            description = "Fuwa Cards package (import the flake overlay or pass this flake's package).";
          };
          openFirewall = lib.mkOption {
            type = lib.types.bool;
            default = true;
            description = ''
              Open TCP port 47325 (sync) and UDP port 47326 (device discovery) so paired
              devices can sync over Wi-Fi. The app refuses connections from outside the
              local network either way.
            '';
          };
          autostart = lib.mkEnableOption "Fuwa Cards at graphical session start";
        };
        config = lib.mkIf cfg.enable {
          environment.systemPackages = [ cfg.package ];
          networking.firewall = lib.mkIf cfg.openFirewall {
            allowedTCPPorts = [ 47325 ];
            allowedUDPPorts = [ 47326 ];
          };
          systemd.user.services.fuwa-cards-autostart = lib.mkIf cfg.autostart {
            description = "Fuwa Cards";
            wantedBy = [ "graphical-session.target" ];
            partOf = [ "graphical-session.target" ];
            serviceConfig = {
              ExecStart = lib.getExe cfg.package;
              Restart = "on-failure";
            };
          };
        };
      };

      homeManagerModules.default = { config, lib, pkgs, ... }: let
        cfg = config.programs.fuwa-cards;
        autostartDesktop =
          pkgs.makeDesktopItem {
            name = "fuwa-cards";
            desktopName = "Fuwa Cards";
            exec = lib.getExe cfg.package;
            terminal = false;
            comment = "Local-first flashcard app";
          };
      in {
        options.programs.fuwa-cards = {
          enable = lib.mkEnableOption "Fuwa Cards local-first flashcard app";
          package = lib.mkOption {
            type = lib.types.package;
            default = pkgs.fuwa-cards;
            defaultText = lib.literalExpression "pkgs.fuwa-cards";
            description = "Fuwa Cards package (import the flake overlay or pass this flake's package).";
          };
          autostart = lib.mkEnableOption "Fuwa Cards when the graphical session starts";
        };
        config = lib.mkIf cfg.enable {
          home.packages = [ cfg.package ] ++ lib.optionals cfg.autostart [ autostartDesktop ];
          xdg.autostart.enable = cfg.autostart;
          xdg.autostart.entries = lib.optionals cfg.autostart [
            "${autostartDesktop}/share/applications/fuwa-cards.desktop"
          ];
        };
      };
    };
}