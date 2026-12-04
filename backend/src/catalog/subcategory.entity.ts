import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryColumn,
  type Relation,
} from 'typeorm';
import { Category } from './category.entity.js';
import { Product } from './product.entity.js';

@Entity({ name: 'subcategories' })
export class Subcategory {
  @PrimaryColumn({ type: 'varchar', length: 20 })
  code: string;

  @Column({ type: 'varchar', length: 20 })
  name: string;

  @ManyToOne(() => Category, (category) => category.subcategories, {
    nullable: false,
    onUpdate: 'CASCADE',
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'category_code', referencedColumnName: 'code' })
  category: Relation<Category>;

  @OneToMany(() => Product, (product) => product.subcategory)
  products: Relation<Product>[];
}
