import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AvailityModule } from './availity/availity.module';

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true }), AvailityModule],
})
export class AppModule {}
