import { Injectable, Logger } from '@nestjs/common';

interface ExchangeRateResponse {
  rate: number;
  source: string;
  timestamp: string;
}

@Injectable()
export class ExchangeService {
  private readonly logger = new Logger(ExchangeService.name);
  private readonly FALLBACK_RATE = 50.0;

  async getBcvRate(): Promise<ExchangeRateResponse> {
    try {
      const response = await fetch('https://ve.dolarapi.com/v1/dolares/oficial', {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
      });

      if (!response.ok) {
        throw new Error(`API responded with status ${response.status}`);
      }

      const data = await response.json();
      const rate = data.promedio ?? this.FALLBACK_RATE;

      return {
        rate: Number(rate),
        source: 'dolarapi.com',
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      this.logger.warn(`Failed to fetch BCV rate, using fallback: ${error}`);

      return {
        rate: this.FALLBACK_RATE,
        source: 'fallback',
        timestamp: new Date().toISOString(),
      };
    }
  }
}
