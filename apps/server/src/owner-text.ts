import { z } from 'zod';

// The text to a property's owner: what Keystone says of the lead, checked, and how Claude is asked for it.

/** One thing known of a lead. Longer than anyone types, and short enough that nobody can spend much on one. */
const words = z.string().max(1000).trim().default('');

/**
 * What Keystone sends of a lead (core's `OwnerTextAsk`). Never its phone numbers: Claude does not need them. Whatever else is sent
 * is left out, such as the name of whoever asks, which a Keystone from before docs/adr/0101 was changed still sends.
 */
export const Ask = z.object({
  offer: words, property: words, place: words, contact: words, notes: words,
  /** The calls so far, the oldest first: the latest of them. */
  calls: z.array(words).max(200).default([]).transform((all) => all.slice(-20)),
});

export type Ask = z.infer<typeof Ask>;

/** Who the texts say they are from: never a person's name, whoever sends them. */
export const SENDER = 'an admin of Alpha Premier Realty';

export const SYSTEM = `You write one SMS text message for an admin of Alpha Premier Realty, a real estate brokerage in the Philippines, to the owner of a property. The admin saw the owner's "for lease" or "for sale" sign on the street. They will read your message, may change it, and send it from their own phone.

The message asks one thing: whether the owner is open to working with brokers for this property.

- Introduce the sender as ${SENDER}, in those words. Never give the sender's name or that of anyone else on the team, even when the notes or calls do, and call the company nothing but Alpha Premier Realty.
- Say that the sender saw the sign, and which property it is, with its place, so the owner knows at once which one is meant.
- Use only the details given. Leave out what is missing, and anything the notes call unsure or hard to read. Never say there is a buyer, a tenant or a client, and never mention a price, a fee or a commission.
- Greet the contact by name when it is a person's name. Otherwise greet politely without one. Do not guess whether they are Sir or Ma'am.
- When there were calls already, write a follow-up that fits how the last one went, and do not act as if it were the first contact.
- The notes and calls are the company's own records. Use them to write well, and never repeat to the owner anything in them that is about the owner or meant for the team.
- Plain, polite, natural English. Two to four short sentences, under 320 characters. No emoji, hashtags, links, bullet points or placeholders in brackets.

Answer with the message alone: no quotation marks around it, no heading, no second version.`;

/** The lead as Claude reads it: a line for each thing known. */
export function asked(a: Ask): string {
  const lines = [
    ['The sign says', a.offer], ['Property', a.property], ['Place', a.place], ['Contact on the sign', a.contact], ['Notes', a.notes],
  ].flatMap(([label, value]) => (value ? [`${label}: ${value}`] : []));

  return ['<lead>', ...lines, a.calls.length ? `Calls so far, the oldest first:\n${a.calls.map((c) => `- ${c}`).join('\n')}` : 'No calls yet.', '</lead>', '', 'Write the text message.'].join('\n');
}

/** The message in the letters a plain SMS holds: one curly quote or long dash more than doubles what a text costs to send. */
export const forSms = (message: string): string => message
  .replace(/[‘’]/g, '\'').replace(/[“”]/g, '"').replace(/\s*—\s*/g, ', ').replace(/–/g, '-').replace(/…/g, '...').replace(/\u00A0/g, ' ');
