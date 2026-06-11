import { Module, MiddlewareConsumer, NestModule } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { RequestLoggerMiddleware } from './common/middleware/request-logger.middleware';
import { StoreMiddleware } from './common/middleware/store.middleware';
import { StoresModule } from './modules/stores/stores.module';
import { DeliveryNotesModule } from './modules/delivery-notes/delivery-notes.module';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { CategoriesModule } from './modules/categories/categories.module';
import { TablesModule } from './modules/tables/tables.module';
import { CustomersModule } from './modules/customers/customers.module';
import { ProductsModule } from './modules/products/products.module';
import { SuppliersModule } from './modules/suppliers/suppliers.module';
import { PurchaseOrdersModule } from './modules/purchase-orders/purchase-orders.module';
import { AlmacenModule } from './modules/almacen/almacen.module';
import { OrdersModule } from './modules/orders/orders.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { PagoMovilModule } from './modules/pago-movil/pago-movil.module';
import { InvoicesModule } from './modules/invoices/invoices.module';
import { TipsModule } from './modules/tips/tips.module';
import { ExchangeModule } from './modules/exchange/exchange.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { PrintQueueModule } from './modules/print-queue/print-queue.module';
import { PrintLogsModule } from './modules/print-logs/print-logs.module';
import { ClientLogsModule } from './modules/client-logs/client-logs.module';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { WebsocketsModule } from './modules/websockets/websockets.module';
import { PublicModule } from './modules/public/public.module';
import { EmployeesModule } from './modules/employees/employees.module';
import { AttendanceModule } from './modules/attendance/attendance.module';
import { PayrollModule } from './modules/payroll/payroll.module';
import { AccountsReceivableModule } from './modules/accounts-receivable/accounts-receivable.module';
import { PaymentReportsModule } from './modules/payment-reports/payment-reports.module';
import { BudgetsModule } from './modules/budgets/budgets.module';
import { CashRegisterModule } from './modules/cash-register/cash-register.module';
import { ChatModule } from './modules/chat/chat.module';
import { UploadsModule } from './modules/uploads/uploads.module';
import { WhatsappLogsModule } from './modules/whatsapp-logs/whatsapp-logs.module';
import { OcrModule } from './modules/ocr/ocr.module';
import { HealthController } from './health.controller';

@Module({
  imports: [
    // Configuracion global desde .env
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),

    // MongoDB connection (DB: caolis)
    MongooseModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        uri:
          configService.get<string>('MONGODB_URI') ||
          'mongodb://127.0.0.1:27017/caolis',
      }),
      inject: [ConfigService],
    }),

    // Feature modules
    AuthModule,
    UsersModule,
    CategoriesModule,
    TablesModule,
    CustomersModule,
    ProductsModule,
    SuppliersModule,
    PurchaseOrdersModule,
    AlmacenModule,
    OrdersModule,
    PaymentsModule,
    PagoMovilModule,
    InvoicesModule,
    TipsModule,
    ExchangeModule,
    NotificationsModule,
    PrintQueueModule,
    PrintLogsModule,
    ClientLogsModule,
    AnalyticsModule,
    WebsocketsModule,
    PublicModule,
    EmployeesModule,
    AttendanceModule,
    PayrollModule,
    AccountsReceivableModule,
    PaymentReportsModule,
    BudgetsModule,
    StoresModule,
    DeliveryNotesModule,
    CashRegisterModule,
    ChatModule,
    UploadsModule,
    WhatsappLogsModule,
    OcrModule,
  ],
  controllers: [HealthController],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestLoggerMiddleware).forRoutes('*');
    consumer.apply(StoreMiddleware).forRoutes('*');
  }
}
