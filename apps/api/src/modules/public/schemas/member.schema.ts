import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type MemberDocument = HydratedDocument<Member>;

/**
 * Socio pre-registrado del club. _id es el numero de accion (string).
 * Usado para validar/pre-llenar datos durante el registro de clientes.
 */
@Schema({ collection: 'members' })
export class Member {
  @Prop({ type: String })
  _id: string;

  @Prop({ required: true })
  accion: number;

  @Prop({ required: true, index: true })
  cedula: string;

  @Prop({ required: true })
  nombre: string;
}

export const MemberSchema = SchemaFactory.createForClass(Member);
