# Arena Print Service

Servicio local de impresión térmica POS-58 para Arena Restobar. Escucha la cola de NestJS (`/api/print-queue`) vía WebSocket + polling, arma los comandos ESC/POS y los envía a la impresora.

**Soporta Windows y Linux.** La detección del OS es en runtime.

---

## Arranque rápido (one-click)

### Windows
1. Doble-click en `scripts/start.bat` → instala deps la primera vez y arranca.
2. Elige el modo de estación en el menú interactivo (1 = cocina + barra).

### Linux / Ubuntu
```bash
cd print-service
bash scripts/start.sh
```

La primera vez instala deps y pide permisos para `/dev/usb/lp*` si hace falta.

---

## Instalar como servicio (auto-arranque al boot/login)

### Windows (Tarea Programada)
1. Clic derecho sobre `scripts/install-service-windows.bat` → **Ejecutar como administrador**.
2. Elige el modo de estación.
3. El servicio arrancará automáticamente al iniciar sesión.

Para iniciarlo ahora sin reiniciar: `schtasks /Run /TN "ArenaPrintService"`
Para desinstalar: `schtasks /Delete /TN "ArenaPrintService" /F`

### Linux (systemd)
```bash
sudo bash scripts/install-service-linux.sh
```
Elige el modo y listo. Comandos útiles:
```bash
sudo systemctl status arena-print     # Ver estado
sudo systemctl restart arena-print    # Reiniciar
sudo journalctl -u arena-print -f     # Logs en vivo
```

---

## Configuración

Editar `.env` (copiar desde `.env.example`):

| Variable | Ejemplo | Descripción |
|---|---|---|
| `API_URL` | `https://arena-api.odincodex.com` | Backend NestJS |
| `PORT` | `6441` | Puerto local |
| `STATION_MODE` | `both` | Modo default (evita el menú interactivo) |
| `RECEIPT_PRINTER` | `auto` o `POS-58` o `/dev/usb/lp0` | Impresora de facturas |
| `KITCHEN_PRINTER` | `auto` / nombre concreto | Comandas de cocina |
| `BAR_PRINTER` | `auto` / nombre concreto | Comandas de barra |

### Auto-detección de impresora

Con valor `auto` (default), el servicio detecta la impresora al arrancar:
- **Linux**: primer `/dev/usb/lp*` disponible
- **Windows**: primera impresora cuyo nombre contenga `POS-58`, `POS`, `Roccia` o `RC-58`; si no hay match, usa la primera de la lista

Logs al arrancar:
```
[Autodetect] Factura: → /dev/usb/lp0
[Autodetect] Cocina:  → /dev/usb/lp0
[Autodetect] Barra:   → /dev/usb/lp0
```

Así el mismo `.env` sirve para Windows y Linux sin cambios, y al mover el equipo de una máquina a otra no hace falta reconfigurar. Para override manual, pon el nombre concreto en `RECEIPT_PRINTER=` etc.

---

## Arquitectura

```
[Mobile / Web POS]
       │  POST /api/print-queue { type, payload }
       ▼
[ NestJS (VPS) ] ──► MongoDB (colección print_queue)
       │
       │  WebSocket emite 'print:new-job' en namespace /print
       ▼
[ Print Service local ]
       │  • Abstracción multi-OS (windowsPrinter | linuxPrinter)
       │  • Raw bytes ESC/POS
       ▼
[ POS-58 USB ]
       │
       └─► PATCH /api/print-queue/:id/status  (processing|done|failed)
```

- **WebSocket:** push instantáneo al llegar un job.
- **Polling:** cada 10s consulta `/api/print-queue/pending` como red de seguridad si el WS se cae.
- **Deduplicación:** set in-memory `inFlight` evita procesar el mismo job dos veces.

---

## Endpoints del servicio (127.0.0.1:6441)

| Endpoint | Método | Descripción |
|---|---|---|
| `/status` | GET | Health check + modo de estación + impresoras configuradas |
| `/printers` | GET | Lista impresoras del SO (Windows: `Get-Printer`; Linux: CUPS + `/dev/usb/lp*`) |
| `/print` | POST | Imprime factura en `RECEIPT_PRINTER` |
| `/print-comanda` | POST | Divide items por estación y envía a cocina/barra |
| `/print-precuenta` | POST | Imprime precuenta en `RECEIPT_PRINTER` |

El POS (mobile/web) **no llama estos endpoints directamente**. Encola en NestJS y el listener interno del print-service los invoca.

---

## Modos de estación

| Modo | Qué imprime |
|---|---|
| `both` | Cocina + Barra (todo en un equipo) |
| `kitchen` | Solo cocina |
| `bar` | Barra completa |
| `bar-1` | Barra arriba: items de mesas + batidos/jugos |
| `bar-2` | Barra abajo: items de zonas (sin batidos/jugos) |
| `kitchen+1` | Cocina + Barra 1 (equipo principal) |

Se puede cambiar:
- Interactivo al arrancar (`start.bat`/`start.sh` sin argumentos)
- Por argumento: `start.bat --kitchen`, `./start.sh --bar-1`
- Por variable: `STATION_MODE=kitchen`

---

## Linux: permisos USB

Para escribir a `/dev/usb/lp0` sin ser root:
```bash
sudo usermod -aG lp $USER
newgrp lp  # o logout/login
```

---

## Troubleshooting

| Problema | Solución |
|---|---|
| `[Queue] WebSocket error: ...` | Verifica `API_URL` en `.env`. El polling sigue funcionando como fallback. |
| `Print failed: Cannot open printer` (Windows) | Nombre en `.env` no coincide. Ejecuta `scripts/diagnose.ps1`. |
| `No se pudo escribir en /dev/usb/lp0` (Linux) | Falta grupo `lp` — `sudo usermod -aG lp $USER`. |
| Nada se imprime pero WS conecta | Ver logs del servicio: `sudo journalctl -u arena-print -f`. Confirma que el mobile/web esté encolando en `/api/print-queue`. |
