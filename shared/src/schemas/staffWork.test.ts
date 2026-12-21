/**
 * ============================================================
 * FILE: shared/src/schemas/staffWork.test.ts
 * PURPOSE: Automatic checks for the status, note and information-request rules.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): feeds the schemas good and bad input and checks the result.
 * RELATED REQUIREMENT: Section 5.3 and Section 9 (tests)
 * ============================================================
 */

import { describe, expect, it } from 'vitest';
import {
  addNoteSchema,
  changeStatusSchema,
  checkReplyByDate,
  NOTE_MAX_LENGTH,
  requestInformationSchema,
} from './staffWork';

const NOW = new Date('2026-12-21T12:00:00.000Z');

describe('changeStatusSchema', () => {
  it('accepts a real status and refuses anything else', () => {
    expect(changeStatusSchema.safeParse({ toStatus: 'ASSESSMENT' }).success).toBe(true);
    expect(changeStatusSchema.safeParse({ toStatus: 'FINISHED' }).success).toBe(false);
    expect(changeStatusSchema.safeParse({}).success).toBe(false);
  });
});

describe('addNoteSchema', () => {
  it('trims the note and refuses empty or very long ones', () => {
    expect(addNoteSchema.parse({ body: '  Called the garage.  ' }).body).toBe('Called the garage.');
    expect(addNoteSchema.safeParse({ body: '   ' }).success).toBe(false);
    expect(addNoteSchema.safeParse({ body: 'x'.repeat(NOTE_MAX_LENGTH + 1) }).success).toBe(false);
  });
});

describe('requestInformationSchema', () => {
  const good = { message: 'Please send the police report.', requestedItems: ['Police report'] };

  it('accepts a message with items, with or without a date', () => {
    expect(requestInformationSchema.safeParse(good).success).toBe(true);
    expect(requestInformationSchema.safeParse({ ...good, replyByDate: '2026-12-30' }).success).toBe(
      true,
    );
  });

  it('needs a message and at least one item, and no more than ten', () => {
    expect(requestInformationSchema.safeParse({ ...good, message: ' ' }).success).toBe(false);
    expect(requestInformationSchema.safeParse({ ...good, requestedItems: [] }).success).toBe(false);
    expect(requestInformationSchema.safeParse({ ...good, requestedItems: [' '] }).success).toBe(
      false,
    );
    const eleven = Array.from({ length: 11 }, (_, i) => `Item ${i}`);
    expect(requestInformationSchema.safeParse({ ...good, requestedItems: eleven }).success).toBe(
      false,
    );
  });

  it('refuses a date that is not written YYYY-MM-DD', () => {
    expect(requestInformationSchema.safeParse({ ...good, replyByDate: '30/12/2026' }).success).toBe(
      false,
    );
  });
});

describe('checkReplyByDate', () => {
  it('accepts today and a date within 60 days', () => {
    expect(checkReplyByDate('2026-12-21', NOW)).toBeNull();
    expect(checkReplyByDate('2027-02-19', NOW)).toBeNull();
  });

  it('explains what is wrong with other dates', () => {
    expect(checkReplyByDate('2026-12-20', NOW)).toMatch(/past/);
    expect(checkReplyByDate('2027-02-20', NOW)).toMatch(/60 days/);
    expect(checkReplyByDate('2026-02-30', NOW)).toMatch(/real date/);
  });
});
