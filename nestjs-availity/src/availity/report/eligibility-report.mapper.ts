import { NotImplementedException } from '@nestjs/common';
import { EligibilityReport } from './eligibility-report.model';

/**
 * TODO: map the raw GET /coverages/{identifier} JSON to EligibilityReport.
 *
 * Not implemented on purpose: the sandbox bundle has no saved responses, so the
 * real field paths are unknown. Capture one response per scenario (active,
 * terminated, not found, procedure-specific), then write this against them.
 * See docs/eligibility-guide.md, "Open items".
 */
export function normalizeCoverage(_raw: unknown, _identifier: string): EligibilityReport {
  throw new NotImplementedException('normalizeCoverage needs a real sandbox response to map from');
}
