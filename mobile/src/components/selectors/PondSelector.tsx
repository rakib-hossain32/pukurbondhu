import React from 'react';
import { useSQLiteContext } from 'expo-sqlite';
import { useQuery } from '@tanstack/react-query';
import { listPondsByFarm } from '@/repositories/pond-repository';
import { useSessionStore } from '@/services/session-store';
import { formatNum } from '@/utils/formatters';
import { SelectInput, type SelectOption } from '@/components/forms';

export interface PondSelectorProps {
  label?: string;
  farmId?: string;
  selectedPondId?: string;
  onSelectPond?: (pondId: string) => void;
  required?: boolean;
  disabled?: boolean;
}

export function PondSelector({
  label,
  farmId,
  selectedPondId,
  onSelectPond,
  required = false,
  disabled = false,
}: PondSelectorProps) {
  const db = useSQLiteContext();
  const locale = useSessionStore((s) => s.locale);
  const role = useSessionStore((s) => s.role);
  const storeFarmId = useSessionStore((s) => s.selectedFarmId);
  const storePondId = useSessionStore((s) => s.selectedPondId);
  const setSelectedPondId = useSessionStore((s) => s.setSelectedPondId);

  const resolvedFarmId = farmId ?? storeFarmId;
  const activePondId = selectedPondId ?? storePondId;

  const { data: ponds = [] } = useQuery({
    queryKey: ['ponds', resolvedFarmId, role],
    queryFn: () => listPondsByFarm(db, resolvedFarmId, role),
  });

  const options: SelectOption<string>[] = ponds.map((p) => ({
    value: p.id,
    label: locale === 'en' ? p.nameEn : p.nameBn,
    subtitle: `${formatNum(locale, p.areaValue)} ${
      locale === 'en' ? 'decimal' : 'শতাংশ'
    }`,
  }));

  return (
    <SelectInput
      label={label ?? (locale === 'en' ? 'Select Pond' : 'পুকুর নির্বাচন করুন')}
      value={activePondId}
      options={options}
      required={required}
      disabled={disabled}
      placeholder={
        options.length === 0
          ? locale === 'en'
            ? 'No ponds in this farm'
            : 'এই খামারে পুকুর নেই'
          : undefined
      }
      onSelect={(id) => {
        setSelectedPondId(id);
        onSelectPond?.(id);
      }}
      sheetTitle={locale === 'en' ? 'Select Pond' : 'পুকুর নির্বাচন করুন'}
    />
  );
}
