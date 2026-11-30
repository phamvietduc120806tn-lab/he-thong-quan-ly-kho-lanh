import { IsNotEmpty, IsNumber, IsString, IsBoolean, IsOptional, IsISO8601, Min, Max } from 'class-validator';

export class IngestReadingDto {
  @IsNotEmpty()
  @IsString()
  messageId!: string;

  @IsNotEmpty()
  @IsString()
  sensorId!: string;

  @IsOptional()
  @IsString()
  gatewayId?: string;

  @IsNotEmpty()
  @IsISO8601()
  measuredAt!: string;

  @IsNotEmpty()
  @IsNumber()
  temperature!: number;

  @IsNotEmpty()
  @IsNumber()
  @Min(0)
  @Max(100)
  humidity!: number;

  @IsOptional()
  @IsBoolean()
  isBackfill?: boolean;
}

export class UpdateThresholdDto {
  @IsNotEmpty()
  @IsNumber()
  tempMin!: number;

  @IsNotEmpty()
  @IsNumber()
  tempMax!: number;

  @IsNotEmpty()
  @IsNumber()
  @Min(0)
  @Max(100)
  humidityMin!: number;

  @IsNotEmpty()
  @IsNumber()
  @Min(0)
  @Max(100)
  humidityMax!: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  gracePeriodSeconds?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  hysteresis?: number;

  @IsOptional()
  @IsString()
  reason?: string;
}

export class AcknowledgeAlertDto {
  @IsNotEmpty()
  @IsString()
  note!: string;
}

export class ResolveAlertDto {
  @IsNotEmpty()
  @IsString()
  note!: string;
}
