# Guia de Despliegue - Caolis (VPS)

## Informacion del Proyecto

- **Nombre**: Caolis / OdinSystem
- **Framework**: Next.js 15.3.2
- **Dominio**: caolis.shop
- **Puerto**: 4040
- **Servidor**: 72.60.167.146

---

## Paso 1: Configurar DNS en Cloudflare

1. Ir a Cloudflare y agregar el dominio `caolis.shop`
2. Crear registro A:
   - **Tipo**: A
   - **Nombre**: @ (o caolis.shop)
   - **Contenido**: 72.60.167.146
   - **Proxy**: DNS only (nube gris) - IMPORTANTE para SSL

3. Opcional - www:
   - **Tipo**: CNAME
   - **Nombre**: www
   - **Contenido**: caolis.shop

---

## Paso 2: Subir codigo al servidor

```bash
# Desde WSL - Sincronizar proyecto
rsync -avz --progress \
  --exclude 'node_modules' \
  --exclude '.git' \
  --exclude '.next' \
  --exclude '.vercel' \
  /mnt/c/Users/jofel/RepositoriosPersonales/calolisPos-odinSyst/ \
  root@72.60.167.146:/root/caolis/
```

---

## Paso 3: Instalar dependencias y build en servidor

```bash
ssh root@72.60.167.146 "export NVM_DIR=\"\$HOME/.nvm\" && \
  [ -s \"\$NVM_DIR/nvm.sh\" ] && . \"\$NVM_DIR/nvm.sh\" && \
  cd /root/caolis && \
  pnpm install && \
  cp .env.production .env && \
  pnpm build"
```

---

## Paso 4: Configurar Nginx

```bash
# Copiar configuracion Nginx
ssh root@72.60.167.146 "cp /root/caolis/nginx-caolis.conf /etc/nginx/sites-available/caolis"

# Activar sitio (sin SSL primero - comentar lineas SSL)
ssh root@72.60.167.146 "ln -sf /etc/nginx/sites-available/caolis /etc/nginx/sites-enabled/"

# Probar configuracion
ssh root@72.60.167.146 "nginx -t"

# Recargar Nginx
ssh root@72.60.167.146 "systemctl reload nginx"
```

**NOTA**: Antes de obtener SSL, editar `/etc/nginx/sites-available/caolis` y comentar las lineas SSL temporalmente.

---

## Paso 5: Obtener certificado SSL

```bash
ssh root@72.60.167.146 "certbot --nginx -d caolis.shop -d www.caolis.shop"
```

Si falla con www, solo usar:
```bash
ssh root@72.60.167.146 "certbot --nginx -d caolis.shop"
```

---

## Paso 6: Iniciar con PM2

```bash
ssh root@72.60.167.146 "export NVM_DIR=\"\$HOME/.nvm\" && \
  [ -s \"\$NVM_DIR/nvm.sh\" ] && . \"\$NVM_DIR/nvm.sh\" && \
  cd /root/caolis && \
  pm2 start ecosystem.config.js && \
  pm2 save"
```

---

## Comandos utiles

### Ver estado
```bash
ssh root@72.60.167.146 "pm2 status"
```

### Ver logs
```bash
ssh root@72.60.167.146 "pm2 logs caolis --lines 100"
```

### Reiniciar
```bash
ssh root@72.60.167.146 "pm2 restart caolis"
```

### Deploy rapido (actualizar codigo)
```bash
# Sincronizar + Build + Restart
rsync -avz --progress \
  --exclude 'node_modules' \
  --exclude '.git' \
  --exclude '.next' \
  --exclude '.vercel' \
  /mnt/c/Users/jofel/RepositoriosPersonales/calolisPos-odinSyst/ \
  root@72.60.167.146:/root/caolis/ && \
ssh root@72.60.167.146 "export NVM_DIR=\"\$HOME/.nvm\" && \
  [ -s \"\$NVM_DIR/nvm.sh\" ] && . \"\$NVM_DIR/nvm.sh\" && \
  cd /root/caolis && \
  pnpm build && \
  pm2 restart caolis"
```

---

## URLs

- **Produccion**: https://caolis.shop
- **Servidor**: 72.60.167.146
- **Puerto interno**: 4040

---

## Archivos de configuracion

| Archivo | Ubicacion en servidor |
|---------|----------------------|
| Codigo | `/root/caolis/` |
| Nginx | `/etc/nginx/sites-available/caolis` |
| PM2 | `/root/caolis/ecosystem.config.js` |
| SSL | `/etc/letsencrypt/live/caolis.shop/` |
| Env | `/root/caolis/.env` |

---

**Ultima actualizacion**: 2025-12-04
