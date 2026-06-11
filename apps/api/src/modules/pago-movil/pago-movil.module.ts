import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { PagoMovilController } from './pago-movil.controller';
import { PagoMovilService } from './pago-movil.service';
import { PagoMovil, PagoMovilSchema } from './schemas/pago-movil.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: PagoMovil.name, schema: PagoMovilSchema },
    ]),
  ],
  controllers: [PagoMovilController],
  providers: [PagoMovilService],
  exports: [PagoMovilService],
})
export class PagoMovilModule {}
