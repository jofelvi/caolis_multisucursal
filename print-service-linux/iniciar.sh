#!/bin/bash
# iniciar.sh - Instala todo y arranca el servicio de impresion
# Doble clic o ejecutar: bash iniciar.sh
# A prueba de apagones: siempre limpia cola, resetea impresora y verifica config
set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR"

PRINTER_NAME="POS-58"

# ── Funcion para arrancar/parar CUPS (compatible systemd e init.d) ──
cups_cmd() {
  local action="$1"
  if command -v systemctl &> /dev/null; then
    sudo systemctl "$action" cups 2>/dev/null || true
  else
    sudo /etc/init.d/cups "$action" 2>/dev/null || sudo service cups "$action" 2>/dev/null || true
  fi
}

echo ""
echo "=================================================="
echo "  Arena Restobar - Servicio de Impresion (Linux)"
echo "=================================================="
echo ""

# ── 1. Node.js ──
if ! command -v node &> /dev/null; then
  echo "[1/8] Node.js no encontrado. Instalando..."
  sudo apt-get update -qq

  ARCH=$(uname -m)
  if [ "$ARCH" = "x86_64" ] || [ "$ARCH" = "aarch64" ]; then
    echo "  Arquitectura: $ARCH (64 bits)"
    if ! command -v curl &> /dev/null; then
      sudo apt-get install -y curl
    fi
    curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
    sudo apt-get install -y nodejs
  else
    echo "  Arquitectura: $ARCH (32 bits)"
    echo "  Instalando Node.js desde repos del sistema..."
    sudo apt-get install -y nodejs npm

    NODE_VER=$(node -v 2>/dev/null | sed 's/v//' | cut -d. -f1)
    if [ -n "$NODE_VER" ] && [ "$NODE_VER" -lt 14 ]; then
      echo "  Version muy vieja ($NODE_VER). Intentando con snap..."
      sudo apt-get install -y snapd
      sudo snap install node --classic --channel=18
    fi
  fi

  echo "  Node.js $(node -v) instalado ✓"
else
  echo "[1/8] Node.js $(node -v) ✓"
fi

if ! command -v npm &> /dev/null; then
  sudo apt-get install -y npm
fi
echo "  npm $(npm -v) ✓"

# ── 2. CUPS ──
if ! command -v lp &> /dev/null; then
  echo "[2/8] Instalando CUPS..."
  sudo apt-get update -qq
  sudo apt-get install -y cups cups-client cups-bsd
  echo "  CUPS instalado ✓"
else
  echo "[2/8] CUPS ya instalado ✓"
fi

# Habilitar al arranque
if command -v systemctl &> /dev/null; then
  sudo systemctl enable cups 2>/dev/null || true
else
  sudo update-rc.d cups defaults 2>/dev/null || true
fi

# Agregar usuario a grupos de impresion
sudo usermod -aG lpadmin "$USER" 2>/dev/null || true
sudo usermod -aG lp "$USER" 2>/dev/null || true

# ── 3. Limpiar cola de impresion (a prueba de apagones) ──
echo "[3/8] Limpiando cola de impresion..."
cups_cmd stop
sudo rm -rf /var/spool/cups/* 2>/dev/null || true
sudo rm -rf /var/cache/cups/* 2>/dev/null || true
cups_cmd start
sleep 2
cancel -a 2>/dev/null || true
echo "  Cola limpia ✓"

# ── 4. Modulo USB ──
echo "[4/8] Verificando modulo USB..."
if ! lsmod | grep -q usblp; then
  sudo modprobe usblp 2>/dev/null || true
  echo "  Modulo usblp cargado"
else
  echo "  Modulo usblp activo ✓"
fi

# ── 5. Reglas udev ──
UDEV_RULE="/etc/udev/rules.d/99-thermal-printer.rules"
if [ ! -f "$UDEV_RULE" ]; then
  echo "[5/8] Configurando permisos USB..."
  sudo tee "$UDEV_RULE" > /dev/null << 'UDEV'
SUBSYSTEM=="usb", ATTR{idVendor}=="0416", ATTR{idProduct}=="5011", MODE="0666", SYMLINK+="thermal-printer"
SUBSYSTEM=="usb", ATTR{idVendor}=="0483", ATTR{idProduct}=="5743", MODE="0666"
KERNEL=="lp[0-9]*", SUBSYSTEM=="usbmisc", MODE="0666", GROUP="lp"
UDEV
  sudo udevadm control --reload-rules 2>/dev/null || true
  sudo udevadm trigger 2>/dev/null || true
  echo "  Reglas udev creadas ✓"
else
  echo "[5/8] Reglas udev ya configuradas ✓"
fi

# ── 6. Detectar y configurar impresora (SIEMPRE verifica) ──
echo "[6/8] Configurando impresora..."

# Detectar URI USB de la impresora
USB_URI=""
for i in 1 2 3 4 5; do
  USB_URI=$(sudo lpinfo -v 2>/dev/null | grep "usb://" | head -1 | awk '{print $2}')
  if [ -n "$USB_URI" ]; then
    break
  fi
  echo "  Esperando impresora USB... ($i/5)"
  sleep 2
done

if [ -n "$USB_URI" ]; then
  echo "  USB detectado: $USB_URI"

  # Eliminar colas anteriores que puedan estar corruptas
  sudo lpadmin -x "$PRINTER_NAME" 2>/dev/null || true
  sudo lpadmin -x Termicaok 2>/dev/null || true

  # Crear cola limpia en modo raw
  sudo lpadmin -p "$PRINTER_NAME" -E -v "$USB_URI" -m raw 2>/dev/null
  sudo cupsenable "$PRINTER_NAME" 2>/dev/null || true
  sudo cupsaccept "$PRINTER_NAME" 2>/dev/null || true
  sudo lpadmin -d "$PRINTER_NAME" 2>/dev/null || true
  echo "  $PRINTER_NAME configurada como raw ✓"

  # Resetear impresora con comando ESC/POS init (limpia buffer de basura)
  echo "  Reseteando impresora..."
  printf '\x1b\x40' | lp -d "$PRINTER_NAME" -o raw 2>/dev/null || true
  sleep 1
  echo "  Impresora reseteada ✓"

elif [ -e /dev/usb/lp0 ]; then
  echo "  Usando /dev/usb/lp0..."
  sudo chmod 666 /dev/usb/lp0
  sudo lpadmin -x "$PRINTER_NAME" 2>/dev/null || true
  sudo lpadmin -p "$PRINTER_NAME" -E -v "file:///dev/usb/lp0" -m raw 2>/dev/null
  sudo cupsenable "$PRINTER_NAME" 2>/dev/null || true
  sudo cupsaccept "$PRINTER_NAME" 2>/dev/null || true
  sudo lpadmin -d "$PRINTER_NAME" 2>/dev/null || true
  printf '\x1b\x40' | lp -d "$PRINTER_NAME" -o raw 2>/dev/null || true
  echo "  $PRINTER_NAME configurada via /dev/usb/lp0 ✓"

else
  echo ""
  echo "  ⚠ No se detecto impresora USB."
  echo "  Conecta la impresora y vuelve a ejecutar."
  echo ""
  read -p "  ¿Continuar sin impresora? (s/n): " CONTINUE
  if [ "$CONTINUE" != "s" ] && [ "$CONTINUE" != "S" ]; then
    exit 0
  fi
fi

# Generar .env si no existe
if [ ! -f .env ] || ! grep -q "RECEIPT_PRINTER" .env 2>/dev/null; then
  cat > .env << EOF
RECEIPT_PRINTER=$PRINTER_NAME
KITCHEN_PRINTER=$PRINTER_NAME
BAR_PRINTER=$PRINTER_NAME
PIZZA_PRINTER=$PRINTER_NAME
PORT=6441
EOF
  echo "  .env generado ✓"
fi

# ── 7. Dependencias Node.js ──
echo "[7/8] Dependencias Node.js..."
if [ ! -d node_modules ]; then
  npm install --production 2>&1 | tail -3
  echo "  Instaladas ✓"
else
  echo "  Ya instaladas ✓"
fi

# ── 8. Compilar ──
if [ ! -f dist/index.js ]; then
  echo "[8/8] Compilando TypeScript..."
  npx tsc 2>&1
  echo "  Compilado ✓"
else
  echo "[8/8] Ya compilado ✓"
fi

echo ""
echo "=================================================="
echo "  Iniciando servicio de impresion..."
echo "=================================================="
echo ""

# Iniciar el servicio
node dist/index.js
