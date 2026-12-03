#!/usr/bin/env bash
set -euo pipefail

# Bootstrap script for 24/7 n8n + Caddy HTTPS on an Oracle Cloud Always Free Ubuntu VM.
# Usage:
#   bash deploy/cloud/setup-oracle-vm.sh                # uses <PUBLIC_IP>.sslip.io
#   bash deploy/cloud/setup-oracle-vm.sh n8n.yourdomain # uses custom domain

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
CLOUD_ENV="$SCRIPT_DIR/.env"

echo "=== [1/6] Adding 2GB swap if missing (safe for 1GB Micro VMs) ==="
if [ ! -f /swapfile ] && [ "$(swapon --show | wc -l)" -eq 0 ]; then
  sudo fallocate -l 2G /swapfile
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile
  sudo swapon /swapfile
  echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
fi

echo "=== [2/6] Installing Docker & Docker Compose if missing ==="
if ! command -v docker >/dev/null 2>&1; then
  curl -fsSL https://get.docker.com | sudo sh
  sudo usermod -aG docker "$USER"
fi

echo "=== [3/6] Opening OS firewall ports 80 and 443 (Oracle Ubuntu iptables) ==="
if command -v iptables >/dev/null 2>&1; then
  sudo iptables -C INPUT -p tcp --dport 80 -j ACCEPT 2>/dev/null || sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
  sudo iptables -C INPUT -p tcp --dport 443 -j ACCEPT 2>/dev/null || sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
  if command -v netfilter-persistent >/dev/null 2>&1; then
    sudo netfilter-persistent save || true
  fi
fi

echo "=== [4/6] Configuring domain & encryption key ==="
if [ -n "${1:-}" ]; then
  N8N_DOMAIN="$1"
else
  PUBLIC_IP="$(curl -fsSL https://checkip.amazonaws.com | tr -d '[:space:]')"
  N8N_DOMAIN="${PUBLIC_IP}.sslip.io"
fi

if [ ! -f "$CLOUD_ENV" ]; then
  ENC_KEY="$(openssl rand -hex 32)"
  cat > "$CLOUD_ENV" <<EOF
N8N_DOMAIN=${N8N_DOMAIN}
GENERIC_TIMEZONE=Asia/Kolkata
TZ=Asia/Kolkata
N8N_ENCRYPTION_KEY=${ENC_KEY}
EOF
  echo "Created $CLOUD_ENV for https://${N8N_DOMAIN}"
else
  echo "Using existing $CLOUD_ENV"
fi

echo "=== [5/6] Starting Caddy + n8n containers ==="
cd "$SCRIPT_DIR"
sudo docker compose --env-file "$CLOUD_ENV" -f docker-compose.cloud.yml up -d

echo "Waiting for n8n container to finish migrations..."
for i in $(seq 1 40); do
  if sudo docker exec n8n-cv-tailor-cloud wget -qO- http://127.0.0.1:5678/healthz >/dev/null 2>&1; then
    break
  fi
  sleep 3
done

echo "=== [6/6] Importing both CV workflows into cloud n8n ==="
sudo docker cp "$REPO_ROOT/workflows/cv-tailor-workflow.json" n8n-cv-tailor-cloud:/tmp/cv-tailor-workflow.json
sudo docker cp "$REPO_ROOT/workflows/remote-job-search-workflow.json" n8n-cv-tailor-cloud:/tmp/remote-job-search-workflow.json
sudo docker exec n8n-cv-tailor-cloud n8n import:workflow --input=/tmp/cv-tailor-workflow.json
sudo docker exec n8n-cv-tailor-cloud n8n import:workflow --input=/tmp/remote-job-search-workflow.json

echo ""
echo "======================================================================"
echo "n8n is launching at: https://${N8N_DOMAIN}"
echo ""
echo "Add this Authorized Redirect URI in Google Cloud Console:"
echo "  https://${N8N_DOMAIN}/rest/oauth2-credential/callback"
echo "======================================================================"
