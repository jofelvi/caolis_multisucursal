#!/bin/bash
# setup.sh - Configura CUPS y la impresora termica POS-58 en Ubuntu
set -e

echo "=== Arena Restobar Print Service - Setup Linux ==="
echo ""

# 1. Instalar CUPS si no esta instalado
if ! command -v lp &> /dev/null; then
  echo "[1/4] Instalando CUPS..."
  sudo apt-get update
  sudo apt-get install -y cups
else
  echo "[1/4] CUPS ya esta instalado ✓"
fi

# 2. Agregar usuario al grupo lpadmin para administrar impresoras
echo "[2/4] Agregando usuario al grupo lpadmin..."
sudo usermod -aG lpadmin "$USER"

# 3. Habilitar CUPS
echo "[3/4] Habilitando servicio CUPS..."
sudo systemctl enable cups
sudo systemctl start cups

# 4. Instrucciones para configurar la impresora
echo ""
echo "[4/4] Configurar la impresora POS-58:"
echo ""
echo "  Opcion A - Interfaz web CUPS:"
echo "    Abrir http://localhost:631 en el navegador"
echo "    Ir a Administration > Add Printer"
echo "    Seleccionar la USB y configurar como 'Raw'"
echo ""
echo "  Opcion B - Linea de comandos:"
echo "    # Listar dispositivos USB conectados:"
echo "    sudo lpinfo -v | grep usb"
echo ""
echo "    # Agregar impresora (ajustar la URI USB segun lo que aparezca):"
echo "    sudo lpadmin -p POS-58 -E -v usb://Unknown/Printer -m raw"
echo "    sudo lpadmin -d POS-58  # Establecer como predeterminada"
echo ""
echo "    # Verificar:"
echo "    lpstat -p"
echo ""
echo "  Opcion C - Puerto serial (si la impresora usa /dev/usb/lp0):"
echo "    sudo chmod 666 /dev/usb/lp0"
echo "    sudo lpadmin -p POS-58 -E -v file:///dev/usb/lp0 -m raw"
echo ""
echo "=== Setup completo ==="
echo "Ejecutar: npm run dev"
