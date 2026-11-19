/**
 * ============================================================
 * FILE: shared/src/schemas/claimWizard.test.ts
 * PURPOSE: Automatic checks for the claim wizard rules and the reference number format.
 * USED BY: "npm test".
 * HOW IT WORKS (plain English): feeds each rule good and bad input, using a fixed "today" so the
 *   results never change.
 * RELATED REQUIREMENT: Section 5.3 and Section 9 (tests)
 * ============================================================
 */

import { describe, expect, it } from 'vitest';
import { formatClaimReference, isClaimReference } from '../claimReference';
import { requiresVehicle } from '../claimTypes';
import {
  checkIncidentDate,
  detailsStepSchemaFor,
  incidentStepSchema,
  missingForSubmission,
  normalisePlate,
  startClaimSchema,
  submitClaimSchema,
} from './claimWizard';

const TODAY = new Date('2026-11-19T10:00:00Z');

describe('claim type', () => {
  it('accepts a known type and rejects an unknown one', () => {
    expect(startClaimSchema.safeParse({ claimType: 'FIRE_PROPERTY' }).success).toBe(true);
    expect(startClaimSchema.safeParse({ claimType: 'SPACESHIP' }).success).toBe(false);
  });
  it('requires a vehicle only for motor claims', () => {
    expect(requiresVehicle('MOTOR_OWN_DAMAGE')).toBe(true);
    expect(requiresVehicle('MOTOR_THIRD_PARTY')).toBe(true);
    expect(requiresVehicle('FIRE_PROPERTY')).toBe(false);
  });
});

describe('incident date', () => {
  it('accepts today and yesterday', () => {
    expect(checkIncidentDate('2026-11-19', TODAY)).toBeNull();
    expect(checkIncidentDate('2026-11-18', TODAY)).toBeNull();
  });
  it('rejects the future', () => {
    expect(checkIncidentDate('2026-11-20', TODAY)).not.toBeNull();
  });
  it('accepts exactly 365 days ago and rejects 366', () => {
    expect(checkIncidentDate('2025-11-19', TODAY)).toBeNull();
    expect(checkIncidentDate('2025-11-18', TODAY)).not.toBeNull();
  });
  it('rejects impossible and badly written dates', () => {
    expect(checkIncidentDate('2026-02-31', TODAY)).not.toBeNull();
    expect(checkIncidentDate('18/11/2026', TODAY)).not.toBeNull();
    expect(checkIncidentDate('', TODAY)).not.toBeNull();
  });
});

describe('number plates', () => {
  it('writes plates in one standard form', () => {
    expect(normalisePlate('gr 4821-24')).toBe('GR 4821-24');
    expect(normalisePlate('GR482124')).toBe('GR 4821-24');
    expect(normalisePlate('as-100-21')).toBe('AS 100-21');
  });
  it('rejects things that are not plates', () => {
    expect(normalisePlate('12345')).toBeNull();
    expect(normalisePlate('GHANA')).toBeNull();
  });
});

describe('incident step', () => {
  it('cleans a valid answer', () => {
    const result = incidentStepSchema.parse({
      policyNumber: ' mtr-12345 ',
      incidentDate: '2026-11-18',
      incidentLocation: ' Madina, Accra ',
    });
    expect(result.policyNumber).toBe('MTR-12345');
    expect(result.incidentLocation).toBe('Madina, Accra');
  });
  it('rejects a policy number that is too short', () => {
    expect(
      incidentStepSchema.safeParse({
        policyNumber: 'A1',
        incidentDate: '2026-11-18',
        incidentLocation: 'Accra',
      }).success,
    ).toBe(false);
  });
});

describe('details step', () => {
  const answer = {
    incidentDescription: 'Another vehicle reversed into the front of my car.',
    estimatedLossGhs: 4500,
  };

  it('requires a registration for motor claims and standardises it', () => {
    const schema = detailsStepSchemaFor('MOTOR_OWN_DAMAGE');
    expect(schema.safeParse(answer).success).toBe(false);
    expect(schema.parse({ ...answer, vehicleRegistration: 'gr 4821 24' }).vehicleRegistration).toBe(
      'GR 4821-24',
    );
  });
  it('drops any registration for non-motor claims', () => {
    const result = detailsStepSchemaFor('FIRE_PROPERTY').parse({
      ...answer,
      vehicleRegistration: 'GR 4821-24',
    });
    expect(result.vehicleRegistration).toBeNull();
  });
  it('rejects a short description, a zero loss and fractions of a pesewa', () => {
    const schema = detailsStepSchemaFor('FIRE_PROPERTY');
    expect(schema.safeParse({ ...answer, incidentDescription: 'too short' }).success).toBe(false);
    expect(schema.safeParse({ ...answer, estimatedLossGhs: 0 }).success).toBe(false);
    expect(schema.safeParse({ ...answer, estimatedLossGhs: 10.005 }).success).toBe(false);
  });
});

describe('submitting', () => {
  it('needs both tick-boxes', () => {
    expect(
      submitClaimSchema.safeParse({ acceptPrivacyNotice: true, confirmTruthful: true }).success,
    ).toBe(true);
    expect(
      submitClaimSchema.safeParse({ acceptPrivacyNotice: true, confirmTruthful: false }).success,
    ).toBe(false);
    expect(
      submitClaimSchema.safeParse({ acceptPrivacyNotice: false, confirmTruthful: true }).success,
    ).toBe(false);
  });
  it('lists what a draft still lacks', () => {
    expect(missingForSubmission('FIRE_PROPERTY', {})).toEqual([
      'policyNumber',
      'incidentDate',
      'incidentLocation',
      'incidentDescription',
      'estimatedLossGhs',
    ]);
    expect(missingForSubmission('MOTOR_OWN_DAMAGE', { policyNumber: 'MTR-12345' })).toContain(
      'vehicleRegistration',
    );
  });
  it('lists nothing for a complete draft', () => {
    const full = {
      policyNumber: 'FIR-12345',
      incidentDate: '2026-11-18',
      incidentLocation: 'Accra',
      incidentDescription: 'text',
      estimatedLossGhs: 100,
    };
    expect(missingForSubmission('FIRE_PROPERTY', full)).toEqual([]);
  });
});

describe('claim references', () => {
  it('builds references with a padded running number', () => {
    expect(formatClaimReference(2026, 42)).toBe('CLM-2026-000042');
    expect(formatClaimReference(2026, 123456)).toBe('CLM-2026-123456');
  });
  it('refuses nonsense numbers', () => {
    expect(() => formatClaimReference(2026, 0)).toThrow();
    expect(() => formatClaimReference(2026, 1_000_000)).toThrow();
  });
  it('recognises the format', () => {
    expect(isClaimReference('CLM-2026-000042')).toBe(true);
    expect(isClaimReference('CLM-26-42')).toBe(false);
  });
});
