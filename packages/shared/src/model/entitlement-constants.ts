// Access rights (0010). The app's only check is can(feature); plans and dates never reach screens.

export const FEATURE = {
  Core: 'core',
  Voice: 'voice',
  Export: 'export',
  Programs: 'programs',
} as const;
export type Feature = (typeof FEATURE)[keyof typeof FEATURE];
export const FEATURES = Object.values(FEATURE) as readonly Feature[];

export const PLAN = { Free: 'free', Pro: 'pro' } as const;
export type Plan = (typeof PLAN)[keyof typeof PLAN];

export const ENTITLEMENT_SOURCE = {
  Trial: 'trial',
  Subscription: 'subscription',
  Promo: 'promo',
  Manual: 'manual',
} as const;
export type EntitlementSource = (typeof ENTITLEMENT_SOURCE)[keyof typeof ENTITLEMENT_SOURCE];

export const TRIAL_GRANTED_ON = {
  AccountCreated: 'account_created',
  FirstUse: 'first_use',
} as const;
export type TrialGrantedOn = (typeof TRIAL_GRANTED_ON)[keyof typeof TRIAL_GRANTED_ON];

export const ADMIN_ACTION = {
  Block: 'block',
  Unblock: 'unblock',
  Grant: 'grant',
  Revoke: 'revoke',
  RestoreAccount: 'restore_account',
} as const;
export type AdminAction = (typeof ADMIN_ACTION)[keyof typeof ADMIN_ACTION];

/** A cached right stays valid this long past valid_until while offline. */
export const ENTITLEMENT_OFFLINE_GRACE_DAYS = 7;
