/**
 * Normalized shape the report template and hold rules work on.
 * `normalizeCoverage` (mapper) must fill it from the raw 271 JSON.
 */
export interface Money { amount: number; currency?: 'USD' }

export interface DeductibleOrOop {
  network: 'IN' | 'OUT' | 'NA';
  level: 'INDIVIDUAL' | 'FAMILY';
  total?: number;
  used?: number;
  remaining?: number;
  periodStart?: string;
  periodEnd?: string;
}

export interface ServiceBenefit {
  serviceTypeCode: string; // e.g. "13"
  serviceTypeName: string; // e.g. "Ambulatory Service Center Facility"
  network: 'IN' | 'OUT' | 'NA';
  coinsurancePercent?: number;
  copay?: number;
  deductibleApplies?: boolean;
  authorization?: 'YES' | 'NO' | 'UNKNOWN';
  limitations?: string;
}

export interface EligibilityReport {
  identifier: string;
  dateOfService: string;
  transactionTime?: string;
  member: {
    name: string;
    dob?: string;
    gender?: string;
    relationshipToSubscriber?: string;
    memberId: string;
    subscriber?: string;
    groupNumber?: string;
    groupName?: string;
    planNumber?: string;
    planName?: string;
    coverageLevel?: string;
  };
  status: 'ACTIVE' | 'INACTIVE' | 'NOT_FOUND' | 'UNKNOWN';
  planEffective?: string;
  planEnd?: string;
  payerName?: string;
  messages: string[];
  secondaryPayer?: { payer: string; memberId?: string; serviceType?: string; cobStart?: string; cobEnd?: string };
  deductibles: DeductibleOrOop[];
  outOfPocket: DeductibleOrOop[];
  benefits: ServiceBenefit[];
  requestingProvider: { name: string; npi: string };
  providerNetwork?: 'IN' | 'OUT' | 'UNKNOWN';
}
