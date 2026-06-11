#!/bin/bash
# test-print.sh - Prueba de impresion rapida
PRINTER=${1:-POS-58}

echo "Probando impresion en: $PRINTER"

# Enviar un texto simple via CUPS
echo -e "\n\n  Arena Restobar\n  Prueba de impresion\n  $(date)\n\n\n\n" | lp -d "$PRINTER" -o raw

echo "Enviado. Verificar la impresora."
