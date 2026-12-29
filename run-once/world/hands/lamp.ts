// Turns the heat lamp over a pen on or off. The contact is old: now and then it does nothing, and says so.
import { work } from '../machine.ts';
await work({ name: 'lamp', usage: 'lamp <pen> on|off --for <moment>', fits: a => a.length === 2 && ['on', 'off'].includes(a[1] ?? ''), acts: [1, 2], answers: [1, 2] });
