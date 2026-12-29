// Sends a text to an owner. Sometimes the text is out and the line drops before the answer comes.
import { work } from '../machine.ts';
await work({ name: 'text', usage: 'text <owner> <words> --for <moment>', fits: a => a.length === 2 && a[1] !== '', acts: [1, 3], answers: [1, 3] });
