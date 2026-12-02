import { EligibilityReport } from './report/eligibility-report.model';

export type Severity = 'HOLD' | 'FLAG' | 'INFO';
export interface HoldFinding { severity: Severity; code: string; message: string }

/** Pure function over the normalized report. See docs/eligibility-guide.md. */
export function evaluateHold(r: EligibilityReport): { hold: boolean; findings: HoldFinding[] } {
  const f: HoldFinding[] = [];

  if (r.status === 'INACTIVE') {
    f.push({ severity: 'HOLD', code: 'COVERAGE_INACTIVE', message: 'Coverage inactive or terminated on date of service' });
  }
  if (r.status === 'NOT_FOUND') {
    f.push({ severity: 'HOLD', code: 'MEMBER_NOT_FOUND', message: 'Member not found: recheck ID, DOB and name' });
  }
  if (r.status === 'UNKNOWN') {
    f.push({ severity: 'HOLD', code: 'STATUS_UNKNOWN', message: 'Eligibility status could not be determined' });
  }
  if (r.secondaryPayer) {
    f.push({ severity: 'FLAG', code: 'SECONDARY_PAYER', message: `Secondary payer: ${r.secondaryPayer.payer}. Check billing order (COB)` });
  }
  if (r.providerNetwork === 'OUT') {
    f.push({ severity: 'FLAG', code: 'OUT_OF_NETWORK', message: 'Provider is out of network' });
  }
  if (r.deductibles.some((d) => (d.remaining ?? 0) > 0)) {
    f.push({ severity: 'INFO', code: 'DEDUCTIBLE_REMAINING', message: 'Deductible remaining: patient responsibility likely' });
  }
  if (r.benefits.some((b) => b.authorization === 'YES' || b.authorization === 'UNKNOWN')) {
    f.push({ severity: 'FLAG', code: 'AUTH_CHECK', message: 'Authorization required or unknown for a service type' });
  }

  return { hold: f.some((x) => x.severity === 'HOLD'), findings: f };
}
