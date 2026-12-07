// The command vocabulary (plan §5). A command is the only way to change data: from the UI,
// a notification or voice. This file holds names and flags only; payload schemas, appliers,
// inverses and describeCommand arrive with the slice that implements each command.
//
// voice: the command may be produced by the voice grammar / model (it has an inverse).
// local: applied on the phone only, never written to the outbox.
// inverse: the kind the 5-second "Undo" toast dispatches; null = not reversible.
// telemetry: carries no user data (sent at low priority; a refusal drops it, never quarantines).

export const COMMAND_KIND = {
  StartWorkout: 'StartWorkout',
  DiscardWorkout: 'DiscardWorkout',
  ClaimWorkout: 'ClaimWorkout',
  FinishWorkout: 'FinishWorkout',
  ReopenWorkout: 'ReopenWorkout',
  EditWorkout: 'EditWorkout',
  DeleteWorkout: 'DeleteWorkout',
  RestoreWorkout: 'RestoreWorkout',
  LogSet: 'LogSet',
  UnlogSet: 'UnlogSet',
  EditSet: 'EditSet',
  StartSet: 'StartSet',
  SetDraft: 'SetDraft',
  AddSet: 'AddSet',
  DeleteSet: 'DeleteSet',
  RestoreSet: 'RestoreSet',
  SetSetType: 'SetSetType',
  SetRpe: 'SetRpe',
  MarkSetsNotDone: 'MarkSetsNotDone',
  MarkSetsPending: 'MarkSetsPending',
  ActivateRow: 'ActivateRow',
  AddExercise: 'AddExercise',
  RemoveExercise: 'RemoveExercise',
  ReplaceExercise: 'ReplaceExercise',
  SkipExercise: 'SkipExercise',
  UnskipExercise: 'UnskipExercise',
  ReorderExercise: 'ReorderExercise',
  GroupSuperset: 'GroupSuperset',
  UngroupSuperset: 'UngroupSuperset',
  EditSuperset: 'EditSuperset',
  SetRest: 'SetRest',
  SkipRest: 'SkipRest',
  PauseWorkout: 'PauseWorkout',
  ResumeWorkout: 'ResumeWorkout',
  AddNote: 'AddNote',
  EditNote: 'EditNote',
  DeleteNote: 'DeleteNote',
  SaveTemplate: 'SaveTemplate',
  DuplicateTemplate: 'DuplicateTemplate',
  DeleteTemplate: 'DeleteTemplate',
  RestoreTemplate: 'RestoreTemplate',
  SaveProgram: 'SaveProgram',
  ActivateProgram: 'ActivateProgram',
  DeactivateProgram: 'DeactivateProgram',
  SkipProgramPosition: 'SkipProgramPosition',
  UnskipProgramPosition: 'UnskipProgramPosition',
  UpsertExercise: 'UpsertExercise',
  HideExercise: 'HideExercise',
  UnhideExercise: 'UnhideExercise',
  ArchiveExercise: 'ArchiveExercise',
  RestoreExercise: 'RestoreExercise',
  MergeExercises: 'MergeExercises',
  UnmergeExercises: 'UnmergeExercises',
  LogBodyWeight: 'LogBodyWeight',
  DeleteBodyWeight: 'DeleteBodyWeight',
  UpdateSettings: 'UpdateSettings',
  DeleteAccount: 'DeleteAccount',
  LogUiEvent: 'LogUiEvent',
  LogVoiceTurn: 'LogVoiceTurn',
  RedeemPromo: 'RedeemPromo',
} as const;
export type CommandKind = (typeof COMMAND_KIND)[keyof typeof COMMAND_KIND];
export const COMMAND_KINDS = Object.values(COMMAND_KIND) as readonly CommandKind[];

export type CommandSpec = {
  readonly voice: boolean;
  readonly local: boolean;
  readonly inverse: CommandKind | null;
  readonly telemetry: boolean;
};

const K = COMMAND_KIND;
const spec = (
  voice: boolean,
  inverse: CommandKind | null,
  local = false,
  telemetry = false,
): CommandSpec => ({ voice, local, inverse, telemetry });

export const COMMAND_SPECS: Readonly<Record<CommandKind, CommandSpec>> = {
  [K.StartWorkout]: spec(true, K.DiscardWorkout),
  [K.DiscardWorkout]: spec(false, null),
  [K.ClaimWorkout]: spec(false, K.ClaimWorkout),
  [K.FinishWorkout]: spec(true, K.ReopenWorkout),
  [K.ReopenWorkout]: spec(false, K.FinishWorkout),
  [K.EditWorkout]: spec(true, K.EditWorkout),
  [K.DeleteWorkout]: spec(false, K.RestoreWorkout),
  [K.RestoreWorkout]: spec(false, K.DeleteWorkout),
  [K.LogSet]: spec(true, K.UnlogSet),
  [K.UnlogSet]: spec(true, K.LogSet),
  [K.EditSet]: spec(true, K.EditSet),
  // Self-inverse: the inverse carries the previous startedAt (usually null).
  [K.StartSet]: spec(true, K.StartSet),
  [K.SetDraft]: spec(true, null, true),
  [K.AddSet]: spec(true, K.DeleteSet),
  [K.DeleteSet]: spec(true, K.RestoreSet),
  [K.RestoreSet]: spec(false, K.DeleteSet),
  [K.SetSetType]: spec(true, K.SetSetType),
  [K.SetRpe]: spec(true, K.SetRpe),
  [K.MarkSetsNotDone]: spec(false, K.MarkSetsPending),
  [K.MarkSetsPending]: spec(false, K.MarkSetsNotDone),
  [K.ActivateRow]: spec(true, null, true),
  [K.AddExercise]: spec(true, K.RemoveExercise),
  [K.RemoveExercise]: spec(true, K.AddExercise),
  [K.ReplaceExercise]: spec(true, K.ReplaceExercise),
  [K.SkipExercise]: spec(true, K.UnskipExercise),
  [K.UnskipExercise]: spec(true, K.SkipExercise),
  [K.ReorderExercise]: spec(false, K.ReorderExercise),
  [K.GroupSuperset]: spec(false, K.UngroupSuperset),
  [K.UngroupSuperset]: spec(false, K.GroupSuperset),
  [K.EditSuperset]: spec(true, K.EditSuperset),
  [K.SetRest]: spec(true, K.SetRest),
  [K.SkipRest]: spec(true, null, true),
  [K.PauseWorkout]: spec(true, K.ResumeWorkout),
  [K.ResumeWorkout]: spec(true, K.PauseWorkout),
  [K.AddNote]: spec(true, K.DeleteNote),
  [K.EditNote]: spec(true, K.EditNote),
  [K.DeleteNote]: spec(true, K.AddNote),
  [K.SaveTemplate]: spec(false, K.SaveTemplate),
  [K.DuplicateTemplate]: spec(false, K.DeleteTemplate),
  [K.DeleteTemplate]: spec(false, K.RestoreTemplate),
  [K.RestoreTemplate]: spec(false, K.DeleteTemplate),
  [K.SaveProgram]: spec(false, K.SaveProgram),
  [K.ActivateProgram]: spec(false, K.DeactivateProgram),
  [K.DeactivateProgram]: spec(false, K.ActivateProgram),
  [K.SkipProgramPosition]: spec(false, K.UnskipProgramPosition),
  [K.UnskipProgramPosition]: spec(false, K.SkipProgramPosition),
  [K.UpsertExercise]: spec(false, K.UpsertExercise),
  [K.HideExercise]: spec(false, K.UnhideExercise),
  [K.UnhideExercise]: spec(false, K.HideExercise),
  [K.ArchiveExercise]: spec(false, K.RestoreExercise),
  [K.RestoreExercise]: spec(false, K.ArchiveExercise),
  [K.MergeExercises]: spec(false, K.UnmergeExercises),
  [K.UnmergeExercises]: spec(false, K.MergeExercises),
  [K.LogBodyWeight]: spec(true, K.DeleteBodyWeight),
  [K.DeleteBodyWeight]: spec(true, K.LogBodyWeight),
  [K.UpdateSettings]: spec(false, K.UpdateSettings),
  [K.DeleteAccount]: spec(false, null),
  [K.LogUiEvent]: spec(false, null, false, true),
  [K.LogVoiceTurn]: spec(false, null, false, true),
  [K.RedeemPromo]: spec(false, null),
};

/** Whether an outbox row's kind is telemetry (no user data); an unknown kind is not. */
export const isTelemetryKind = (kind: string): boolean =>
  (COMMAND_KINDS as readonly string[]).includes(kind) &&
  COMMAND_SPECS[kind as CommandKind].telemetry;
