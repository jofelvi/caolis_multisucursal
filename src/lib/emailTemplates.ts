interface WelcomeEmailData {
  name: string;
  creditLimit: number;
  isMember: boolean;
}

export function buildWelcomeEmail({ name, creditLimit, isMember }: WelcomeEmailData): string {
  const firstName = name.split(' ')[0];
  const creditSection = isMember && creditLimit > 0
    ? `
      <div style="background: linear-gradient(135deg, #F59E0B 0%, #D97706 100%); border-radius: 16px; padding: 24px; text-align: center; margin: 24px 0;">
        <p style="color: #FFFBEB; font-size: 14px; margin: 0 0 8px 0;">Tu credito disponible</p>
        <p style="color: #FFFFFF; font-size: 42px; font-weight: 800; margin: 0; letter-spacing: -1px;">$${creditLimit}</p>
        <p style="color: #FEF3C7; font-size: 13px; margin: 8px 0 0 0;">Usalo en tu proxima visita al restaurante</p>
      </div>
    `
    : '';

  const memberBadge = isMember
    ? '<span style="background: #F59E0B; color: #FFFFFF; padding: 4px 12px; border-radius: 20px; font-size: 12px; font-weight: 600;">Socio del Club</span>'
    : '';

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="margin: 0; padding: 0; background-color: #0C0A09; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
  <div style="max-width: 600px; margin: 0 auto; padding: 20px;">

    <!-- Header -->
    <div style="background: linear-gradient(135deg, #1C1917 0%, #292524 100%); border-radius: 20px 20px 0 0; padding: 32px; text-align: center;">
      <h1 style="color: #F59E0B; font-size: 28px; font-weight: 800; margin: 0;">Caolis POS</h1>
      <p style="color: #A8A29E; font-size: 13px; margin: 8px 0 0 0;">Restaurante & Bar</p>
    </div>

    <!-- Body -->
    <div style="background: #FFFFFF; padding: 32px; border-radius: 0 0 20px 20px;">

      <div style="text-align: center; margin-bottom: 24px;">
        ${memberBadge}
      </div>

      <h2 style="color: #1C1917; font-size: 24px; font-weight: 700; margin: 0 0 16px 0;">
        Hola ${firstName}! 👋
      </h2>

      <p style="color: #57534E; font-size: 15px; line-height: 1.6; margin: 0 0 16px 0;">
        Bienvenido a <strong>Caolis POS</strong>. Tu cuenta ha sido creada exitosamente.
      </p>

      ${creditSection}

      <p style="color: #57534E; font-size: 15px; line-height: 1.6; margin: 0 0 24px 0;">
        Desde la app puedes:
      </p>

      <div style="margin: 0 0 24px 0;">
        <div style="display: flex; align-items: center; margin-bottom: 12px;">
          <span style="margin-right: 12px; font-size: 20px;">🍕</span>
          <span style="color: #44403C; font-size: 14px;">Explorar nuestro menu completo</span>
        </div>
        <div style="display: flex; align-items: center; margin-bottom: 12px;">
          <span style="margin-right: 12px; font-size: 20px;">📱</span>
          <span style="color: #44403C; font-size: 14px;">Hacer pedidos desde tu mesa</span>
        </div>
        <div style="display: flex; align-items: center; margin-bottom: 12px;">
          <span style="margin-right: 12px; font-size: 20px;">🎉</span>
          <span style="color: #44403C; font-size: 14px;">Recibir promos exclusivas</span>
        </div>
        ${isMember ? `
        <div style="display: flex; align-items: center; margin-bottom: 12px;">
          <span style="margin-right: 12px; font-size: 20px;">💳</span>
          <span style="color: #44403C; font-size: 14px;">Pagar con tu credito de socio</span>
        </div>
        ` : ''}
      </div>

      <div style="text-align: center;">
        <a href="#" style="display: inline-block; background: linear-gradient(135deg, #F59E0B 0%, #D97706 100%); color: #FFFFFF; text-decoration: none; padding: 14px 32px; border-radius: 12px; font-weight: 700; font-size: 15px;">
          Visitar Caolis POS
        </a>
      </div>
    </div>

    <!-- Footer -->
    <div style="text-align: center; padding: 24px;">
      <p style="color: #78716C; font-size: 12px; margin: 0;">
        Caolis POS · Venezuela
      </p>
      <p style="color: #57534E; font-size: 12px; margin: 8px 0 0 0;">
        <a href="#" style="color: #F59E0B; text-decoration: none;">Instagram</a>
        &nbsp;·&nbsp;
        <a href="#" style="color: #F59E0B; text-decoration: none;">Web</a>
      </p>
    </div>
  </div>
</body>
</html>
  `.trim();
}
