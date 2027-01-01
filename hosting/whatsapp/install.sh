#!/usr/bin/env bash
# Sets up the WhatsApp service of masdarpos.online on an empty Ubuntu server.
# Run as root; running it again is safe and keeps the key and the linked phone.
set -euo pipefail
domain=${1:-wa.masdarpos.online}
source=${MASDAR_WA_SOURCE:-https://raw.githubusercontent.com/nabeel421est/masdarpos-delvry/cpanel-build/whatsapp}
node_version=v22.24.0
dir=/opt/masdar-whatsapp
data=/var/lib/masdar-whatsapp
env_file=/etc/masdar-whatsapp.env

[ "$(id -u)" = 0 ] || { echo "Run this as root."; exit 1; }
[[ $domain =~ ^[a-z0-9.-]+$ ]] || { echo "Bad domain name."; exit 1; }
case $(uname -m) in x86_64) arch=x64 ;; aarch64) arch=arm64 ;; *) echo "Unsupported processor."; exit 1 ;; esac

echo "[1/5] System packages"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq ca-certificates curl xz-utils openssl caddy unattended-upgrades > /dev/null

echo "[2/5] Node.js"
if [ "$("$dir/node/bin/node" -v 2> /dev/null || true)" != "$node_version" ]; then
  tmp=$(mktemp -d)
  file=node-$node_version-linux-$arch.tar.xz
  curl -fsSL --retry 3 "https://nodejs.org/dist/$node_version/$file" -o "$tmp/$file"
  curl -fsSL --retry 3 "https://nodejs.org/dist/$node_version/SHASUMS256.txt" -o "$tmp/sums"
  (cd "$tmp" && grep " $file\$" sums | sha256sum -c --status) || { echo "Node.js download is damaged."; exit 1; }
  mkdir -p "$dir/node"
  tar -xJf "$tmp/$file" -C "$dir/node" --strip-components=1
  rm -rf "$tmp"
fi

echo "[3/5] WhatsApp service"
id masdar-wa > /dev/null 2>&1 || useradd --system --home-dir "$data" --shell /usr/sbin/nologin masdar-wa
install -d -m 700 -o masdar-wa -g masdar-wa "$data"
if [ ! -s "$env_file" ]; then
  (umask 077; echo "WHATSAPP_SERVICE_API_KEY=$(openssl rand -hex 32)" > "$env_file")
fi
curl -fsSL --retry 3 "$source/update.sh" -o "$dir/update.sh.new"
chmod 755 "$dir/update.sh.new" && mv "$dir/update.sh.new" "$dir/update.sh"

cat > /etc/systemd/system/masdar-whatsapp.service <<UNIT
[Unit]
Description=Masdar WhatsApp service
After=network-online.target
Wants=network-online.target
StartLimitIntervalSec=0

[Service]
User=masdar-wa
WorkingDirectory=$data
EnvironmentFile=$env_file
Environment=NODE_ENV=production PORT=8085 WHATSAPP_AUTH_DIR=$data/auth
ExecStart=$dir/node/bin/node --max-old-space-size=512 $dir/whatsapp.cjs
Restart=always
RestartSec=5
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
ReadWritePaths=$data

[Install]
WantedBy=multi-user.target
UNIT
cat > /etc/systemd/system/masdar-whatsapp-update.service <<UNIT
[Unit]
Description=Update the Masdar WhatsApp service
After=network-online.target

[Service]
Type=oneshot
Environment=MASDAR_WA_SOURCE=$source
ExecStart=$dir/update.sh
UNIT
cat > /etc/systemd/system/masdar-whatsapp-update.timer <<UNIT
[Unit]
Description=Look for updates of the Masdar WhatsApp service

[Timer]
OnBootSec=2min
OnUnitActiveSec=10min

[Install]
WantedBy=timers.target
UNIT
systemctl daemon-reload
systemctl enable -q masdar-whatsapp
rm -f "$dir/.failed"
MASDAR_WA_SOURCE=$source "$dir/update.sh"
systemctl restart masdar-whatsapp
systemctl enable -q --now masdar-whatsapp-update.timer

echo "[4/5] Secure address https://$domain"
cat > /etc/caddy/Caddyfile <<CADDY
$domain {
	request_body {
		max_size 25MB
	}
	reverse_proxy 127.0.0.1:8085
}
CADDY
systemctl enable -q caddy
systemctl restart caddy

echo "[5/5] Check"
for _ in $(seq 20); do curl -fsS -m 3 http://127.0.0.1:8085/ping > /dev/null 2>&1 && break; sleep 1; done
curl -fsS -m 3 http://127.0.0.1:8085/ping > /dev/null || { echo "The service did not start:"; journalctl -u masdar-whatsapp -n 20 --no-pager; exit 1; }
ready=no
for _ in $(seq 30); do curl -fsS -m 5 "https://$domain/ping" > /dev/null 2>&1 && { ready=yes; break; }; sleep 2; done

echo
if [ "$ready" = yes ]; then echo "DONE: https://$domain works."
else echo "The service runs, but https://$domain does not answer yet. Check that the domain points to this server."; fi
echo
echo "Copy this key into cPanel (variable WHATSAPP_SERVICE_API_KEY). Do not send it to anyone:"
sed 's/^WHATSAPP_SERVICE_API_KEY=//' "$env_file"
