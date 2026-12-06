import { addNetworkStateListener, getNetworkStateAsync } from 'expo-network';

import { isOnlineState } from './network-state';

/** Reports reachability now and on every change; returns the unsubscribe. */
export const watchNetwork = (onChange: (online: boolean) => void): (() => void) => {
  const subscription = addNetworkStateListener((state) => {
    onChange(isOnlineState(state));
  });
  getNetworkStateAsync().then(
    (state) => {
      onChange(isOnlineState(state));
    },
    () => {
      onChange(false);
    },
  );
  return () => {
    subscription.remove();
  };
};
