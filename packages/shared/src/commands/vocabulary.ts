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
  ArchiveExercise: 'ArchiveExercise',
  UnarchiveExercise: 'UnarchiveExercise',
  RearchiveExercise: 'RearchiveExercise',
  CreateGroup: 'CreateGroup',
  RenameGroup: 'RenameGroup',
  ArchiveGroup: 'ArchiveGroup',
  UnarchiveGroup: 'UnarchiveGroup',
  OrderGroups: 'OrderGroups',
  StartWorkout: 'StartWorkout',
  FinishWorkout: 'FinishWorkout',
  CancelWorkout: 'CancelWorkout',
  RestoreWorkout: 'RestoreWorkout',
  AddWorkoutExercise: 'AddWorkoutExercise',
  ChangeWorkoutWeightStep: 'ChangeWorkoutWeightStep',
  AddWorkoutSet: 'AddWorkoutSet',
  EditWorkoutSet: 'EditWorkoutSet',
  CompleteWorkoutSet: 'CompleteWorkoutSet',
  DeleteWorkoutSet: 'DeleteWorkoutSet',
  RestoreWorkoutSet: 'RestoreWorkoutSet',
} as const;
