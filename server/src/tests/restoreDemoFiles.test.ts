/**
 * ============================================================
 * FILE: server/src/tests/restoreDemoFiles.test.ts
 * PURPOSE: Proves that a demo document can be rebuilt, byte for byte, from what the database holds.
 * USED BY: "npm test --workspace server".
 * HOW IT WORKS (plain English): 1) makes a demo file the way the seed does 2) asks the finder to
 *   rebuild it knowing only the stored name, the checklist item name and the claim reference
 *   3) the bytes must be identical 4) drafts are found too 5) a real upload (random name) and a
 *   wrong claim reference are NOT rebuilt.
 * RELATED REQUIREMENT: Deployment for review (the host's disk is wiped on every restart)
 * ============================================================
 */

import { describe, expect, it } from 'vitest';
import { findSeedFile } from '../../../prisma/seed/findSeedFile';
import { makeSyntheticFile } from '../../../prisma/seed/syntheticFiles';

describe('rebuilding demo documents', () => {
  it('rebuilds a PDF of a submitted claim exactly, from its name and reference', () => {
    const original = makeSyntheticFile({
      title: 'Police report',
      claimLabel: 'CLM-2026-000012',
      sequence: 3,
    });
    const rebuilt = findSeedFile({
      storedName: original.storedName,
      requiredName: 'Police report',
      reference: 'CLM-2026-000012',
    });
    expect(rebuilt).not.toBeNull();
    expect(rebuilt?.buffer.equals(original.buffer)).toBe(true);
  });

  it('rebuilds a photo that was not filed under a checklist item', () => {
    const original = makeSyntheticFile({
      title: 'Supporting photo',
      claimLabel: 'CLM-2026-000007',
      sequence: 2,
    });
    expect(original.storedName.endsWith('.png')).toBe(true);
    const rebuilt = findSeedFile({
      storedName: original.storedName,
      requiredName: null,
      reference: 'CLM-2026-000007',
    });
    expect(rebuilt?.buffer.equals(original.buffer)).toBe(true);
  });

  it('rebuilds the first document of a draft, which has no reference number yet', () => {
    const original = makeSyntheticFile({
      title: 'Police report',
      claimLabel: 'DRAFT-52',
      sequence: 1,
    });
    const rebuilt = findSeedFile({
      storedName: original.storedName,
      requiredName: 'Police report',
      reference: null,
    });
    expect(rebuilt?.buffer.equals(original.buffer)).toBe(true);
  });

  it('does not rebuild a real upload, whose stored name is random', () => {
    const rebuilt = findSeedFile({
      storedName: '0123456789abcdef0123456789abcdef.pdf',
      requiredName: 'Police report',
      reference: 'CLM-2026-000012',
    });
    expect(rebuilt).toBeNull();
  });

  it('does not rebuild a file for the wrong claim', () => {
    const original = makeSyntheticFile({
      title: 'Police report',
      claimLabel: 'CLM-2026-000012',
      sequence: 1,
    });
    const rebuilt = findSeedFile({
      storedName: original.storedName,
      requiredName: 'Police report',
      reference: 'CLM-2026-000099',
    });
    expect(rebuilt).toBeNull();
  });
});
