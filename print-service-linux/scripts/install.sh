#!/bin/bash
# install.sh - Instala dependencias y compila el servicio
set -e

echo "=== Instalando print-service-linux ==="

# Instalar dependencias Node.js
npm install

# Compilar TypeScript
npm run build

echo ""
echo "✓ Instalacion completa"
echo ""
echo "Comandos:"
echo "  npm run dev    # Desarrollo (con hot reload)"
echo "  npm run start  # Produccion"
echo "  npm run setup  # Configurar impresora CUPS"
