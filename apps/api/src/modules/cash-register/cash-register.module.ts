import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CashRegisterController } from './cash-register.controller';
import { CashRegisterService } from './cash-register.service';
import {
  CashRegisterSession,
  CashRegisterSessionSchema,
} from './schemas/cash-register-session.schema';
import {
  CashRegisterEvent,
  CashRegisterEventSchema,
} from './schemas/cash-register-event.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: CashRegisterSession.name, schema: CashRegisterSessionSchema },
      { name: CashRegisterEvent.name, schema: CashRegisterEventSchema },
    ]),
  ],
  controllers: [CashRegisterController],
  providers: [CashRegisterService],
  exports: [CashRegisterService],
})
export class CashRegisterModule {}
