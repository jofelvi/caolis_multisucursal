import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { startOfDay, endOfDay, subDays } from 'date-fns';

@Injectable()
export class AnalyticsService {
  constructor(@InjectModel('Order') private orderModel: Model<any>) {}

  async getWeeklySales() {
    const today = new Date();
    const sevenDaysAgo = subDays(today, 7);

    const pipeline = [
      {
        $match: {
          createdAt: {
            $gte: sevenDaysAgo,
            $lte: today,
          },
        },
      },
      {
        $group: {
          _id: {
            $dateToString: {
              format: '%Y-%m-%d',
              date: '$createdAt',
            },
          },
          total: { $sum: '$total' },
          count: { $sum: 1 },
          subtotal: { $sum: '$subtotal' },
          tax: { $sum: '$tax' },
        },
      },
      {
        $sort: { _id: 1 },
      },
    ];

    const results = await this.orderModel.aggregate(pipeline as any).exec();
    return results.map((r) => ({
      date: r._id,
      total: r.total,
      count: r.count,
      subtotal: r.subtotal,
      tax: r.tax,
    }));
  }

  async getSalesByInterval(interval: 'today' | 'week' | 'month' = 'today') {
    let startDate: Date;

    if (interval === 'today') {
      startDate = startOfDay(new Date());
    } else if (interval === 'week') {
      startDate = subDays(new Date(), 7);
    } else {
      startDate = subDays(new Date(), 30);
    }

    const pipeline = [
      {
        $match: {
          createdAt: {
            $gte: startDate,
          },
        },
      },
      {
        $group: {
          _id: null,
          total: { $sum: '$total' },
          count: { $sum: 1 },
          subtotal: { $sum: '$subtotal' },
          tax: { $sum: '$tax' },
          avgOrderValue: { $avg: '$total' },
        },
      },
    ];

    const results = await this.orderModel.aggregate(pipeline as any).exec();
    return (
      results[0] || {
        total: 0,
        count: 0,
        subtotal: 0,
        tax: 0,
        avgOrderValue: 0,
      }
    );
  }

  async getTopProducts(from?: Date, to?: Date) {
    const match: any = {};

    if (from) {
      match.createdAt = { $gte: from };
    }
    if (to) {
      match.createdAt = { ...match.createdAt, $lte: to };
    }

    const pipeline = [
      {
        $match: match,
      },
      {
        $unwind: '$items',
      },
      {
        $group: {
          _id: '$items.productId',
          name: { $first: '$items.name' },
          quantity: { $sum: '$items.quantity' },
          total: { $sum: '$items.total' },
          count: { $sum: 1 },
        },
      },
      {
        $sort: { total: -1 },
      },
      {
        $limit: 10,
      },
    ];

    return this.orderModel.aggregate(pipeline as any).exec();
  }

  async getTopWaiters(from?: Date, to?: Date) {
    const match: any = {
      waiterId: { $exists: true, $ne: null },
    };

    if (from) {
      match.createdAt = { $gte: from };
    }
    if (to) {
      match.createdAt = { ...match.createdAt, $lte: to };
    }

    const pipeline = [
      {
        $match: match,
      },
      {
        $group: {
          _id: '$waiterId',
          waiterName: { $first: '$waiterName' },
          orderCount: { $sum: 1 },
          totalSales: { $sum: '$total' },
          totalServiceCharge: { $sum: '$serviceCharge' },
          avgOrderValue: { $avg: '$total' },
        },
      },
      {
        $sort: { totalSales: -1 },
      },
      {
        $limit: 10,
      },
    ];

    return this.orderModel.aggregate(pipeline as any).exec();
  }
}
