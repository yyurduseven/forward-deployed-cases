// Opens or closes a door to the yard. It is slow. If something stands in the way, it stays as it is and says so.
import { work } from '../machine.ts';
await work({ name: 'door', usage: 'door <door> open|close --for <moment>', fits: a => a.length === 2 && ['open', 'close'].includes(a[1] ?? ''), acts: [15, 25], answers: [1, 2] });
