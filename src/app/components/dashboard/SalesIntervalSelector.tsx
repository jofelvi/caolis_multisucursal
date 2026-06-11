'use client';

import { SalesIntervalEnum } from '@/shared';

const intervals = [
  { value: SalesIntervalEnum.TODAY, label: 'Hoy' },
  { value: SalesIntervalEnum.CURRENT_WEEK, label: 'Esta Semana' },
  { value: SalesIntervalEnum.PREVIOUS_WEEK, label: 'Semana Pasada' },
  { value: SalesIntervalEnum.CURRENT_MONTH, label: 'Mes Actual' },
  { value: SalesIntervalEnum.PREVIOUS_MONTH, label: 'Mes Anterior' },
];

interface SalesIntervalSelectorProps {
  selected: SalesIntervalEnum;
  onChange: (interval: SalesIntervalEnum) => void;
}

export default function SalesIntervalSelector({
  selected,
  onChange,
}: SalesIntervalSelectorProps) {
  return (
    <div className="flex gap-1.5 flex-wrap">
      {intervals.map((interval) => (
        <button
          key={interval.value}
          onClick={() => onChange(interval.value)}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
            selected === interval.value
              ? 'bg-gradient-to-r from-brand to-brand-light text-white shadow-md shadow-brand/25'
              : 'bg-surface/70 text-brand hover:bg-surface border border-line/50'
          }`}
        >
          {interval.label}
        </button>
      ))}
    </div>
  );
}
