// The only module that knows screen paths. UI links and the voice "where to check" answers
// consume these builders, never literals.

export const TAB = {
  Today: 'today',
  Program: 'program',
  Library: 'library',
  Progress: 'progress',
} as const;
export type Tab = (typeof TAB)[keyof typeof TAB];
export const TABS: readonly Tab[] = [TAB.Today, TAB.Program, TAB.Library, TAB.Progress];

export const APP_ROUTES = {
  tab: (tab: Tab): string => `/(tabs)/${tab}`,
  workout: (workoutId: string): string => `/workout/${workoutId}`,
  template: (templateId: string): string => `/template/${templateId}`,
  settings: (): string => '/settings',
} as const;
