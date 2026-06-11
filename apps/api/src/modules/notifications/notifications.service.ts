import { Injectable, Logger, HttpException, HttpStatus } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SendEmailDto } from './dto/send-email.dto';
import { SendWhatsappDto } from './dto/send-whatsapp.dto';
import { SendPagoPendienteDto } from './dto/send-pago-pendiente.dto';
import { WhatsappLogsService } from '../whatsapp-logs/whatsapp-logs.service';

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly whatsappLogs: WhatsappLogsService,
  ) {}

  async sendWelcomeEmail(data: SendEmailDto) {
    try {
      this.logger.log(
        `Sending welcome email to ${data.email} for ${data.name}`,
      );
      return {
        success: true,
        message: `Welcome email queued for ${data.email}`,
        templateUsed: 'welcome',
        recipient: data.email,
      };
    } catch (error) {
      this.logger.error(`Failed to send welcome email: ${error}`);
      throw error;
    }
  }

  async sendWhatsapp(data: SendWhatsappDto) {
    try {
      this.logger.log(
        `Sending WhatsApp message to ${data.to} using template ${data.template}`,
      );
      return {
        success: true,
        message: `WhatsApp message queued for ${data.to}`,
        template: data.template,
        recipient: data.to,
      };
    } catch (error) {
      this.logger.error(`Failed to send WhatsApp: ${error}`);
      throw error;
    }
  }

  /**
   * Envia el template pago_pendiente con PDF adjunto (via whatsapp-service en VPS).
   */
  async sendPagoPendiente(data: SendPagoPendienteDto) {
    const whatsappServiceUrl =
      this.configService.get<string>('WHATSAPP_SERVICE_URL') ??
      'http://127.0.0.1:6000';
    const whatsappApiKey =
      this.configService.get<string>('WHATSAPP_API_KEY') ??
      'arena_30f7ec2bbcefa05142fb946095f4f0a54e1730024492c0f0';
    const publicAppUrl =
      this.configService.get<string>('PUBLIC_APP_URL') ??
      'https://app.arenarestobar.com';

    const url = `${whatsappServiceUrl}/api/v1/messages/template`;
    const payload = {
      to: data.to,
      template: 'pago_pendiente',
      language: 'es',
      variables: [data.customerName, data.amount, data.orderCode, data.date],
      headerPdfBase64: data.pdfBase64,
      headerFilename: data.pdfFilename ?? `consumo-${data.orderCode}.pdf`,
      headerMimeType: 'application/pdf',
      buttonUrlParam: data.orderCode,
    };

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${whatsappApiKey}`,
        },
        body: JSON.stringify(payload),
      });

      const result = (await response.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
        code?: number;
        hint?: string;
        messageId?: string;
        waId?: string;
      };

      if (!response.ok || result.success === false) {
        this.logger.error(
          `WhatsApp pago_pendiente fallo (${response.status}): ${JSON.stringify(result)}`,
        );
        throw new HttpException(
          {
            success: false,
            error: result.error ?? `HTTP ${response.status}`,
            hint: result.hint,
            code: result.code,
          },
          HttpStatus.BAD_GATEWAY,
        );
      }

      this.logger.log(
        `pago_pendiente enviado a ${data.to} (orden ${data.orderCode}, wamid=${result.messageId ?? 'N/A'})`,
      );

      // Guardar log para poder rastrear estado via webhook de Meta.
      let logId: string | undefined;
      if (result.messageId) {
        try {
          const doc = await this.whatsappLogs.create({
            messageId: result.messageId,
            to: data.to,
            template: 'pago_pendiente',
            accountReceivableId: data.accountReceivableId,
            customerName: data.customerName,
            orderCode: data.orderCode,
            amount: data.amount,
          });
          logId = String(doc._id);
        } catch (err) {
          this.logger.warn(
            `No se pudo crear log de WhatsApp (wamid=${result.messageId}): ${err instanceof Error ? err.message : err}`,
          );
        }
      }

      return {
        success: true,
        to: data.to,
        orderCode: data.orderCode,
        messageId: result.messageId,
        logId,
        precuentaUrl: `${publicAppUrl}/public/precuenta/${data.orderCode}`,
      };
    } catch (err) {
      if (err instanceof HttpException) throw err;
      const message = err instanceof Error ? err.message : 'Error desconocido';
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const cause = (err as any)?.cause;
      this.logger.error(
        `sendPagoPendiente error: ${message} | cause: ${cause ? JSON.stringify({ code: cause.code, errno: cause.errno, message: cause.message }) : 'none'} | payloadSize: ${Buffer.byteLength(JSON.stringify(payload))} bytes`,
      );
      throw new HttpException(
        { success: false, error: message },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }
}
