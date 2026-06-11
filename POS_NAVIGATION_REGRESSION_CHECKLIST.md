# POS Navigation Regression Checklist

Use this checklist before deploying changes that touch:
- `Sidebar` / app navigation
- POS pages (`order`, `payment`, `receipt`)
- form subscriptions (`watch`, `useWatch`) or global listeners

## Environment
- Run in local dev (`npm run dev`) and in production build (`npm run build && npm start`) when possible.
- Test on desktop width and mobile width (sidebar overlay mode).

## Core navigation stability
- From `order` route, click 5 different sidebar entries in a row; every click changes URL and view.
- Repeat from `payment` route.
- Repeat from `receipt` route.
- Confirm no hard reload occurs (no full app flash/state reset caused by browser reload).

## State preservation
- In `order`, edit multiple fields/items.
- Navigate away via sidebar, then browser Back.
- Confirm form state is preserved as expected for the current flow.

## Interaction edge cases
- Ctrl/Cmd+click on sidebar items opens a new tab.
- Middle-click opens a new tab.
- Regular click keeps single-tab soft navigation behavior.
- Mobile overlay closes correctly and does not block next click target.

## Performance guardrails
- While typing in `order`, navigation via sidebar remains responsive.
- No noisy console warnings from `SafeNavAnchor` in normal flow.
- If warning appears (`navigation appears stuck`), capture:
  - current route
  - target route
  - user action right before click
  - whether dropdown/modal/overlay was open

## POS payment/receipt sanity
- Complete a payment and confirm transition to `receipt` is timely.
- Receipt renders data correctly (payments, waiter, customer, tip).
- Paid order with table releases table state (`status`, `isAvailable`, `orderId`).

## Release gate
- If any step fails, do not deploy.
- Attach reproduction steps and console traces to the PR/commit notes.
