import { Module } from '@nestjs/common';
import { AvailityAuthService } from './availity-auth.service';
import { EligibilityService } from './eligibility.service';
import { EligibilityController } from './eligibility.controller';

@Module({
  controllers: [EligibilityController],
  providers: [AvailityAuthService, EligibilityService],
  exports: [EligibilityService],
})
export class AvailityModule {}
