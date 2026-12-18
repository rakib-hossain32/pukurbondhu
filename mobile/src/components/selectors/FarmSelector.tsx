import React from 'react';
import { useSQLiteContext } from 'expo-sqlite';
import { useQuery } from '@tanstack/react-query';
import { listActiveFarms } from '@/repositories/farm-repository';
import { useSessionStore } from '@/services/session-store';
import { SelectInput, type SelectOption } from '@/components/forms';

export interface FarmSelectorProps {
  label?: string;
  selectedFarmId?: string;
  onSelectFarm?: (farmId: string) => void;
  required?: boolean;
  disabled?: boolean;
}

export function FarmSelector({
  label,
  selectedFarmId,
  onSelectFarm,
  required = false,
  disabled = false,
}: FarmSelectorProps) {
  const db = useSQLiteContext();
  const locale = useSessionStore((s) => s.locale);
  const storeFarmId = useSessionStore((s) => s.selectedFarmId);
  const setSelectedFarmId = useSessionStore((s) => s.setSelectedFarmId);

  const { data: farms = [] } = useQuery({
    queryKey: ['farms'],
    queryFn: () => listActiveFarms(db),
  });

  const activeId = selectedFarmId ?? storeFarmId;
  const options: SelectOption<string>[] = farms.map((f) => ({
    value: f.id,
    label: locale === 'en' ? f.nameEn : f.nameBn,
    subtitle: `${f.upazilaBn}, ${f.districtBn}`,
  }));

  return (
    <SelectInput
      label={label ?? (locale === 'en' ? 'Select Farm' : 'খামার নির্বাচন করুন')}
      value={activeId}
      options={options}
      required={required}
      disabled={disabled}
      onSelect={(id) => {
        setSelectedFarmId(id);
        onSelectFarm?.(id);
      }}
      sheetTitle={locale === 'en' ? 'Switch Active Farm' : 'খামার পরিবর্তন করুন'}
    />
  );
}
