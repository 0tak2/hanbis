import { Controller, Get, Param } from '@nestjs/common';
import { idSchema, validate } from '../common/validation.js';
import { HanbiService } from './hanbi.service.js';

@Controller('api/hanbis')
export class HanbiController
{
  constructor(private readonly hanbis: HanbiService)
  {
  }

  @Get(':id')
  get(@Param('id') id: string)
  {
    return this.hanbis.get(BigInt(validate(idSchema, id)));
  }
}
