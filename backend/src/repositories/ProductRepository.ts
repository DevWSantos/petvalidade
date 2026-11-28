import { Pool } from 'pg';
import { Product } from '../domain/types';
import { BulkImportResult, BulkProductInput, IProductRepository, PaginatedProducts } from './interfaces';

export class ProductRepository implements IProductRepository {
  constructor(private readonly db: Pool) {}

  async findAll(search?: string): Promise<Product[]> {
    if (search && search.trim().length > 0) {
      const term = `%${search.trim()}%`;
      const result = await this.db.query<Product>(
        `SELECT * FROM products WHERE is_active = TRUE AND (barcode ILIKE $1 OR name ILIKE $1 OR brand ILIKE $1 OR category ILIKE $1) ORDER BY name ASC LIMIT 100`,
        [term]
      );
      return result.rows;
    }
    const result = await this.db.query<Product>(`SELECT * FROM products WHERE is_active = TRUE ORDER BY name ASC LIMIT 200`);
    return result.rows;
  }

  async findPaginated(search?: string, page = 1, limit = 50): Promise<PaginatedProducts> {
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(200, Math.max(1, limit));
    const offset = (safePage - 1) * safeLimit;

    const conditions: string[] = ['is_active = TRUE'];
    const values: unknown[] = [];

    if (search && search.trim().length > 0) {
      const words = search.trim().split(/\s+/).filter(Boolean).slice(0, 5);
      for (const word of words) {
        values.push(`%${word}%`);
        const idx = values.length;
        conditions.push(`(barcode ILIKE $${idx} OR name ILIKE $${idx} OR brand ILIKE $${idx} OR category ILIKE $${idx})`);
      }
    }

    const whereSql = conditions.join(' AND ');
    const [countRes, itemsRes] = await Promise.all([
      this.db.query<{ total: number }>(`SELECT COUNT(*)::int AS total FROM products WHERE ${whereSql}`, values),
      this.db.query<Product>(
        `SELECT * FROM products WHERE ${whereSql} ORDER BY name ASC LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
        [...values, safeLimit, offset]
      )
    ]);

    const total = countRes.rows[0]?.total || 0;
    return { items: itemsRes.rows, total, page: safePage, totalPages: Math.max(1, Math.ceil(total / safeLimit)) };
  }

  async findById(id: string): Promise<Product | null> {
    const result = await this.db.query<Product>(`SELECT * FROM products WHERE id = $1`, [id]);
    return result.rows[0] || null;
  }

  async findByBarcode(barcode: string): Promise<Product | null> {
    const result = await this.db.query<Product>(`SELECT * FROM products WHERE barcode = $1 AND is_active = TRUE`, [barcode.trim()]);
    return result.rows[0] || null;
  }

  async create(data: { barcode: string; name: string; category: string; brand: string; unit: string; alert_days_before: number; created_by: string }): Promise<Product> {
    const result = await this.db.query<Product>(
      `INSERT INTO products (barcode, name, category, brand, unit, alert_days_before, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [data.barcode.trim(), data.name.trim(), data.category.trim(), data.brand.trim(), data.unit.trim().toUpperCase(), data.alert_days_before, data.created_by]
    );
    return result.rows[0];
  }

  async update(id: string, data: Partial<Pick<Product, 'name' | 'category' | 'brand' | 'unit' | 'alert_days_before' | 'is_active'>>): Promise<Product | null> {
    const fields: string[] = [];
    const values: unknown[] = [];
    let idx = 1;
    const allowedKeys: Array<keyof typeof data> = ['name', 'category', 'brand', 'unit', 'alert_days_before', 'is_active'];
    for (const key of allowedKeys) {
      if (data[key] !== undefined) { fields.push(`${key} = $${idx++}`); values.push(data[key]); }
    }
    if (fields.length === 0) return this.findById(id);
    values.push(id);
    const result = await this.db.query<Product>(`UPDATE products SET ${fields.join(', ')} WHERE id = $${idx} RETURNING *`, values);
    return result.rows[0] || null;
  }

  async bulkUpsert(items: BulkProductInput[], mode: 'skip' | 'update', createdBy: string): Promise<BulkImportResult> {
    const dedupMap = new Map<string, BulkProductInput>();
    for (const item of items) {
      const code = item.barcode.trim();
      if (!code) continue;
      if (mode === 'update' || !dedupMap.has(code)) {
        dedupMap.set(code, {
          barcode: code,
          name: item.name.trim(),
          category: item.category.trim(),
          brand: item.brand.trim(),
          unit: item.unit.trim().toUpperCase(),
          alert_days_before: item.alert_days_before
        });
      }
    }

    const uniqueItems = Array.from(dedupMap.values());
    const duplicatesInBatch = items.length - uniqueItems.length;
    if (uniqueItems.length === 0) {
      return { received: items.length, inserted: 0, updated: 0, skipped: items.length };
    }

    const client = await this.db.connect();
    let inserted = 0;
    let updated = 0;
    let skipped = duplicatesInBatch;

    try {
      await client.query('BEGIN');
      const CHUNK_SIZE = 1000;

      for (let i = 0; i < uniqueItems.length; i += CHUNK_SIZE) {
        const chunk = uniqueItems.slice(i, i + CHUNK_SIZE);
        const barcodes = chunk.map((c) => c.barcode);
        const names = chunk.map((c) => c.name);
        const categories = chunk.map((c) => c.category);
        const brands = chunk.map((c) => c.brand);
        const units = chunk.map((c) => c.unit);
        const alerts = chunk.map((c) => c.alert_days_before);

        if (mode === 'update') {
          const res = await client.query<{ is_inserted: boolean }>(
            `INSERT INTO products (barcode, name, category, brand, unit, alert_days_before, created_by)
             SELECT u.barcode, u.name, u.category, u.brand, u.unit, u.alert_days_before, $7::uuid
             FROM UNNEST($1::text[], $2::text[], $3::text[], $4::text[], $5::text[], $6::int[])
               AS u(barcode, name, category, brand, unit, alert_days_before)
             ON CONFLICT (barcode) DO UPDATE SET
               name = EXCLUDED.name,
               category = EXCLUDED.category,
               brand = EXCLUDED.brand,
               unit = EXCLUDED.unit,
               alert_days_before = EXCLUDED.alert_days_before,
               is_active = TRUE
             RETURNING (xmax = 0) AS is_inserted`,
            [barcodes, names, categories, brands, units, alerts, createdBy]
          );
          const chunkInserted = res.rows.filter((r) => r.is_inserted).length;
          inserted += chunkInserted;
          updated += res.rows.length - chunkInserted;
        } else {
          const res = await client.query<{ id: string }>(
            `INSERT INTO products (barcode, name, category, brand, unit, alert_days_before, created_by)
             SELECT u.barcode, u.name, u.category, u.brand, u.unit, u.alert_days_before, $7::uuid
             FROM UNNEST($1::text[], $2::text[], $3::text[], $4::text[], $5::text[], $6::int[])
               AS u(barcode, name, category, brand, unit, alert_days_before)
             ON CONFLICT (barcode) DO NOTHING
             RETURNING id`,
            [barcodes, names, categories, brands, units, alerts, createdBy]
          );
          inserted += res.rows.length;
          skipped += chunk.length - res.rows.length;
        }
      }

      await client.query('COMMIT');
      return { received: items.length, inserted, updated, skipped };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }
}
