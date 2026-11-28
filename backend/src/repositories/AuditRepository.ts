import { Pool } from 'pg';
import { AuditActionTaken, AuditLog, BatchStatus, InventoryAudit } from '../domain/types';
import { IAuditRepository } from './interfaces';

export class AuditRepository implements IAuditRepository {
  constructor(private readonly db: Pool) {}

  async createPhysicalAudit(data: { batch_id: string; audited_by: string; expected_quantity: number; counted_quantity: number; action_taken: AuditActionTaken; observations?: string; new_status?: BatchStatus }): Promise<InventoryAudit> {
    const client = await this.db.connect();
    try {
      await client.query('BEGIN');
      const auditResult = await client.query<InventoryAudit>(
        `INSERT INTO inventory_audits (batch_id, audited_by, expected_quantity, counted_quantity, action_taken, observations)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
        [data.batch_id, data.audited_by, data.expected_quantity, data.counted_quantity, data.action_taken, data.observations || null]
      );
      if (data.new_status) {
        await client.query(`UPDATE expiration_batches SET quantity = $1, status = $2, updated_by = $3 WHERE id = $4`, [data.counted_quantity, data.new_status, data.audited_by, data.batch_id]);
      } else {
        await client.query(`UPDATE expiration_batches SET quantity = $1, updated_by = $2 WHERE id = $3`, [data.counted_quantity, data.audited_by, data.batch_id]);
      }
      await client.query('COMMIT');
      return auditResult.rows[0];
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async findPhysicalAudits(limit = 100): Promise<InventoryAudit[]> {
    const result = await this.db.query<InventoryAudit>(
      `SELECT ia.*, u.name AS audited_by_name, p.name AS product_name, p.barcode, TO_CHAR(eb.expiration_date, 'YYYY-MM-DD') AS expiration_date
       FROM inventory_audits ia
       INNER JOIN users u ON u.id = ia.audited_by
       INNER JOIN expiration_batches eb ON eb.id = ia.batch_id
       INNER JOIN products p ON p.id = eb.product_id
       ORDER BY ia.audited_at DESC LIMIT $1`,
      [limit]
    );
    return result.rows;
  }

  async createSystemLog(data: { user_id: string | null; user_snapshot: string; action: string; entity_type: string; entity_id?: string | null; old_data?: unknown; new_data?: unknown; ip_address?: string }): Promise<void> {
    await this.db.query(
      `INSERT INTO audit_logs (user_id, user_snapshot, action, entity_type, entity_id, old_data, new_data, ip_address)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [data.user_id, data.user_snapshot, data.action, data.entity_type, data.entity_id || null, data.old_data ? JSON.stringify(data.old_data) : null, data.new_data ? JSON.stringify(data.new_data) : null, data.ip_address || null]
    );
  }

  async findSystemLogs(limit = 150): Promise<AuditLog[]> {
    const result = await this.db.query<AuditLog>(`SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT $1`, [limit]);
    return result.rows;
  }
}
