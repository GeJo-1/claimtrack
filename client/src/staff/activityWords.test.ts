/**
 * ============================================================
 * FILE: client/src/staff/activityWords.test.ts
 * PURPOSE: Proves audit codes become plain words and the technical request number is hidden.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): feeds known codes, an unknown code and typical detail text to the helpers.
 * RELATED REQUIREMENT: Section 5.3 (my activity); Section 9 (tests)
 * ============================================================
 */

import { describe, expect, it } from 'vitest';
import { actionWords, cleanDetail } from './activityWords';

describe('actionWords', () => {
  it('names the common actions', () => {
    expect(actionWords('NOTE_ADDED', null)).toBe('Note added');
    expect(actionWords('DECISION_CONFIRMED', null)).toBe('Decision answered');
  });

  it('tells opening a file from downloading it using the detail', () => {
    expect(actionWords('DOCUMENT_DOWNLOADED', 'Viewed "a.pdf" (request 1)')).toBe(
      'Document opened',
    );
    expect(actionWords('DOCUMENT_DOWNLOADED', 'Downloaded "a.pdf" (request 1)')).toBe(
      'Document downloaded',
    );
  });

  it('makes an unknown code readable', () => {
    expect(actionWords('SETTINGS_CHANGED', null)).toBe('Settings changed');
  });
});

describe('cleanDetail', () => {
  it('removes the request number at the end', () => {
    expect(cleanDetail('Viewed "a.pdf" (request abc-123)')).toBe('Viewed "a.pdf"');
  });

  it('keeps other brackets and handles nothing at all', () => {
    expect(cleanDetail('Moved to Review (was Submitted)')).toBe('Moved to Review (was Submitted)');
    expect(cleanDetail(null)).toBe('');
  });
});
