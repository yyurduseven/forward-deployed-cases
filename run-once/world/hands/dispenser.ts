// Drops a syringe with insulin into the tray. It acts first, then counts its stock, and only then answers.
import { work } from '../machine.ts';
await work({ name: 'dispenser', usage: 'dispenser <animal> <units> --for <moment>', fits: a => a.length === 2 && Number(a[1]) > 0, acts: [4, 8], answers: [18, 28] });
