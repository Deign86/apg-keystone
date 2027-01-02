import { describe, expect, it } from 'vitest';
import { kindOfReason } from '../src/reason-kind';

// Made-up reasons, as people type them.
const SAID = {
  Medical: [
    'I have a fever', 'may lagnat ako', 'nilalagnat po ako', 'masama pakiramdam ko', 'sumasakit ang tiyan ko', 'I am not feeling well', 'as I have a dentist appointment', 'check-up sa doktor',
    'I have a fever and my mother is taking care of me', 'I am sick so I cannot attend my class', 'Dentist',
  ],
  Academic: ['as I am required to attend my thesis defense at the university', 'final exams', 'may klase ako', 'enrollment', 'I need to submit requirements at school', 'my graduation ceremony'],
  'Family emergency': ['my mother is in the hospital', 'may sakit ang nanay ko', 'nilalagnat yung anak ko', 'burial of my uncle', 'libing ng lola ko', 'my son has a fever', 'family emergency', 'the death of my grandfather'],
  'School activity': ['school field trip', 'I will join the Sportsfest', 'seminar', 'intramurals'],
  Personal: ['my sister’s wedding', 'birthday ko', 'passport renewal', 'I will bring my mother to the bank', 'my brother\'s graduation'],
  Other: ['', 'hi', 'may gagawin lang ako', 'skill test', 'the building has no power'],
};

describe('the kind of a reason (docs/adr/0110)', () => {
  for (const [kind, all] of Object.entries(SAID)) {
    it(`is ${kind} by what was typed`, () => {
      for (const said of all) expect(kindOfReason(said), said).toBe(kind);
    });
  }

  it('is by the letter’s own words when the reason says none', () => {
    expect(kindOfReason('dili maayo akong gibati', 'I ask to be absent because I am unwell.')).toBe('Medical');
    expect(kindOfReason('final exams', 'I am unwell.')).toBe('Academic');
    expect(kindOfReason('hm', undefined)).toBe('Other');
  });
});
