// The command vocabulary. A command is the only way to change data: from the UI or a
// notification. This file holds the names only; payload schemas, appliers, inverses and
// describeCommand come with the step that implements each command.

export const COMMAND_KIND = {
  UpdateSettings: 'UpdateSettings',
  CreateExercise: 'CreateExercise',
  SaveExercise: 'SaveExercise',
  DeleteExercise: 'DeleteExercise',
  RestoreExercise: 'RestoreExercise',
  SaveCatalogExercise: 'SaveCatalogExercise',
  ResetCatalogExercise: 'ResetCatalogExercise',
  RestoreCatalogExercise: 'RestoreCatalogExercise',
  ArchiveCatalogExercise: 'ArchiveCatalogExercise',
  UnarchiveCatalogExercise: 'UnarchiveCatalogExercise',
  RearchiveCatalogExercise: 'RearchiveCatalogExercise',
  CreateGroup: 'CreateGroup',
  RenameGroup: 'RenameGroup',
  ArchiveGroup: 'ArchiveGroup',
  UnarchiveGroup: 'UnarchiveGroup',
  OrderGroups: 'OrderGroups',
  StartWorkout: 'StartWorkout',
  AddWorkoutExercise: 'AddWorkoutExercise',
  EditWorkoutSet: 'EditWorkoutSet',
  CompleteWorkoutSet: 'CompleteWorkoutSet',
} as const;
type CommandKind = (typeof COMMAND_KIND)[keyof typeof COMMAND_KIND];
export const COMMAND_KINDS = Object.values(COMMAND_KIND) as readonly CommandKind[];
