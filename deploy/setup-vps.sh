#!/bin/bash
# setup-vps.sh — Configurar Caolis POS en el VPS
# Ejecutar como root en 147.93.183.76

set -e

echo "=== Caolis POS — Setup VPS ==="

# 1. Crear directorios
mkdir -p /var/www/caolis-api/uploads
mkdir -p /var/www/caolis-web-env
mkdir -p /var/www/caolis-web-repo.git

# 2. Init bare repo para el deploy del frontend
cd /var/www/caolis-web-repo.git
git init --bare

# 3. Hook post-receive para el frontend
cat > /var/www/caolis-web-repo.git/hooks/post-receive << 'HOOK'
#!/bin/bash
set -e
DEPLOY_DIR="/var/www/caolis-web"
ENV_FILE="/var/www/caolis-web-env/.env.production"
LOG="/var/log/caolis-web-deploy.log"

exec >> "$LOG" 2>&1
echo "[$(date '+%Y-%m-%d %H:%M:%S')] === deploy $(git rev-parse HEAD) ==="

git --work-tree="$DEPLOY_DIR" --git-dir="/var/www/caolis-web-repo.git" checkout -f main
cd "$DEPLOY_DIR"

echo "[$(date '+%Y-%m-%d %H:%M:%S')] copy .env.production"
cp "$ENV_FILE" .env.production

echo "[$(date '+%Y-%m-%d %H:%M:%S')] pnpm install"
pnpm install --frozen-lockfile --prefer-offline

echo "[$(date '+%Y-%m-%d %H:%M:%S')] pnpm build"
rm -rf .next/cache
pnpm build

echo "[$(date '+%Y-%m-%d %H:%M:%S')] sync static"
cp -r .next/static .next/standalone/.next/static
cp -r public .next/standalone/public
cp .env.production .next/standalone/.env.production

echo "[$(date '+%Y-%m-%d %H:%M:%S')] restart pm2 caolis-web"
PORT=3012 pm2 reload caolis-web --update-env || \
  PORT=3012 pm2 start .next/standalone/server.js --name caolis-web
pm2 save

echo "[$(date '+%Y-%m-%d %H:%M:%S')] === deploy ok $(git rev-parse HEAD) ==="
HOOK

chmod +x /var/www/caolis-web-repo.git/hooks/post-receive

# 4. Crear directorio de trabajo del frontend
mkdir -p /var/www/caolis-web

# 5. Nginx configs
cp /var/www/caolis-api/deploy/nginx-caolis-api.conf /etc/nginx/sites-available/caolis-api.odincodex.com
cp /var/www/caolis-api/deploy/nginx-caolis-web.conf /etc/nginx/sites-available/app.caolis.odincodex.com
ln -sf /etc/nginx/sites-available/caolis-api.odincodex.com /etc/nginx/sites-enabled/
ln -sf /etc/nginx/sites-available/app.caolis.odincodex.com /etc/nginx/sites-enabled/

nginx -t && systemctl reload nginx
echo "Nginx recargado"

# 6. SSL con certbot
certbot --nginx -d caolis-api.odincodex.com --non-interactive --agree-tos --email jofelvi4@gmail.com
certbot --nginx -d app.caolis.odincodex.com --non-interactive --agree-tos --email jofelvi4@gmail.com

echo ""
echo "=== Setup completado ==="
echo "  API:     https://caolis-api.odincodex.com"
echo "  Web POS: https://app.caolis.odincodex.com"
echo ""
echo "Próximos pasos:"
echo "  1. Crear /var/www/caolis-web-env/.env.production con las vars de entorno"
echo "  2. Deployar la API: ver CLAUDE.md deploy workflow"
echo "  3. Agregar remote vps-caolis en tu PC local:"
echo "     git remote add vps-caolis ssh://root@147.93.183.76/var/www/caolis-web-repo.git"
echo "  4. Correr migración: node scripts/migration/migrate-arena-to-caolis.mjs"
