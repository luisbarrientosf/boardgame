import { Controller, Get, Param } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CatalogService } from '../application/catalog.service';
import { CardDto } from './card.dto';

@ApiTags('cards')
@Controller('cards')
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  /** Full card catalog (public). */
  @Get()
  list(): CardDto[] {
    return this.catalog.all();
  }

  @Get(':code')
  get(@Param('code') code: string): CardDto {
    return this.catalog.get(code);
  }
}
