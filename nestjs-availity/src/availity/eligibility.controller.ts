import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { CheckEligibilityDto } from './dto/coverage-request.dto';
import { EligibilityService } from './eligibility.service';

@Controller('eligibility')
export class EligibilityController {
  constructor(private readonly eligibility: EligibilityService) {}

  /** Run a check and return the raw 271 JSON. TODO: persist request + raw + timestamp. */
  @Post('check')
  check(@Body() dto: CheckEligibilityDto) {
    return this.eligibility.check(dto);
  }

  @Get('payer/:payerId')
  payer(@Param('payerId') payerId: string) {
    return this.eligibility.payerSupported(payerId);
  }

  @Get(':identifier')
  result(@Param('identifier') identifier: string) {
    return this.eligibility.fetchResult(identifier);
  }
}
