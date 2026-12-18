import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import { ZodError } from 'zod';
import { Colours, ComponentSizes, IconSizes, Radii, Spacing } from '@/theme';
import { useAppContext } from '@/hooks/use-app-context';
import {
  createTask,
  listTasksByFarm,
  toggleTaskCompletion,
} from '@/repositories/operations-repository';
import { listPondsByFarm } from '@/repositories/pond-repository';
import { listFarmMembers } from '@/repositories/farm-repository';
import { formatNum } from '@/utils/formatters';
import {
  AppAlert,
  AppCard,
  AppHeading,
  AppIcon,
  AppInput,
  AppModal,
  AppText,
  ContextLockBar,
  DateInput,
  EmptyState,
  FilterChip,
  FilterChipRow,
  IconButton,
  LoadingState,
  PermissionGate,
  PrimaryButton,
  SecondaryButton,
  SelectInput,
  StatusIndicator,
  TertiaryButton,
  type SelectOption,
} from '@/components';

type TaskFilter = 'all' | 'pending' | 'done';

export default function TasksRoute() {
  const router = useRouter();
  const db = useSQLiteContext();
  const queryClient = useQueryClient();
  const { role, locale, profile, selectedFarmId, selectPond } = useAppContext();

  const [filter, setFilter] = useState<TaskFilter>('all');
  const [assignModalOpen, setAssignModalOpen] = useState(false);

  const [titleBn, setTitleBn] = useState('');
  const [targetPondId, setTargetPondId] = useState('');
  const [assigneeId, setAssigneeId] = useState('m-3');
  const [dueLabelBn, setDueLabelBn] = useState('বিকাল ৪:৩০');
  const [dueDate, setDueDate] = useState('2026-12-17');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const canAssign = role === 'owner' || role === 'manager';

  const { data: tasks = [], isLoading } = useQuery({
    queryKey: ['tasks', selectedFarmId, role],
    enabled: role !== 'accountant',
    queryFn: () => listTasksByFarm(db, selectedFarmId, role, profile.assignedPondIds),
  });

  const { data: ponds = [] } = useQuery({
    queryKey: ['ponds', selectedFarmId, role],
    queryFn: () => listPondsByFarm(db, selectedFarmId, role),
  });

  const { data: members = [] } = useQuery({
    queryKey: ['farm-members-raw', selectedFarmId],
    queryFn: () => listFarmMembers(db, selectedFarmId),
  });

  const pondOptions: SelectOption<string>[] = useMemo(
    () => [
      { value: '', label: 'সকল পুকুর' },
      ...ponds.map((p) => ({ value: p.id, label: p.nameBn })),
    ],
    [ponds]
  );

  const assigneeOptions: SelectOption<string>[] = useMemo(
    () =>
      members
        .filter((m) => m.role === 'worker' || m.role === 'manager')
        .map((m) => ({ value: m.id, label: `${m.nameBn} (${m.role === 'worker' ? 'কর্মী' : 'ম্যানেজার'})` })),
    [members]
  );

  const visibleTasks = useMemo(() => {
    if (filter === 'pending') return tasks.filter((t) => !t.completed);
    if (filter === 'done') return tasks.filter((t) => t.completed);
    return tasks;
  }, [tasks, filter]);

  const handleToggle = async (taskId: string) => {
    await toggleTaskCompletion(db, role, taskId, profile.nameBn);
    await queryClient.invalidateQueries({ queryKey: ['tasks'] });
  };

  const handleCreateTask = async () => {
    setErrorMsg('');
    setSaving(true);
    try {
      const chosenPond = ponds.find((p) => p.id === targetPondId);
      const chosenMember = members.find((m) => m.id === assigneeId);
      await createTask(db, role, {
        farmId: selectedFarmId,
        pondId: chosenPond?.id ?? null,
        pondNameBn: chosenPond?.nameBn ?? 'সকল পুকুর',
        titleBn: titleBn.trim(),
        assigneeMemberId: chosenMember?.id ?? null,
        assigneeNameBn: chosenMember?.nameBn ?? 'রাশেদুল ইসলাম',
        dueLabelBn: dueLabelBn.trim() || 'আজ',
        dueDate,
        actorId: `role-${profile.id}`,
        actorNameBn: profile.nameBn,
      });
      await queryClient.invalidateQueries({ queryKey: ['tasks'] });
      await queryClient.invalidateQueries({ queryKey: ['activity-history'] });
      setTitleBn('');
      setAssignModalOpen(false);
    } catch (err) {
      if (err instanceof ZodError) {
        setErrorMsg(err.issues[0]?.message ?? 'তথ্য সঠিক নয়');
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'কাজ যোগ করতে সমস্যা হয়েছে');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <PermissionGate routeKey="team/tasks">
      <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
        <StatusBar style="dark" />
        <View style={styles.topbar}>
          <IconButton
            icon="chevronLeft"
            variant="ghost"
            accessibilityLabel={locale === 'en' ? 'Back' : 'পিছনে যান'}
            onPress={() => router.back()}
          />
          <AppHeading level="h2" numberOfLines={1} style={styles.topbarTitle}>
            {locale === 'en' ? 'Tasks & Completion' : 'দৈনিক কাজ ও সম্পন্নকরণ'}
          </AppHeading>
          {canAssign ? (
            <TertiaryButton
              appearance="soft"
              size="sm"
              title="+ নতুন কাজ"
              onPress={() => {
                setErrorMsg('');
                setAssignModalOpen(true);
              }}
            />
          ) : (
            <StatusIndicator mode="sync" onPress={() => router.push('/sync')} />
          )}
        </View>

        {isLoading ? (
          <LoadingState message="দৈনিক কাজের তালিকা লোড হচ্ছে..." />
        ) : (
          <ScrollView contentContainerStyle={styles.body}>
            <ContextLockBar showCycle={false} />

            {role === 'worker' ? (
              <AppAlert
                variant="info"
                icon="shield"
                title="আপনার নির্ধারিত পুকুরের কাজ"
                body="এখানে শুধুমাত্র আপনার দায়িত্বপ্রাপ্ত পুকুরগুলোর দৈনিক খাদ্য ও পরিচর্যার কাজ প্রদর্শিত হচ্ছে।"
              />
            ) : null}

            <FilterChipRow>
              <FilterChip
                label={`সকল (${formatNum(locale, tasks.length)})`}
                selected={filter === 'all'}
                onPress={() => setFilter('all')}
              />
              <FilterChip
                label={`বাকি (${formatNum(locale, tasks.filter((t) => !t.completed).length)})`}
                selected={filter === 'pending'}
                onPress={() => setFilter('pending')}
              />
              <FilterChip
                label={`সম্পন্ন (${formatNum(locale, tasks.filter((t) => t.completed).length)})`}
                selected={filter === 'done'}
                onPress={() => setFilter('done')}
              />
            </FilterChipRow>

            {visibleTasks.length === 0 ? (
              <EmptyState
                artwork="pond"
                title="এই তালিকায় কোনো কাজ নেই"
                description="কোনো কাজ সম্পন্ন চিহ্নিত করলে বা নতুন কাজ যুক্ত করলে এখানে দেখা যাবে।"
              />
            ) : (
              <AppCard style={styles.listCard}>
                {visibleTasks.map((tk, idx) => (
                  <View
                    key={tk.id}
                    style={[styles.taskRow, idx === visibleTasks.length - 1 && styles.taskRowLast]}
                  >
                    <View style={styles.taskLeft}>
                      <Pressable
                        onPress={() => {
                          void handleToggle(tk.id);
                        }}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: tk.completed }}
                        accessibilityLabel={`কাজ সম্পন্ন চিহ্নিত করুন: ${tk.titleBn}`}
                        hitSlop={6}
                        style={[styles.checkBtn, tk.completed && styles.checkBtnDone]}
                      >
                        <AppIcon
                          name="check"
                          size={IconSizes.sm}
                          color={tk.completed ? Colours.deepTeal : Colours.textMuted}
                        />
                      </Pressable>
                      <View style={styles.taskMeta}>
                        <AppText
                          variant="bodySm"
                          weight="bold"
                          style={tk.completed ? styles.strike : undefined}
                        >
                          {tk.titleBn}
                        </AppText>
                        <AppText variant="caption" color={Colours.textSecondary}>
                          {tk.pondNameBn} · {tk.assigneeNameBn} · {tk.dueLabelBn}
                        </AppText>
                      </View>
                    </View>
                    <TertiaryButton
                      appearance="soft"
                      size="sm"
                      title="এন্ট্রি"
                      onPress={async () => {
                        if (tk.pondId) {
                          await selectPond(tk.pondId);
                        }
                        router.push('/operations/feeding');
                      }}
                    />
                  </View>
                ))}
              </AppCard>
            )}
          </ScrollView>
        )}

        <AppModal
          visible={assignModalOpen}
          onClose={() => setAssignModalOpen(false)}
          title="নতুন দৈনিক কাজ নির্ধারণ"
          subtitle="পুকুর ও দায়িত্বপ্রাপ্ত কর্মী নির্বাচন করুন"
          footer={
            <View style={styles.modalFooter}>
              <View style={styles.footerHalf}>
                <SecondaryButton title="বাতিল" onPress={() => setAssignModalOpen(false)} />
              </View>
              <View style={styles.footerHalf}>
                <PrimaryButton
                  title="কাজ যোগ করুন"
                  loading={saving}
                  onPress={() => {
                    void handleCreateTask();
                  }}
                />
              </View>
            </View>
          }
        >
          <View style={styles.modalBody}>
            {errorMsg ? <AppAlert variant="danger" title="ত্রুটি" body={errorMsg} /> : null}
            <AppInput
              label="কাজের শিরোনাম"
              required
              value={titleBn}
              onChangeText={setTitleBn}
              placeholder="উদা: পুকুর ০২-এ বিকালের খাদ্য প্রয়োগ"
            />
            <SelectInput
              label="পুকুর"
              value={targetPondId}
              options={pondOptions}
              onSelect={setTargetPondId}
            />
            {assigneeOptions.length > 0 ? (
              <SelectInput
                label="দায়িত্বপ্রাপ্ত সদস্য"
                value={assigneeId}
                options={assigneeOptions}
                onSelect={setAssigneeId}
              />
            ) : null}
            <View style={styles.twoCol}>
              <View style={styles.footerHalf}>
                <AppInput
                  label="সময়"
                  value={dueLabelBn}
                  onChangeText={setDueLabelBn}
                  placeholder="বিকাল ৪:৩০"
                />
              </View>
              <View style={styles.footerHalf}>
                <DateInput label="তারিখ" value={dueDate} onChange={setDueDate} />
              </View>
            </View>
          </View>
        </AppModal>
      </SafeAreaView>
    </PermissionGate>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colours.bgMain,
  },
  topbar: {
    minHeight: ComponentSizes.topBarMinHeight,
    backgroundColor: Colours.surfaceWhite,
    borderBottomWidth: 1,
    borderBottomColor: Colours.border,
    paddingHorizontal: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  topbarTitle: {
    flex: 1,
    minWidth: 0,
  },
  body: {
    padding: Spacing.lg,
    gap: Spacing.md,
    paddingBottom: Spacing.xxl,
  },
  listCard: {
    paddingVertical: Spacing.sm,
    gap: 0,
  },
  taskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colours.border,
  },
  taskRowLast: {
    borderBottomWidth: 0,
  },
  taskLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  checkBtn: {
    width: 40,
    height: 40,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Colours.borderStrong,
    backgroundColor: Colours.surfaceWhite,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkBtnDone: {
    borderColor: '#C5E1D6',
    backgroundColor: Colours.paleGreen,
  },
  taskMeta: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  strike: {
    textDecorationLine: 'line-through',
    opacity: 0.62,
  },
  modalBody: {
    gap: Spacing.md,
  },
  twoCol: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  modalFooter: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  footerHalf: {
    flex: 1,
    minWidth: 0,
  },
});
