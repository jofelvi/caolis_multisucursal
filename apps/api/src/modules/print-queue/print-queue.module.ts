import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { PrintQueueService } from './print-queue.service';
import { PrintQueueController } from './print-queue.controller';
import { PrintJob, PrintJobSchema } from './schemas/print-job.schema';
import { WebsocketsModule } from '../websockets/websockets.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: PrintJob.name, schema: PrintJobSchema },
    ]),
    WebsocketsModule,
  ],
  providers: [PrintQueueService],
  controllers: [PrintQueueController],
  exports: [PrintQueueService],
})
export class PrintQueueModule {}
