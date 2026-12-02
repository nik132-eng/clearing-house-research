import { HttpException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/** OAuth2 client-credentials login, token cached until 60s before expiry. */
@Injectable()
export class AvailityAuthService {
  private token?: string;
  private expiresAt = 0;

  constructor(private readonly config: ConfigService) {}

  async getToken(): Promise<string> {
    if (this.token && Date.now() < this.expiresAt - 60_000) return this.token;

    const body = new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: this.config.getOrThrow<string>('AVAILITY_CLIENT_ID'),
      client_secret: this.config.getOrThrow<string>('AVAILITY_CLIENT_SECRET'),
      scope: this.config.get<string>('AVAILITY_SCOPE', 'auth_extend_m2m'),
    });

    const res = await fetch(this.config.getOrThrow<string>('AVAILITY_TOKEN_URL'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });
    if (!res.ok) {
      throw new HttpException(`Availity token request failed: ${res.status}`, 502);
    }
    const json = (await res.json()) as { access_token: string; expires_in?: number };
    this.token = json.access_token;
    this.expiresAt = Date.now() + (json.expires_in ?? 300) * 1000;
    return this.token;
  }
}
