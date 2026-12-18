import React from 'react';
import { useSQLiteContext } from 'expo-sqlite';
import { useQuery } from '@tanstack/react-query';
import { listCyclesByPond } from '@/repositories/pond-repository';
import { useSessionStore } from '@/services/session-store';
import { formatNum } from '@/utils/formatters';
import { SelectInput, type SelectOption } from '@/components/forms';

export interface CultureCycleSelectorProps {
  label?: string;
  pondId?: string;
  selectedCycleId?: string;
  onSelectCycle?: (cycleId: string) => void;
  required?: boolean;
  disabled?: boolean;
}

export function CultureCycleSelector({
  label,
  pondId,
  selectedCycleId,
  onSelectCycle,
  required = false,
  disabled = false,
}: CultureCycleSelectorProps) {
  const db = useSQLiteContext();
  const locale = useSessionStore((s) => s.locale);
  const storePondId = useSessionStore((s) => s.selectedPondId);
  const storeCycleId = useSessionStore((s) => s.selectedCycleId);
  const setSelectedCycleId = useSessionStore((s) => s.setSelectedCycleId);

  const resolvedPondId = pondId ?? storePondId;
  const activeCycleId = selectedCycleId ?? storeCycleId;

  const { data: cycles = [] } = useQuery({
    queryKey: ['cycles', resolvedPondId],
    queryFn: () => listCyclesByPond(db, resolvedPondId),
  });

  const options: SelectOption<string>[] = cycles.map((c) => ({
    value: c.id,
    label: c.nameBn,
    subtitle: `${
      c.status === 'ACTIVE'
        ? locale === 'en'
          ? 'Active'
          : 'সক্রিয়'
        : locale === 'en'
        ? 'Closed'
        : 'সমাপ্ত'
    } · ${formatNum(locale, c.startDate)}`,
  }));

  return (
    <SelectInput
      label={
        label ??
        (locale === 'en' ? 'Culture Cycle' : 'চাষ চক্র নির্বাচন করুন')
      }
      value={activeCycleId}
      options={options}
      required={required}
      disabled={disabled}
      placeholder={
        options.length === 0
          ? locale === 'en'
            ? 'No active cycle'
            : 'সক্রিয় চক্র নেই'
          : undefined
      }
      onSelect={(id) => {
        setSelectedCycleId(id);
        onSelectCycle?.(id);
      }}
      sheetTitle={locale === 'en' ? 'Select Culture Cycle' : 'চাষ চক্র নির্বাচন'}
    />
  );
}
