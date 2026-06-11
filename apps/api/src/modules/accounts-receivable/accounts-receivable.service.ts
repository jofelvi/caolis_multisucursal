import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  AccountReceivable,
  AccountReceivableDocument,
} from './schemas/account-receivable.schema';
import { Order, OrderDocument } from '../orders/schemas/order.schema';
import { CreateAccountReceivableDto } from './dto/create-account-receivable.dto';
import { UpdateAccountReceivableDto } from './dto/update-account-receivable.dto';
import { MergeAccountsDto, UnmergeAccountDto } from './dto/merge-accounts.dto';

@Injectable()
export class AccountsReceivableService {
  constructor(
    @InjectModel(AccountReceivable.name)
    private accountReceivableModel: Model<AccountReceivableDocument>,
    @InjectModel(Order.name)
    private orderModel: Model<OrderDocument>,
  ) {}

  async create(createAccountReceivableDto: CreateAccountReceivableDto) {
    const account = await this.accountReceivableModel.create(
      createAccountReceivableDto,
    );
    const obj = account.toObject();
    return { ...obj, id: String(obj._id) };
  }

  async findAll(filters?: { customerId?: string }) {
    let query = this.accountReceivableModel.find();

    if (filters?.customerId) {
      query = query.where('customerId').equals(filters.customerId);
    }

    const accounts = await query.lean().exec();

    const allOrderIds = new Set<string>();
    for (const acc of accounts) {
      if (acc.mergedOrderIds?.length) {
        acc.mergedOrderIds.forEach((id) => id && allOrderIds.add(id));
      } else if (acc.orderId) {
        allOrderIds.add(acc.orderId);
      }
    }

    const orderItemsMap = new Map<
      string,
      { name: string; quantity: number; total: number }[]
    >();
    if (allOrderIds.size > 0) {
      const orders = await this.orderModel
        .find({ _id: { $in: [...allOrderIds] } })
        .select('_id items')
        .lean()
        .exec();
      for (const order of orders) {
        orderItemsMap.set(
          String(order._id),
          (order.items || []).map((it) => ({
            name: it.name,
            quantity: it.quantity,
            total: it.total,
          })),
        );
      }
    }

    return accounts.map((account) => {
      const oids =
        account.mergedOrderIds?.length
          ? account.mergedOrderIds.filter(Boolean)
          : account.orderId
            ? [account.orderId]
            : [];
      const orderItems = oids.flatMap((id) => orderItemsMap.get(id) || []);
      return { ...account, id: account._id, orderItems };
    });
  }

  async findById(id: string) {
    const account = await this.accountReceivableModel
      .findOne({ _id: id })
      .lean()
      .exec();
    if (!account) {
      throw new NotFoundException(
        `Cuenta por cobrar con id ${id} no encontrada`,
      );
    }
    return { ...account, id: account._id };
  }

  async update(
    id: string,
    updateAccountReceivableDto: UpdateAccountReceivableDto,
  ) {
    const account = await this.accountReceivableModel
      .findOneAndUpdate({ _id: id }, updateAccountReceivableDto, { new: true })
      .lean()
      .exec();

    if (!account) {
      throw new NotFoundException(
        `Cuenta por cobrar con id ${id} no encontrada`,
      );
    }

    return { ...account, id: account._id };
  }

  async mergeAccounts(mergeAccountsDto: MergeAccountsDto) {
    if (mergeAccountsDto.accountIds.length < 2) {
      throw new BadRequestException(
        'Se requieren al menos 2 cuentas para consolidar',
      );
    }

    const accounts = await this.accountReceivableModel
      .find({
        _id: { $in: mergeAccountsDto.accountIds },
      })
      .lean()
      .exec();

    if (accounts.length !== mergeAccountsDto.accountIds.length) {
      throw new NotFoundException('Una o más cuentas no encontradas');
    }

    // Aplanar: si alguna cuenta ya es consolidada, usar sus mergedAccountIds/mergedOrderIds
    // como originales. Asi el resultado final siempre tiene como hijos solo cuentas
    // individuales reales, nunca consolidadas anidadas.
    const flatAccountIds: string[] = [];
    const flatOrderIds: string[] = [];
    const intermediatesToDelete: string[] = [];

    for (const acc of accounts) {
      if (acc.isConsolidated && acc.mergedAccountIds?.length) {
        flatAccountIds.push(...acc.mergedAccountIds);
        if (acc.mergedOrderIds?.length) {
          flatOrderIds.push(...acc.mergedOrderIds);
        }
        intermediatesToDelete.push(String(acc._id));
      } else {
        flatAccountIds.push(String(acc._id));
        if (acc.orderId) {
          flatOrderIds.push(acc.orderId);
        }
      }
    }

    const uniqueAccountIds = Array.from(new Set(flatAccountIds));
    const uniqueOrderIds = Array.from(new Set(flatOrderIds));

    const totalAmount = accounts.reduce((sum, acc) => sum + acc.amount, 0);
    const totalPaidAmount = accounts.reduce(
      (sum, acc) => sum + acc.paidAmount,
      0,
    );
    const customerName = accounts[0].customerName;

    // Numero amigable: CONS-YYYYMMDD-HHMM (ej: CONS-20260414-1435)
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    const hh = String(now.getHours()).padStart(2, '0');
    const mi = String(now.getMinutes()).padStart(2, '0');
    const friendlyInvoiceNumber = `CONS-${yyyy}${mm}${dd}-${hh}${mi}`;

    const consolidatedAccount = await this.accountReceivableModel.create({
      customerId: accounts[0].customerId,
      customerName,
      invoiceNumber: friendlyInvoiceNumber,
      amount: totalAmount,
      paidAmount: totalPaidAmount,
      dueDate: new Date(),
      status: 'pending',
      isConsolidated: true,
      mergedAccountIds: uniqueAccountIds,
      mergedOrderIds: uniqueOrderIds,
    });

    // Marcar todas las cuentas originales (aplanadas) como fusionadas hacia la nueva.
    await this.accountReceivableModel.updateMany(
      { _id: { $in: uniqueAccountIds } },
      {
        isMerged: true,
        mergedIntoId: consolidatedAccount._id.toString(),
      },
    );

    // Eliminar consolidadas intermedias — son redundantes ya que su contenido
    // migro a la nueva consolidada.
    if (intermediatesToDelete.length > 0) {
      await this.accountReceivableModel.deleteMany({
        _id: { $in: intermediatesToDelete },
      });
    }

    const obj = consolidatedAccount.toObject();
    return { ...obj, id: String(obj._id) };
  }

  async unmergeAccounts(unmergeAccountDto: UnmergeAccountDto) {
    const consolidatedAccount = await this.accountReceivableModel
      .findOne({ _id: unmergeAccountDto.accountId })
      .lean()
      .exec();

    if (!consolidatedAccount) {
      throw new NotFoundException(
        `Cuenta consolidada con id ${unmergeAccountDto.accountId} no encontrada`,
      );
    }

    if (!consolidatedAccount.isConsolidated) {
      throw new BadRequestException('Esta cuenta no es una cuenta consolidada');
    }

    const mergedIds = consolidatedAccount.mergedAccountIds || [];

    await this.accountReceivableModel.updateMany(
      { _id: { $in: mergedIds } },
      {
        isMerged: false,
        mergedIntoId: null,
      },
    );

    await this.accountReceivableModel.deleteOne({
      _id: consolidatedAccount._id,
    });

    return { message: 'Consolidación revertida exitosamente' };
  }

  async softDelete(id: string) {
    const account = await this.accountReceivableModel
      .findOneAndUpdate({ _id: id }, { status: 'cancelled' }, { new: true })
      .lean()
      .exec();

    if (!account) {
      throw new NotFoundException(
        `Cuenta por cobrar con id ${id} no encontrada`,
      );
    }

    return { ...account, id: account._id };
  }
}
