/** The fields of expo-network's NetworkState that decide reachability. */
export type ReachabilityState = {
  readonly isConnected?: boolean;
  readonly isInternetReachable?: boolean;
};

/** Online = connected and not known to be cut off from the internet. */
export const isOnlineState = (state: ReachabilityState): boolean =>
  state.isConnected === true && state.isInternetReachable !== false;
