import { Pool } from 'pg';
import { User, UserRole } from '../domain/types';
import { IUserRepository } from './interfaces';

export class UserRepository implements IUserRepository {
  constructor(private readonly db: Pool) {}

  async findByEmailOrCode(identifier: string): Promise<User | null> {
    const result = await this.db.query<User>(
      `SELECT * FROM users WHERE LOWER(email) = LOWER($1) OR LOWER(registration_code) = LOWER($1) LIMIT 1`,
      [identifier]
    );
    return result.rows[0] || null;
  }

  async findById(id: string): Promise<User | null> {
    const result = await this.db.query<User>(
      `SELECT id, name, email, registration_code, role, is_active, lgpd_consent_at, created_at, updated_at FROM users WHERE id = $1`,
      [id]
    );
    return result.rows[0] || null;
  }

  async findAll(): Promise<User[]> {
    const result = await this.db.query<User>(
      `SELECT id, name, email, registration_code, role, is_active, lgpd_consent_at, created_at, updated_at FROM users ORDER BY name ASC`
    );
    return result.rows;
  }

  async create(data: { name: string; email: string; registration_code: string; password_hash: string; role: UserRole }): Promise<User> {
    const result = await this.db.query<User>(
      `INSERT INTO users (name, email, registration_code, password_hash, role)
       VALUES ($1, LOWER($2), UPPER($3), $4, $5)
       RETURNING id, name, email, registration_code, role, is_active, lgpd_consent_at, created_at, updated_at`,
      [data.name, data.email, data.registration_code, data.password_hash, data.role]
    );
    return result.rows[0];
  }

  async update(id: string, data: Partial<Pick<User, 'name' | 'role' | 'is_active'>>): Promise<User | null> {
    const fields: string[] = [];
    const values: unknown[] = [];
    let idx = 1;
    if (data.name !== undefined) { fields.push(`name = $${idx++}`); values.push(data.name); }
    if (data.role !== undefined) { fields.push(`role = $${idx++}`); values.push(data.role); }
    if (data.is_active !== undefined) { fields.push(`is_active = $${idx++}`); values.push(data.is_active); }
    if (fields.length === 0) return this.findById(id);
    values.push(id);
    const result = await this.db.query<User>(
      `UPDATE users SET ${fields.join(', ')} WHERE id = $${idx}
       RETURNING id, name, email, registration_code, role, is_active, lgpd_consent_at, created_at, updated_at`,
      values
    );
    return result.rows[0] || null;
  }

  async recordLgpdConsent(id: string): Promise<void> {
    await this.db.query(`UPDATE users SET lgpd_consent_at = NOW() WHERE id = $1`, [id]);
  }
}
