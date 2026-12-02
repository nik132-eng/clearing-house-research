import { HttpException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AvailityAuthService } from './availity-auth.service';
import { CheckEligibilityDto } from './dto/coverage-request.dto';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

@Injectable()
export class EligibilityService {
  private readonly log = new Logger(EligibilityService.name);

  constructor(
    private readonly auth: AvailityAuthService,
    private readonly config: ConfigService,
  ) {}

  private async call(method: 'GET' | 'POST', path: string, body?: unknown) {
    const token = await this.auth.getToken();
    const res = await fetch(`${this.config.getOrThrow<string>('AVAILITY_BASE_URL')}${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    const json = text ? JSON.parse(text) : null;
    return { status: res.status, headers: res.headers, json };
  }

  /** Step 2: does the payer support eligibility? */
  async payerSupported(payerIdentifier: string) {
    const r = await this.call('GET', `/api/v1/payer-list?payerIdentifier=${encodeURIComponent(payerIdentifier)}`);
    if (r.status >= 400) throw new HttpException(r.json ?? 'payer-list failed', r.status);
    return r.json;
  }

  /** Step 3: POST /coverages. Returns the inquiry identifier. */
  async submit(dto: CheckEligibilityDto): Promise<string> {
    const body = {
      ...dto,
      providerNpi: this.config.getOrThrow<string>('PROVIDER_NPI'),
      providerTaxIdentifier: this.config.getOrThrow<string>('PROVIDER_TIN'),
      providerLastName: this.config.getOrThrow<string>('PROVIDER_NAME'),
      submitterIdentifier: this.config.getOrThrow<string>('AVAILITY_SUBMITTER_ID'),
      providerType: dto.providerType ?? 'Professional',
    };
    const r = await this.call('POST', '/api/v1/coverages', body);
    if (r.status >= 400) throw new HttpException(r.json ?? 'coverage submit failed', r.status);

    // Availity docs: the initial response is { coverages: [{ id, customerId, status, statusCode, ... }] }.
    // Fallbacks cover the Extend sandbox in case its shape differs (confirm with a real response).
    const id =
      r.json?.coverages?.[0]?.id ?? r.json?.id ?? r.json?.identifier ?? r.headers.get('location')?.split('/').pop();
    if (!id) throw new HttpException('No identifier in coverage response', 502);
    return String(id);
  }

  /** Step 4: GET /coverages/{id}, polled until complete. Returns the raw 271 JSON. */
  async fetchResult(identifier: string, timeoutMs = 60_000, intervalMs = 2_000) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const r = await this.call('GET', `/api/v1/coverages/${encodeURIComponent(identifier)}`);
      if (r.status >= 400) throw new HttpException(r.json ?? 'coverage fetch failed', r.status);
      // Availity docs: statusCode "0" / status "In Progress" means keep polling with the same id.
      // Every poll counts toward the transaction limit, so keep the interval modest.
      const cov = r.json?.coverages?.[0] ?? r.json;
      const statusCode = String(cov?.statusCode ?? '');
      const status = String(cov?.status ?? '').toUpperCase().replace(/[\s_]/g, '');
      const pending = r.status === 202 || statusCode === '0' || ['INPROGRESS', 'PENDING'].includes(status);
      if (!pending) return r.json;
      await sleep(intervalMs);
    }
    throw new HttpException(`Coverage ${identifier} still pending after ${timeoutMs}ms`, 504);
  }

  async check(dto: CheckEligibilityDto) {
    const identifier = await this.submit(dto);
    this.log.log(`coverage inquiry ${identifier} submitted`);
    const raw = await this.fetchResult(identifier);
    return { identifier, raw };
  }
}
