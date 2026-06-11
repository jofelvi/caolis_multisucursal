import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type PayrollDocument = HydratedDocument<Payroll>;

@Schema({ timestamps: true, collection: 'payrolls' })
export class Payroll {
  @Prop({ type: String, default: () => new Types.ObjectId().toString() })
  _id: string;

  @Prop({ required: true, index: true, default: 'arena' })
  storeId: string;

  @Prop({ required: true })
  employeeId: string;

  @Prop({
    type: {
      startDate: Date,
      endDate: Date,
      month: Number,
      year: Number,
    },
  })
  period: {
    startDate: Date;
    endDate: Date;
    month: number;
    year: number;
  };

  @Prop({
    type: {
      baseSalary: Number,
      overtime: Number,
      bonuses: Number,
      commissions: Number,
    },
  })
  salary: {
    baseSalary: number;
    overtime: number;
    bonuses: number;
    commissions: number;
  };

  @Prop({
    type: {
      taxes: Number,
      socialSecurity: Number,
      insurance: Number,
      other: Number,
    },
  })
  deductions: {
    taxes: number;
    socialSecurity: number;
    insurance: number;
    other: number;
  };

  @Prop()
  netPay: number;

  @Prop()
  grossPay: number;

  @Prop()
  hoursWorked: number;

  @Prop()
  overtimeHours: number;

  @Prop({
    default: 'draft',
    enum: ['draft', 'approved', 'paid', 'cancelled'],
  })
  status: string;

  @Prop()
  paymentDate: Date;

  @Prop()
  notes: string;

  @Prop()
  proofUrl?: string;

  @Prop([
    {
      accountReceivableId: String,
      amount: Number,
      description: String,
    },
  ])
  expenseDeductions?: Array<{
    accountReceivableId: string;
    amount: number;
    description: string;
  }>;
}

export const PayrollSchema = SchemaFactory.createForClass(Payroll);
