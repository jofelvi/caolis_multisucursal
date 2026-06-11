# Arena Restobar — Versiones de la app

Descarga siempre la última versión: **https://app.arenarestobar.com/arena-restobar.apk**

PWA web (no requiere instalar): **https://app.arenarestobar.com/app/**

---

## 2026-05-01 23:35 — Backend: cortesías persisten correctamente

**Fix de auditoría — el monto de cortesías ya queda registrado en la orden**

- Cuando el cajero aplica cortesía a un item con PIN admin, ahora se
  persiste el `noChargeAmount` en la orden. Antes la app calculaba el
  total correcto pero el campo desglosado no se guardaba en MongoDB,
  lo que dificultaba reportar cuánto se regaló por noche.
- Auditoría completa verificada end-to-end: cada acción (agregar item,
  enviar a estación, entregar, cancelar, cortesía) genera un evento
  inmutable en `orderItemEvents` con quién lo hizo, qué rol tenía,
  cuándo fue, y si requirió validación de PIN.
- La comisión del mesonero **no baja** cuando un item se da de cortesía
  (se calcula sobre el subtotal completo, no sobre el cobro), tal como
  acordamos.

---

## 2026-05-01 19:34 — Pantallas de Cocina y Barra

**Confirmación de entrega de productos por cocina y barra**

- Nuevos roles **Cocina** y **Barra** con su propia pantalla dedicada.
  Al loguearse con esos roles, la app abre directo en la lista de items
  pendientes para esa estación.
- Cada item se puede marcar individualmente con `Listo 1`, parcialmente
  con `Listo N`, o se puede usar el botón grande **Listo todo** por
  orden para marcar todos los items de la estación de una vez.
- Tiempo real: cuando un mesonero agrega un producto a una orden, aparece
  al instante en la pantalla de cocina/barra correspondiente. Cuando
  cocina marca un item como entregado, desaparece de su pantalla.
- Las órdenes con más de 15 minutos sin entregar se muestran con borde
  rojo (urgente).
- Cada acción queda registrada con quién la hizo, a qué hora y qué tipo
  fue, para reportes de auditoría futuros.

---

## 2026-05-01 18:59 — Hotfix urgente

**Arreglar error "items.0.name should not be empty" al agregar productos**

- Resuelto el error 400 que aparecía al presionar "Agregar Productos" en
  una orden existente. El error lo introdujo la versión anterior (17:36) al
  arreglar el bug de items perdidos.
- Causa: la app leía los items existentes del backend pero usaba un nombre
  de campo distinto al que devuelve el backend, dejando el nombre del
  producto vacío al guardar.
- Si tenés la versión de las 17:36 instalada, **actualizá ya** o usá la PWA.

---

## 2026-05-01 17:36

**Fix crítico — items perdidos en órdenes de mesa/zona**

- Resuelto el bug por el cual al agregar productos a una orden ya existente,
  los productos agregados anteriormente podían desaparecer si el mesonero
  entraba/salía/volvía a entrar varias veces a la misma orden.
- Causa: la pantalla "Agregar items" usaba la lista de items del momento
  en que se abrió, no del estado actual del backend. Ahora siempre lee
  la versión real antes de guardar.
- Reproducido y restaurado en Mesa 16 de Abbi (3 ítems perdidos: Promo
  Contigo, extra de anchoa, Café instantáneo).

---
