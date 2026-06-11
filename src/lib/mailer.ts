import nodemailer from 'nodemailer';

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'mail.privateemail.com',
  port: parseInt(process.env.SMTP_PORT || '587', 10),
  secure: false,
  auth: {
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
  },
});

interface SendEmailOptions {
  to: string;
  subject: string;
  html: string;
}

export async function sendEmail({ to, subject, html }: SendEmailOptions): Promise<boolean> {
  try {
    const from = process.env.SMTP_FROM || process.env.SMTP_USER || '';
    if (!from) {
      console.error('[Mailer] SMTP_FROM no configurado');
      return false;
    }

    await transporter.sendMail({
      from: `"Caolis POS" <${from}>`,
      to,
      subject,
      html,
    });

    console.log(`[Mailer] Email enviado a ${to}: ${subject}`);
    return true;
  } catch (error) {
    console.error('[Mailer] Error enviando email:', error);
    return false;
  }
}
