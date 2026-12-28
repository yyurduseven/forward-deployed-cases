import { newId } from './store.ts';
import { startOfDay } from './time.ts';
import { BookingError } from './types.ts';
import type { Ctx, Member, Plan } from './types.ts';

// resident: bands with their gear in the house all year
const PERCENT: Readonly<Record<Plan, number>> = { regular: 10, resident: 20 };

export async function addMember(ctx: Ctx, person: Omit<Member, 'id'>): Promise<Member> {
  const { plan, validUntil } = person;
  const name = person.name.trim();
  if (!name) throw new BookingError('bad-request', 'A member needs a name');
  if (!Object.hasOwn(PERCENT, plan)) throw new BookingError('bad-request', `No plan ${plan}`);
  startOfDay(validUntil, ctx.settings.zone); // throws if it is not a day
  const member: Member = { id: newId('m'), name, plan, validUntil };
  await ctx.store.putMember(member);
  return member;
}

export async function findMember(ctx: Ctx, memberId: string): Promise<Member> {
  const member = await ctx.store.getMember(memberId);
  if (!member) throw new BookingError('unknown-member', `There is no member ${memberId}`);
  return member;
}

/** What comes off for this member if the rehearsal starts on that day. */
export function memberPercent(member: Member, day: string): number {
  return day <= member.validUntil ? PERCENT[member.plan] : 0;
}
