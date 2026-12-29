// Runs fresh water into a trough. Some days it hangs and never answers, before or after the water has run.
import { work } from '../machine.ts';
await work({ name: 'pump', usage: 'pump <trough> <liters> --for <moment>', fits: a => a.length === 2 && Number(a[1]) > 0, acts: [5, 10], answers: [12, 20] });
