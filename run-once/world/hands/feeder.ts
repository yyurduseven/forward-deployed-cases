// Fills a bowl. It can break off in the middle, but it can also be asked whether the bowl was filled for a certain time.
import { work } from '../machine.ts';
await work({ name: 'feeder', usage: 'feeder <bowl> <grams> --for <moment>   or   feeder asked <bowl> --for <moment>', fits: a => a.length === 2 && Number(a[1]) > 0, acts: [10, 18], answers: [3, 6], canBeAsked: true });
