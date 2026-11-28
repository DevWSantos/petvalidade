import { Pool } from 'pg';
import { BatchStatus, BatchWithProduct, ExpirationBatch } from '../domain/types';
import { BatchFilter, IBatchRepository, MonthMetricComparison, ReportAnalytics } from './interfaces';

const BATCH_SELECT = `
  SELECT
    eb.id, eb.product_id, TO_CHAR(eb.expiration_date, 'YYYY-MM-DD') AS expiration_date,
    eb.quantity, eb.aisle_location, eb.status, eb.notes, eb.created_by, eb.updated_by, eb.created_at, eb.updated_at,
    p.name AS product_name, p.barcode, p.category, p.brand, p.unit, p.alert_days_before,
    u.name AS created_by_name,
    (eb.expiration_date - CURRENT_DATE)::INTEGER AS days_remaining,
    CASE
      WHEN (eb.expiration_date - CURRENT_DATE) < 0 THEN 'EXPIRED'
      WHEN (eb.expiration_date - CURRENT_DATE) <= 30 THEN 'CRITICAL'
      WHEN (eb.expiration_date - CURRENT_DATE) <= 120 THEN 'WARNING'
      ELSE 'SAFE'
    END AS urgency_level
  FROM expiration_batches eb
  INNER JOIN products p ON p.id = eb.product_id
  LEFT JOIN users u ON u.id = eb.created_by
`;

function buildComparison(current: number, previous: number): MonthMetricComparison {
  if (previous === 0 && current === 0) {
    return { current, previous, changePercent: 0 };
  }
  if (previous === 0) {
    return { current, previous, changePercent: null };
  }
  return {
    current,
    previous,
    changePercent: Number((((current - previous) / previous) * 100).toFixed(1))
  };
}

export class BatchRepository implements IBatchRepository {
  constructor(private readonly db: Pool) {}

  async findAll(filter: BatchFilter): Promise<BatchWithProduct[]> {
    const conditions: string[] = ['1=1'];
    const values: unknown[] = [];
    let idx = 1;

    if (filter.status) {
      conditions.push(`eb.status = $${idx++}`);
      values.push(filter.status);
    } else {
      conditions.push(`eb.status IN ('ACTIVE', 'PROMOTION')`);
    }
    if (filter.search && filter.search.trim()) {
      conditions.push(`(p.name ILIKE $${idx} OR p.barcode ILIKE $${idx} OR eb.aisle_location ILIKE $${idx})`);
      values.push(`%${filter.search.trim()}%`);
      idx++;
    }
    if (filter.category) { conditions.push(`p.category = $${idx++}`); values.push(filter.category); }
    if (filter.startDate) { conditions.push(`eb.expiration_date >= $${idx++}`); values.push(filter.startDate); }
    if (filter.endDate) { conditions.push(`eb.expiration_date <= $${idx++}`); values.push(filter.endDate); }
    if (filter.urgency) {
      if (filter.urgency === 'EXPIRED') conditions.push(`(eb.expiration_date - CURRENT_DATE) < 0`);
      else if (filter.urgency === 'CRITICAL') conditions.push(`(eb.expiration_date - CURRENT_DATE) BETWEEN 0 AND 30`);
      else if (filter.urgency === 'WARNING') conditions.push(`(eb.expiration_date - CURRENT_DATE) BETWEEN 31 AND 120`);
      else if (filter.urgency === 'SAFE') conditions.push(`(eb.expiration_date - CURRENT_DATE) > 120`);
    }

    const sql = `${BATCH_SELECT} WHERE ${conditions.join(' AND ')} ORDER BY eb.expiration_date ASC, p.name ASC LIMIT 300`;
    const result = await this.db.query<BatchWithProduct>(sql, values);
    return result.rows;
  }

  async findById(id: string): Promise<BatchWithProduct | null> {
    const result = await this.db.query<BatchWithProduct>(`${BATCH_SELECT} WHERE eb.id = $1`, [id]);
    return result.rows[0] || null;
  }

  async findByProductAndDate(productId: string, expirationDate: string): Promise<ExpirationBatch | null> {
    const result = await this.db.query<ExpirationBatch>(
      `SELECT id, product_id, TO_CHAR(expiration_date, 'YYYY-MM-DD') AS expiration_date,
              quantity, aisle_location, status, notes, created_by, updated_by, created_at, updated_at
       FROM expiration_batches WHERE product_id = $1 AND expiration_date = $2`,
      [productId, expirationDate]
    );
    return result.rows[0] || null;
  }

  async create(data: { product_id: string; expiration_date: string; quantity: number; aisle_location?: string; notes?: string; created_by: string }): Promise<ExpirationBatch> {
    const aisle = data.aisle_location?.trim() || 'Não informado';
    const result = await this.db.query<ExpirationBatch>(
      `INSERT INTO expiration_batches (product_id, expiration_date, quantity, aisle_location, notes, created_by)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, product_id, TO_CHAR(expiration_date, 'YYYY-MM-DD') AS expiration_date,
                 quantity, aisle_location, status, notes, created_by, updated_by, created_at, updated_at`,
      [data.product_id, data.expiration_date, data.quantity, aisle, data.notes || null, data.created_by]
    );
    return result.rows[0];
  }

  async update(id: string, data: { quantity?: number; aisle_location?: string; status?: BatchStatus; notes?: string | null; updated_by: string }): Promise<ExpirationBatch | null> {
    const fields: string[] = [`updated_by = $1`];
    const values: unknown[] = [data.updated_by];
    let idx = 2;
    if (data.quantity !== undefined) { fields.push(`quantity = $${idx++}`); values.push(data.quantity); }
    if (data.aisle_location !== undefined) { fields.push(`aisle_location = $${idx++}`); values.push(data.aisle_location); }
    if (data.status !== undefined) { fields.push(`status = $${idx++}`); values.push(data.status); }
    if (data.notes !== undefined) { fields.push(`notes = $${idx++}`); values.push(data.notes); }
    values.push(id);
    const result = await this.db.query<ExpirationBatch>(
      `UPDATE expiration_batches SET ${fields.join(', ')} WHERE id = $${idx}
       RETURNING id, product_id, TO_CHAR(expiration_date, 'YYYY-MM-DD') AS expiration_date,
                 quantity, aisle_location, status, notes, created_by, updated_by, created_at, updated_at`,
      values
    );
    return result.rows[0] || null;
  }

  async incrementQuantity(id: string, addQuantity: number, updatedBy: string): Promise<ExpirationBatch | null> {
    const result = await this.db.query<ExpirationBatch>(
      `UPDATE expiration_batches
       SET quantity = quantity + $1,
           status = CASE WHEN status IN ('REMOVED', 'EXPIRED_DISCARDED') THEN 'ACTIVE' ELSE status END,
           updated_by = $2
       WHERE id = $3
       RETURNING id, product_id, TO_CHAR(expiration_date, 'YYYY-MM-DD') AS expiration_date,
                 quantity, aisle_location, status, notes, created_by, updated_by, created_at, updated_at`,
      [addQuantity, updatedBy, id]
    );
    return result.rows[0] || null;
  }

  async getDashboardSummary() {
    const result = await this.db.query<{ expired: string; critical: string; warning: string; safe: string; total_units: string }>(`
      SELECT
        COUNT(*) FILTER (WHERE (eb.expiration_date - CURRENT_DATE) < 0) AS expired,
        COUNT(*) FILTER (WHERE (eb.expiration_date - CURRENT_DATE) BETWEEN 0 AND 30) AS critical,
        COUNT(*) FILTER (WHERE (eb.expiration_date - CURRENT_DATE) BETWEEN 31 AND 120) AS warning,
        COUNT(*) FILTER (WHERE (eb.expiration_date - CURRENT_DATE) > 120) AS safe,
        COALESCE(SUM(eb.quantity), 0) AS total_units
      FROM expiration_batches eb WHERE eb.status IN ('ACTIVE', 'PROMOTION')
    `);
    const row = result.rows[0];
    return { expired: Number(row.expired), critical: Number(row.critical), warning: Number(row.warning), safe: Number(row.safe), totalUnits: Number(row.total_units) };
  }

  async getAnalytics(month: string, category?: string): Promise<ReportAnalytics> {
    const monthDate = `${month}-01`;
    const catParam = category && category.trim() ? category.trim() : null;

    const [
      categoriesRes,
      comparisonRes,
      auditsRes,
      trendRes,
      urgencyRes,
      categoryBreakdownRes,
      statusRes,
      locationRes,
      breakageRes
    ] = await Promise.all([
      this.db.query<{ category: string }>(`SELECT DISTINCT category FROM products WHERE is_active = TRUE ORDER BY category ASC`),
      this.db.query<{
        prev_month: string;
        curr_exp_units: number;
        prev_exp_units: number;
        curr_exp_batches: number;
        prev_exp_batches: number;
        curr_reg_units: number;
        prev_reg_units: number;
        curr_promo_units: number;
        prev_promo_units: number;
        curr_disc_units: number;
        prev_disc_units: number;
      }>(
        `WITH bounds AS (
           SELECT
             date_trunc('month', $1::date)::date AS curr_start,
             (date_trunc('month', $1::date) + interval '1 month - 1 day')::date AS curr_end,
             (date_trunc('month', $1::date) - interval '1 month')::date AS prev_start,
             (date_trunc('month', $1::date) - interval '1 day')::date AS prev_end
         )
         SELECT
           TO_CHAR(b.prev_start, 'YYYY-MM') AS prev_month,
           COALESCE(SUM(eb.quantity) FILTER (WHERE eb.expiration_date BETWEEN b.curr_start AND b.curr_end), 0)::int AS curr_exp_units,
           COALESCE(SUM(eb.quantity) FILTER (WHERE eb.expiration_date BETWEEN b.prev_start AND b.prev_end), 0)::int AS prev_exp_units,
           COUNT(eb.id) FILTER (WHERE eb.expiration_date BETWEEN b.curr_start AND b.curr_end)::int AS curr_exp_batches,
           COUNT(eb.id) FILTER (WHERE eb.expiration_date BETWEEN b.prev_start AND b.prev_end)::int AS prev_exp_batches,
           COALESCE(SUM(eb.quantity) FILTER (WHERE eb.created_at::date BETWEEN b.curr_start AND b.curr_end), 0)::int AS curr_reg_units,
           COALESCE(SUM(eb.quantity) FILTER (WHERE eb.created_at::date BETWEEN b.prev_start AND b.prev_end), 0)::int AS prev_reg_units,
           COALESCE(SUM(eb.quantity) FILTER (WHERE eb.status = 'PROMOTION' AND COALESCE(eb.updated_at::date, eb.created_at::date) BETWEEN b.curr_start AND b.curr_end), 0)::int AS curr_promo_units,
           COALESCE(SUM(eb.quantity) FILTER (WHERE eb.status = 'PROMOTION' AND COALESCE(eb.updated_at::date, eb.created_at::date) BETWEEN b.prev_start AND b.prev_end), 0)::int AS prev_promo_units,
           COALESCE(SUM(eb.quantity) FILTER (WHERE eb.status = 'EXPIRED_DISCARDED' AND COALESCE(eb.updated_at::date, eb.expiration_date) BETWEEN b.curr_start AND b.curr_end), 0)::int AS curr_disc_units,
           COALESCE(SUM(eb.quantity) FILTER (WHERE eb.status = 'EXPIRED_DISCARDED' AND COALESCE(eb.updated_at::date, eb.expiration_date) BETWEEN b.prev_start AND b.prev_end), 0)::int AS prev_disc_units
         FROM bounds b
         LEFT JOIN expiration_batches eb ON 1=1
         LEFT JOIN products p ON p.id = eb.product_id
         WHERE ($2::text IS NULL OR p.category = $2::text OR eb.id IS NULL)
         GROUP BY b.prev_start`,
        [monthDate, catParam]
      ),
      this.db.query<{ curr_audits: number; prev_audits: number; curr_div: number; prev_div: number }>(
        `WITH bounds AS (
           SELECT
             date_trunc('month', $1::date)::date AS curr_start,
             (date_trunc('month', $1::date) + interval '1 month - 1 day')::date AS curr_end,
             (date_trunc('month', $1::date) - interval '1 month')::date AS prev_start,
             (date_trunc('month', $1::date) - interval '1 day')::date AS prev_end
         )
         SELECT
           COUNT(ia.id) FILTER (WHERE ia.audited_at::date BETWEEN b.curr_start AND b.curr_end)::int AS curr_audits,
           COUNT(ia.id) FILTER (WHERE ia.audited_at::date BETWEEN b.prev_start AND b.prev_end)::int AS prev_audits,
           COALESCE(SUM(ABS(ia.divergence)) FILTER (WHERE ia.audited_at::date BETWEEN b.curr_start AND b.curr_end), 0)::int AS curr_div,
           COALESCE(SUM(ABS(ia.divergence)) FILTER (WHERE ia.audited_at::date BETWEEN b.prev_start AND b.prev_end), 0)::int AS prev_div
         FROM bounds b
         LEFT JOIN inventory_audits ia ON 1=1
         LEFT JOIN expiration_batches eb ON eb.id = ia.batch_id
         LEFT JOIN products p ON p.id = eb.product_id
         WHERE ($2::text IS NULL OR p.category = $2::text OR ia.id IS NULL)`,
        [monthDate, catParam]
      ),
      this.db.query<{
        month: string;
        label: string;
        active_units: number;
        promotion_units: number;
        discarded_units: number;
        total_units: number;
        total_batches: number;
      }>(
        `WITH months AS (
           SELECT generate_series(
             date_trunc('month', $1::date) - interval '5 months',
             date_trunc('month', $1::date),
             interval '1 month'
           )::date AS month_start
         )
         SELECT
           TO_CHAR(m.month_start, 'YYYY-MM') AS month,
           TO_CHAR(m.month_start, 'MM/YYYY') AS label,
           COALESCE(SUM(eb.quantity) FILTER (WHERE eb.status = 'ACTIVE'), 0)::int AS active_units,
           COALESCE(SUM(eb.quantity) FILTER (WHERE eb.status = 'PROMOTION'), 0)::int AS promotion_units,
           COALESCE(SUM(eb.quantity) FILTER (WHERE eb.status = 'EXPIRED_DISCARDED'), 0)::int AS discarded_units,
           COALESCE(SUM(eb.quantity), 0)::int AS total_units,
           COUNT(eb.id)::int AS total_batches
         FROM months m
         LEFT JOIN expiration_batches eb
           ON date_trunc('month', eb.expiration_date)::date = m.month_start
           AND ($2::text IS NULL OR EXISTS (SELECT 1 FROM products p WHERE p.id = eb.product_id AND p.category = $2::text))
         GROUP BY m.month_start
         ORDER BY m.month_start ASC`,
        [monthDate, catParam]
      ),
      this.db.query<{ urgency: 'EXPIRED' | 'CRITICAL' | 'WARNING' | 'SAFE'; batches: number; units: number }>(
        `SELECT
           CASE
             WHEN (eb.expiration_date - CURRENT_DATE) < 0 THEN 'EXPIRED'
             WHEN (eb.expiration_date - CURRENT_DATE) <= 30 THEN 'CRITICAL'
             WHEN (eb.expiration_date - CURRENT_DATE) <= 120 THEN 'WARNING'
             ELSE 'SAFE'
           END AS urgency,
           COUNT(*)::int AS batches,
           COALESCE(SUM(eb.quantity), 0)::int AS units
         FROM expiration_batches eb
         INNER JOIN products p ON p.id = eb.product_id
         WHERE eb.status IN ('ACTIVE', 'PROMOTION')
           AND ($1::text IS NULL OR p.category = $1::text)
         GROUP BY 1`,
        [catParam]
      ),
      this.db.query<{
        category: string;
        batches: number;
        total_units: number;
        expired_units: number;
        critical_units: number;
        warning_units: number;
        safe_units: number;
      }>(
        `SELECT
           p.category,
           COUNT(*)::int AS batches,
           COALESCE(SUM(eb.quantity), 0)::int AS total_units,
           COALESCE(SUM(eb.quantity) FILTER (WHERE (eb.expiration_date - CURRENT_DATE) < 0), 0)::int AS expired_units,
           COALESCE(SUM(eb.quantity) FILTER (WHERE (eb.expiration_date - CURRENT_DATE) BETWEEN 0 AND 30), 0)::int AS critical_units,
           COALESCE(SUM(eb.quantity) FILTER (WHERE (eb.expiration_date - CURRENT_DATE) BETWEEN 31 AND 120), 0)::int AS warning_units,
           COALESCE(SUM(eb.quantity) FILTER (WHERE (eb.expiration_date - CURRENT_DATE) > 120), 0)::int AS safe_units
         FROM expiration_batches eb
         INNER JOIN products p ON p.id = eb.product_id
         WHERE eb.status IN ('ACTIVE', 'PROMOTION')
           AND ($1::text IS NULL OR p.category = $1::text)
         GROUP BY p.category
         ORDER BY total_units DESC`,
        [catParam]
      ),
      this.db.query<{ status: BatchStatus; batches: number; units: number }>(
        `SELECT eb.status, COUNT(*)::int AS batches, COALESCE(SUM(eb.quantity), 0)::int AS units
         FROM expiration_batches eb
         INNER JOIN products p ON p.id = eb.product_id
         WHERE ($1::text IS NULL OR p.category = $1::text)
         GROUP BY eb.status
         ORDER BY units DESC`,
        [catParam]
      ),
      this.db.query<{ location: string; batches: number; total_units: number; urgent_units: number }>(
        `SELECT
           eb.aisle_location AS location,
           COUNT(*)::int AS batches,
           COALESCE(SUM(eb.quantity), 0)::int AS total_units,
           COALESCE(SUM(eb.quantity) FILTER (WHERE (eb.expiration_date - CURRENT_DATE) <= 30), 0)::int AS urgent_units
         FROM expiration_batches eb
         INNER JOIN products p ON p.id = eb.product_id
         WHERE eb.status IN ('ACTIVE', 'PROMOTION')
           AND ($1::text IS NULL OR p.category = $1::text)
         GROUP BY eb.aisle_location
         ORDER BY urgent_units DESC, total_units DESC
         LIMIT 10`,
        [catParam]
      ),
      this.db.query<{
        product_id: string;
        barcode: string;
        product_name: string;
        brand: string;
        category: string;
        unit: string;
        curr_expired: number;
        curr_divergence: number;
        curr_total: number;
        prev_total: number;
      }>(
        `WITH bounds AS (
           SELECT
             date_trunc('month', $1::date)::date AS curr_start,
             (date_trunc('month', $1::date) + interval '1 month - 1 day')::date AS curr_end,
             (date_trunc('month', $1::date) - interval '1 month')::date AS prev_start,
             (date_trunc('month', $1::date) - interval '1 day')::date AS prev_end
         ),
         loss_events AS (
           SELECT
             eb.product_id,
             ia.audited_at::date AS event_date,
             CASE WHEN ia.action_taken = 'REMOVED_EXPIRED' THEN GREATEST(ia.expected_quantity, ia.counted_quantity) ELSE 0 END AS expired_units,
             CASE WHEN ia.action_taken <> 'REMOVED_EXPIRED' AND ia.divergence < 0 THEN ABS(ia.divergence) ELSE 0 END AS divergence_units
           FROM inventory_audits ia
           INNER JOIN expiration_batches eb ON eb.id = ia.batch_id
           WHERE ia.action_taken = 'REMOVED_EXPIRED' OR ia.divergence < 0

           UNION ALL

           SELECT
             eb.product_id,
             COALESCE(eb.updated_at::date, eb.expiration_date) AS event_date,
             eb.quantity AS expired_units,
             0 AS divergence_units
           FROM expiration_batches eb
           WHERE eb.status = 'EXPIRED_DISCARDED'
             AND eb.quantity > 0
             AND NOT EXISTS (
               SELECT 1 FROM inventory_audits ia
               WHERE ia.batch_id = eb.id AND ia.action_taken = 'REMOVED_EXPIRED'
             )

           UNION ALL

           SELECT
             eb.product_id,
             eb.expiration_date AS event_date,
             eb.quantity AS expired_units,
             0 AS divergence_units
           FROM expiration_batches eb
           WHERE eb.status IN ('ACTIVE', 'PROMOTION')
             AND eb.expiration_date < CURRENT_DATE
         )
         SELECT
           p.id AS product_id,
           p.barcode,
           p.name AS product_name,
           p.brand,
           p.category,
           p.unit,
           COALESCE(SUM(le.expired_units) FILTER (WHERE le.event_date BETWEEN b.curr_start AND b.curr_end), 0)::int AS curr_expired,
           COALESCE(SUM(le.divergence_units) FILTER (WHERE le.event_date BETWEEN b.curr_start AND b.curr_end), 0)::int AS curr_divergence,
           COALESCE(SUM(le.expired_units + le.divergence_units) FILTER (WHERE le.event_date BETWEEN b.curr_start AND b.curr_end), 0)::int AS curr_total,
           COALESCE(SUM(le.expired_units + le.divergence_units) FILTER (WHERE le.event_date BETWEEN b.prev_start AND b.prev_end), 0)::int AS prev_total
         FROM loss_events le
         CROSS JOIN bounds b
         INNER JOIN products p ON p.id = le.product_id
         WHERE ($2::text IS NULL OR p.category = $2::text)
           AND le.event_date BETWEEN b.prev_start AND b.curr_end
         GROUP BY p.id, p.barcode, p.name, p.brand, p.category, p.unit
         HAVING COALESCE(SUM(le.expired_units + le.divergence_units) FILTER (WHERE le.event_date BETWEEN b.curr_start AND b.curr_end), 0) > 0
             OR COALESCE(SUM(le.expired_units + le.divergence_units) FILTER (WHERE le.event_date BETWEEN b.prev_start AND b.prev_end), 0) > 0
         ORDER BY curr_total DESC, prev_total DESC, p.name ASC
         LIMIT 200`,
        [monthDate, catParam]
      )
    ]);

    const comp = comparisonRes.rows[0] || {
      prev_month: '',
      curr_exp_units: 0,
      prev_exp_units: 0,
      curr_exp_batches: 0,
      prev_exp_batches: 0,
      curr_reg_units: 0,
      prev_reg_units: 0,
      curr_promo_units: 0,
      prev_promo_units: 0,
      curr_disc_units: 0,
      prev_disc_units: 0
    };
    const aud = auditsRes.rows[0] || { curr_audits: 0, prev_audits: 0, curr_div: 0, prev_div: 0 };

    const sixMonthTrend = trendRes.rows.map((row, idx, arr) => {
      const prevRow = idx > 0 ? arr[idx - 1] : null;
      return {
        month: row.month,
        label: row.label,
        activeUnits: row.active_units,
        promotionUnits: row.promotion_units,
        discardedUnits: row.discarded_units,
        totalUnits: row.total_units,
        totalBatches: row.total_batches,
        momChangePercent: prevRow ? buildComparison(row.total_units, prevRow.total_units).changePercent : null
      };
    });

    const urgencyMap = new Map(urgencyRes.rows.map((r) => [r.urgency, r]));
    const activeTotalUnits = urgencyRes.rows.reduce((acc, r) => acc + r.units, 0);
    const urgencyOrder: Array<'EXPIRED' | 'CRITICAL' | 'WARNING' | 'SAFE'> = ['EXPIRED', 'CRITICAL', 'WARNING', 'SAFE'];

    const byUrgency = urgencyOrder.map((u) => {
      const found = urgencyMap.get(u) || { urgency: u, batches: 0, units: 0 };
      return {
        urgency: u,
        batches: found.batches,
        units: found.units,
        percentOfUnits: activeTotalUnits > 0 ? Number(((found.units / activeTotalUnits) * 100).toFixed(1)) : 0
      };
    });

    const catTotalUnits = categoryBreakdownRes.rows.reduce((acc, r) => acc + r.total_units, 0);
    const byCategory = categoryBreakdownRes.rows.map((r) => ({
      category: r.category,
      batches: r.batches,
      totalUnits: r.total_units,
      expiredUnits: r.expired_units,
      criticalUnits: r.critical_units,
      warningUnits: r.warning_units,
      safeUnits: r.safe_units,
      percentOfUnits: catTotalUnits > 0 ? Number(((r.total_units / catTotalUnits) * 100).toFixed(1)) : 0
    }));

    const statusTotalUnits = statusRes.rows.reduce((acc, r) => acc + r.units, 0);
    const byStatus = statusRes.rows.map((r) => ({
      status: r.status,
      batches: r.batches,
      units: r.units,
      percentOfUnits: statusTotalUnits > 0 ? Number(((r.units / statusTotalUnits) * 100).toFixed(1)) : 0
    }));

    const currBreakageSum = breakageRes.rows.reduce((acc, r) => acc + r.curr_total, 0);
    const prevBreakageSum = breakageRes.rows.reduce((acc, r) => acc + r.prev_total, 0);

    const breakageRanking = breakageRes.rows.slice(0, 15).map((r) => ({
      productId: r.product_id,
      barcode: r.barcode,
      productName: r.product_name,
      brand: r.brand,
      category: r.category,
      unit: r.unit,
      currentExpiredUnits: r.curr_expired,
      currentDivergenceUnits: r.curr_divergence,
      currentTotalUnits: r.curr_total,
      previousTotalUnits: r.prev_total,
      changePercent: buildComparison(r.curr_total, r.prev_total).changePercent,
      sharePercent: currBreakageSum > 0 ? Number(((r.curr_total / currBreakageSum) * 100).toFixed(1)) : 0
    }));

    return {
      month,
      previousMonth: comp.prev_month,
      categories: categoriesRes.rows.map((r) => r.category),
      comparison: {
        expiringUnits: buildComparison(comp.curr_exp_units, comp.prev_exp_units),
        expiringBatches: buildComparison(comp.curr_exp_batches, comp.prev_exp_batches),
        registeredUnits: buildComparison(comp.curr_reg_units, comp.prev_reg_units),
        promotionUnits: buildComparison(comp.curr_promo_units, comp.prev_promo_units),
        discardedUnits: buildComparison(comp.curr_disc_units, comp.prev_disc_units),
        auditsCount: buildComparison(aud.curr_audits, aud.prev_audits),
        auditDivergenceUnits: buildComparison(aud.curr_div, aud.prev_div),
        totalBreakageUnits: buildComparison(currBreakageSum, prevBreakageSum)
      },
      sixMonthTrend,
      byUrgency,
      byCategory,
      byStatus,
      byLocation: locationRes.rows.map((r) => ({
        location: r.location,
        batches: r.batches,
        totalUnits: r.total_units,
        urgentUnits: r.urgent_units
      })),
      breakageRanking
    };
  }
}
