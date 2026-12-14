import { Controller, Get, Param } from '@nestjs/common';
import { idSchema, validate } from '../common/validation.js';
import { HanbiService } from './hanbi.service.js';

@Controller('api/v1/hanbis')
export class HanbiController {
  constructor(private readonly hanbiService: HanbiService) {
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.hanbiService.get(BigInt(validate(idSchema, id)));
  }
}
