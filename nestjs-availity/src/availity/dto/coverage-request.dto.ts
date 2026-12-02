import {
  IsArray,
  IsDateString,
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
} from 'class-validator';

/**
 * Body for POST /api/v1/coverages. See docs/field-dictionary.md for the meaning
 * and billing-system source of each field. Provider fields (NPI, TIN, submitter) are
 * filled from config by the service, so the caller only sends patient data.
 */
export class CheckEligibilityDto {
  @IsString() @IsNotEmpty() payerIdentifier: string;
  /** Exactly as printed on the card, including any letter prefix. */
  @IsString() @IsNotEmpty() memberIdentifier: string;
  @IsString() @IsNotEmpty() patientFirstName: string;
  @IsString() @IsNotEmpty() patientLastName: string;
  /** YYYY-MM-DD */
  @IsDateString() patientBirthDate: string;
  @IsString() patientGender: string; // "Male" | "Female" in the sandbox samples
  @IsString() @Length(2, 2) patientState: string;
  /** Date of service, YYYY-MM-DD. */
  @IsDateString() asOfDate: string;
  /** X12 code: 18 self, 01 spouse, 19 child, G8 other. */
  @IsString() subscriberRelationshipCode: string;
  /** X12 service type codes, e.g. ["30"]. */
  @IsArray() @IsString({ each: true }) serviceTypes: string[];
  @IsOptional() @IsArray() @IsString({ each: true }) procedureCodes?: string[];
  /** CMS place of service, e.g. "11", "22", "24". */
  @IsString() placeOfServiceCode: string;
  @IsOptional() @IsString() providerType?: string; // sample: "Professional"
}
