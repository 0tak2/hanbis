import { Injectable, NotFoundException } from '@nestjs/common';
import { DrizzleDbProvider } from '../database/drizzle-db.provider.js';
import { HanbiReadJoinRepository, type HanbiReadRow } from './hanbi-read.join-repository.js';
import { HanbiBusinessDayRepository } from './hanbi-business-day.repository.js';
import { MenuOgImageRepository } from '../og/menu-og-image.repository.js';
import { validate } from '../common/validation.js';
import { coordinatesSchema, type CreateHanbiDto, type HanbiDto, type PatchHanbiDto } from './hanbi.dto.js';
import { HanbiRepository } from './hanbi.repository.js';
import { DailyMenuRepository } from '../menus/daily-menu.repository.js';

export function serializeHanbi(row: HanbiReadRow): HanbiDto {
  return {
    id: row.id.toString(), name: row.name, address: row.address, latitude: row.latitude,
    longitude: row.longitude, businessDays: row.businessDays, businessHours: row.businessHours, isClosed: row.isClosed,
  };
}

@Injectable()
export class HanbiService {
  constructor(
    private readonly drizzleDbProvider: DrizzleDbProvider,
    private readonly hanbiRepository: HanbiRepository,
    private readonly hanbiReadJoinRepository: HanbiReadJoinRepository,
    private readonly hanbiBusinessDayRepository: HanbiBusinessDayRepository,
    private readonly menuOgImageRepository: MenuOgImageRepository,
    private readonly dailyMenuRepository: DailyMenuRepository,
  ) {
  }

  async list(): Promise<HanbiDto[]> {
    return (await this.hanbiReadJoinRepository.list()).map(serializeHanbi);
  }

  async get(id: bigint): Promise<HanbiDto> {
    const row = await this.hanbiReadJoinRepository.findById(id);
    if (!row) {
      throw new NotFoundException('매장을 찾을 수 없습니다.');
    }
    return serializeHanbi(row);
  }

  async create(input: CreateHanbiDto): Promise<HanbiDto> {
    return this.drizzleDbProvider.withTransaction(async () => {
      const validated = validate(coordinatesSchema, input);
      const row = await this.hanbiRepository.create(validated);
      await this.hanbiBusinessDayRepository.replace(row.id, validated.businessDays ?? []);
      return this.get(row.id);
    });
  }

  async update(id: bigint, input: PatchHanbiDto): Promise<HanbiDto> {
    return this.drizzleDbProvider.withTransaction(async () => {
      const locked = await this.hanbiRepository.findById(id, true);
      const current = locked && await this.hanbiReadJoinRepository.findById(id);
      if (!current) {
        throw new NotFoundException('매장을 찾을 수 없습니다.');
      }
      validate(coordinatesSchema, { name: current.name, address: current.address, latitude: current.latitude,
        longitude: current.longitude, businessDays: current.businessDays, businessHours: current.businessHours,
        isClosed: current.isClosed, ...input });
      await this.hanbiRepository.update(id, input);
      if (input.businessDays !== undefined) {
        await this.hanbiBusinessDayRepository.replace(id, input.businessDays ?? []);
      }
      if (input.name !== undefined && input.name !== current.name) {
        await this.menuOgImageRepository.deleteForMenus((await this.dailyMenuRepository.listIds(id)).map((menu) => menu.id));
      }
      return this.get(id);
    });
  }
}
