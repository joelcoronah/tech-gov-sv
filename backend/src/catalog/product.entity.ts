import {
  Check,
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { Subcategory } from './subcategory.entity.js';

@Entity({ name: 'products' })
@Check('CHK_products_upc_code', `"upc_code" ~ '^[0-9]{11,12}$'`)
export class Product {
  @PrimaryGeneratedColumn('identity', {
    type: 'integer',
    generatedIdentity: 'BY DEFAULT',
  })
  id: number;

  @Column({ name: 'source_id', type: 'varchar', length: 20, nullable: true })
  sourceId: string | null;

  @Column({ name: 'upc_code', type: 'varchar', length: 12, unique: true })
  upcCode: string;

  @Column({ name: 'upc_description', type: 'varchar', length: 500 })
  upcDescription: string;

  @ManyToOne(() => Subcategory, (subcategory) => subcategory.products, {
    nullable: false,
    onUpdate: 'CASCADE',
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'subcategory_code', referencedColumnName: 'code' })
  subcategory: Relation<Subcategory>;

  @Column({ name: 'date_added', type: 'timestamptz' })
  dateAdded: Date;

  @Column({ name: 'updated_date', type: 'timestamptz' })
  updatedDate: Date;

  @Column({ name: 'added_by', type: 'varchar', length: 254 })
  addedBy: string;

  @Column({ name: 'modified_by', type: 'varchar', length: 254 })
  modifiedBy: string;

  @Column({ name: 'deleted_at', type: 'timestamptz', nullable: true })
  deletedAt: Date | null;
}
