import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Category } from '../catalog/category.entity.js';
import { Product } from '../catalog/product.entity.js';
import { Subcategory } from '../catalog/subcategory.entity.js';
import { User } from '../users/user.entity.js';
import { LoadService } from './load.service.js';
import { ProductLoadRow } from './product-load-row.entity.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Category,
      Subcategory,
      Product,
      User,
      ProductLoadRow,
    ]),
  ],
  providers: [LoadService],
  exports: [LoadService],
})
export class LoadModule {}
