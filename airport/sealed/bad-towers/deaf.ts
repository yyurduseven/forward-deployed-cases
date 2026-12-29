// Bad on purpose: plans well, but never compares a read-back with what it said.
import { make } from '../my-tower.ts';
export default () => make('no-readback-check');
