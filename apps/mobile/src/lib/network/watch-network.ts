import { addNetworkStateListener, getNetworkStateAsync, type NetworkState } from 'expo-network';

import { APP_ERROR_KIND } from '../errors/constants';
import { reportError } from '../errors/error-sink';

// The app's one reader of whether the phone has a network. It decides only what a screen offers
// and says; when the sync runs is its own matter (decisions/offline.md, "When the phone syncs").

/**
 * No network only when the phone is connected to nothing. A connection the system has not confirmed
 * the internet of counts as one: some networks never let it be confirmed, and an action offered in
 * vain says that it failed, while one never offered cannot be done at all.
 */
const isOnlineIn = ({ isConnected, isInternetReachable }: NetworkState): boolean =>
  isConnected !== false || isInternetReachable === true;

type NetworkWatch = {
  /** Reads it now: a change may be missed while the app is in the background. */
  readonly refresh: () => void;
  readonly stop: () => void;
};

/** Tells whether there is a network, now and at every change. */
export const watchNetwork = (onChange: (isOnline: boolean) => void): NetworkWatch => {
  const tell = (state: NetworkState): void => {
    onChange(isOnlineIn(state));
  };
  const refresh = (): void => {
    getNetworkStateAsync().then(tell, (error: unknown) => {
      reportError(APP_ERROR_KIND.Network, 'the state of the network was not read', error);
    });
  };
  const subscription = addNetworkStateListener(tell);
  refresh();
  return {
    refresh,
    stop: () => {
      subscription.remove();
    },
  };
};
