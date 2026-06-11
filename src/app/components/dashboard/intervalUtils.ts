import { SalesIntervalEnum } from '@/shared';

export interface DateRange {
  start: Date;
  end: Date;
}

export function getIntervalDateRange(interval: SalesIntervalEnum): DateRange {
  const now = new Date();
  const dayOfWeek = now.getDay();

  switch (interval) {
    case SalesIntervalEnum.TODAY: {
      const start = new Date(now);
      start.setHours(0, 0, 0, 0);
      const end = new Date(now);
      end.setHours(23, 59, 59, 999);
      return { start, end };
    }

    case SalesIntervalEnum.YESTERDAY: {
      const start = new Date(now);
      start.setDate(now.getDate() - 1);
      start.setHours(0, 0, 0, 0);
      const end = new Date(start);
      end.setHours(23, 59, 59, 999);
      return { start, end };
    }

    case SalesIntervalEnum.CURRENT_WEEK: {
      const monday = new Date(now);
      monday.setDate(now.getDate() - (dayOfWeek === 0 ? 6 : dayOfWeek - 1));
      monday.setHours(0, 0, 0, 0);
      const sunday = new Date(monday);
      sunday.setDate(monday.getDate() + 6);
      sunday.setHours(23, 59, 59, 999);
      return { start: monday, end: sunday };
    }

    case SalesIntervalEnum.PREVIOUS_WEEK: {
      const thisMonday = new Date(now);
      thisMonday.setDate(now.getDate() - (dayOfWeek === 0 ? 6 : dayOfWeek - 1));
      const prevMonday = new Date(thisMonday);
      prevMonday.setDate(thisMonday.getDate() - 7);
      prevMonday.setHours(0, 0, 0, 0);
      const prevSunday = new Date(prevMonday);
      prevSunday.setDate(prevMonday.getDate() + 6);
      prevSunday.setHours(23, 59, 59, 999);
      return { start: prevMonday, end: prevSunday };
    }

    case SalesIntervalEnum.CURRENT_MONTH: {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      start.setHours(0, 0, 0, 0);
      const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      end.setHours(23, 59, 59, 999);
      return { start, end };
    }

    case SalesIntervalEnum.PREVIOUS_MONTH: {
      const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      start.setHours(0, 0, 0, 0);
      const end = new Date(now.getFullYear(), now.getMonth(), 0);
      end.setHours(23, 59, 59, 999);
      return { start, end };
    }

    default:
      return getIntervalDateRange(SalesIntervalEnum.TODAY);
  }
}
