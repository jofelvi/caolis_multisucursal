import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { PaymentReportsController } from './payment-reports.controller';
import { PaymentReportsService } from './payment-reports.service';
import {
  PaymentReport,
  PaymentReportSchema,
} from './schemas/payment-report.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: PaymentReport.name, schema: PaymentReportSchema },
    ]),
  ],
  controllers: [PaymentReportsController],
  providers: [PaymentReportsService],
  exports: [PaymentReportsService],
})
export class PaymentReportsModule {}
