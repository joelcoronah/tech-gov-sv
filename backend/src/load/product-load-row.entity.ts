import {
  Check,
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  type Relation,
} from 'typeorm';
import { Product } from '../catalog/product.entity.js';

@Entity({ name: 'product_load_rows' })
@Check(
  'CHK_product_load_rows_disposition',
  `"disposition" IN ('loaded', 'duplicate_exact', 'duplicate_upc_conflict', 'invalid')`,
)
export class ProductLoadRow {
  @PrimaryColumn({ name: 'line_number', type: 'integer' })
  lineNumber: number;

  @Column({ name: 'raw_line', type: 'text' })
  rawLine: string;

  @Column({ name: 'source_id', type: 'varchar', length: 20, nullable: true })
  sourceId: string | null;

  @Column({ type: 'varchar', length: 40 })
  disposition: string;

  @Column({ type: 'text', nullable: true })
  reasons: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @ManyToOne(() => Product, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'product_id', referencedColumnName: 'id' })
  product: Relation<Product> | null;
}
