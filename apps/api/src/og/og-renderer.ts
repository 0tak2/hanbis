import { Injectable } from '@nestjs/common';
import sharp from 'sharp';
import { resolve } from 'node:path';
import { ConfigService } from '@nestjs/config';
import type { Configuration } from '../config.js';

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;
export const OG_TEMPLATE_VERSION = '2-pretendard';
export interface OgInput { name: string; date: string; items: string[] }
function escapeMarkup(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[char]!);
}
function shorten(value: string, length: number): string {
  const chars = Array.from(value);
  return chars.length > length ? `${chars.slice(0, length - 1).join('')}…` : value;
}

@Injectable()
export class OgRenderer {
  constructor(private readonly configService: ConfigService<Configuration, true>) {
  }

  async render(input: OgInput): Promise<Buffer> {
    const regularFont = resolve(import.meta.dirname, '../../assets/fonts/Pretendard-Regular.otf');
    const boldFont = resolve(import.meta.dirname, '../../assets/fonts/Pretendard-Bold.otf');
    const twoColumns = input.items.length > 6;
    const items = input.items.slice(0, 12).map((item) => `• ${shorten(item.replace(/\s+/g, ' '), twoColumns ? 14 : 28)}`);
    const title = await sharp({ text: { text: escapeMarkup(shorten(input.name, 28)),
      font: `${this.configService.get('OG_FONT_FAMILY', { infer: true })} Bold 64`, fontfile: boldFont, dpi: 72, rgba: true, width: 1072 } })
      .resize({ width: 1072, height: 86, fit: 'inside', withoutEnlargement: true }).png().toBuffer();
    const subtitle = await sharp({ text: { text: escapeMarkup(`${input.date}  ·  오늘의 식단`),
      font: `${this.configService.get('OG_FONT_FAMILY', { infer: true })} 30`, fontfile: regularFont, dpi: 72, rgba: true, width: 1072 } }).png().toBuffer();
    const columns = twoColumns ? [items.slice(0, 6), items.slice(6)] : [items];
    const lists = await Promise.all(columns.map((column) => sharp({ text: {
      text: escapeMarkup(column.join('\n')), font: `${this.configService.get('OG_FONT_FAMILY', { infer: true })} 32`, fontfile: regularFont, dpi: 72,
      rgba: true, width: twoColumns ? 500 : 1072, spacing: 12,
    } }).resize({ width: twoColumns ? 500 : 1072, height: 300, fit: 'inside', withoutEnlargement: true }).png().toBuffer()));
    const footer = input.items.length > 12 ? `hanbis  ·  외 ${input.items.length - 12}가지, 전체 식단은 상세 페이지에서` : 'hanbis';
    const brand = await sharp({ text: { text: escapeMarkup(footer), font: `${this.configService.get('OG_FONT_FAMILY', { infer: true })} 24`, fontfile: regularFont,
      dpi: 72, rgba: true, width: 1072 } }).png().toBuffer();
    return sharp({ create: { width: OG_WIDTH, height: OG_HEIGHT, channels: 4, background: '#f5f1e8' } })
      .composite([{ input: title, top: 48, left: 64 }, { input: subtitle, top: 148, left: 64 },
        ...lists.map((list, index) => ({ input: list, top: 216, left: index === 0 ? 64 : 636 })),
        { input: brand, top: 570, left: 64 }]).png().toBuffer();
  }
}
