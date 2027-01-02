import { config } from '../../config';
import type { Settings } from '../lib/settings';
import { activeSplitId } from './selectors';
import type { AccountData } from './store';

/**
 * The account as a backup file the Android app can import: its version 6
 * format (`BackupService.exportData`), every row included, tombstones too.
 */
export function exportBackup(data: AccountData, userId: string, settings: Settings): { fileName: string; json: string } {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  const values = <R>(rows: Record<string, R>) => Object.values(rows);
  const body = {
    version: 6,
    exportedAt: now.toISOString(),
    sourceAccountId: userId,
    activeSplitId: activeSplitId(data),
    splits: values(data.splits).map((row) => ({
      id: row.id,
      name: row.name,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      deletedAt: row.deleted_at,
    })),
    workoutPlans: values(data.plans).map((row) => ({
      ...row.data,
      id: row.id,
      name: row.name,
      planColor: row.plan_color,
      updatedAt: row.updated_at,
      deletedAt: row.deleted_at,
      splitId: row.split_id,
    })),
    workoutSessions: values(data.sessions).map((row) => ({
      ...row.data,
      id: row.id,
      planName: row.plan_name,
      planId: row.plan_id,
      weekNumber: row.week_number,
      trainingWeekId: row.training_week_id,
      updatedAt: row.updated_at,
      deletedAt: row.deleted_at,
      splitId: row.split_id,
    })),
    trainingBlocks: values(data.blocks).map((row) => ({
      id: row.id,
      splitId: row.split_id,
      name: row.name,
      plannedWeekCount: row.planned_week_count,
      plannedWeekCountUpdatedAt: row.planned_week_count_updated_at,
      position: row.position,
      createdAt: row.created_at,
      userId: row.user_id,
      updatedAt: row.updated_at,
      deletedAt: row.deleted_at,
    })),
    trainingWeeks: values(data.weeks).map((row) => ({
      id: row.id,
      splitId: row.split_id,
      blockId: row.block_id,
      number: row.number,
      createdAt: row.created_at,
      userId: row.user_id,
      updatedAt: row.updated_at,
      deletedAt: row.deleted_at,
    })),
    workoutProgress: values(data.progress).map((row) => ({
      id: row.id,
      splitId: row.split_id,
      planId: row.plan_id,
      activeWeekId: row.active_week_id,
      availableWeekIds: row.available_week_ids,
      state: row.state,
      revision: row.revision,
      userId: row.user_id,
      updatedAt: row.updated_at,
      deletedAt: row.deleted_at,
    })),
    exerciseDefinitions: values(data.exercises).map((row) => ({
      id: row.id,
      name: row.data.name,
      aliases: row.data.aliases ?? [],
      category: row.data.category ?? 'Custom',
      builtIn: row.data.builtIn === true,
      mergedIntoId: row.data.mergedIntoId ?? null,
      userId: row.user_id,
      updatedAt: row.updated_at,
      dirty: false,
    })),
    // The app's own preference keys: theme (0 system, 1 light, 2 dark) and the accent's place in its list.
    settings: {
      themeMode: settings.theme === 'light' ? 1 : settings.theme === 'dark' ? 2 : 0,
      accentIndex: Math.max(0, config.appAccents.findIndex((accent) => accent.name === settings.accent)),
      weightUnit: settings.unit,
      weekStartsOn: settings.weekStart,
    },
  };
  return {
    fileName: `opengym_backup_${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`,
    json: JSON.stringify(body, null, 2),
  };
}
