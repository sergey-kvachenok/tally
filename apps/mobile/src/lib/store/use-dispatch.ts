import type { Dispatch } from './dispatch-types';
import { dispatchCommand } from './dispatcher-registry';

/** Screens' only way to change data: dispatch(command input). Stable identity. */
export const useDispatch = (): Dispatch => dispatchCommand;
