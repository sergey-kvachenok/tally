import { APP_ROUTES, FIRST_TAB } from '@tally/shared/model';
import { Redirect } from 'expo-router';

/** The start route ("/", a cold start or a bare deep link): opens the first tab. */
export default function StartRoute() {
  return <Redirect href={APP_ROUTES.tab(FIRST_TAB)} />;
}
