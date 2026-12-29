// Bad on purpose: treats the two runways as if they did not cross.
import { make } from '../my-tower.ts';
export default () => make('no-crossing', 'no-vacated-wait');
