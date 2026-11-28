import bcrypt from 'bcryptjs';
import { pool } from './config/database';

async function runSeed() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const adminPass = await bcrypt.hash('Admin@123', 12);
    const leaderPass = await bcrypt.hash('Lider@123', 12);
    const collabPass = await bcrypt.hash('Colab@123', 12);

    const adminRes = await client.query(
      `INSERT INTO users (name, email, registration_code, password_hash, role, lgpd_consent_at)
       VALUES ('Carlos Gerente', 'admin@petvalidade.com.br', 'ADM001', $1, 'ADMIN', NOW())
       ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name RETURNING id`,
      [adminPass]
    );
    await client.query(
      `INSERT INTO users (name, email, registration_code, password_hash, role, lgpd_consent_at)
       VALUES ('Mariana Líder', 'lider@petvalidade.com.br', 'LID001', $1, 'LEADER', NOW()),
              ('João Colaborador', 'colab@petvalidade.com.br', 'COL001', $2, 'COLLABORATOR', NOW())
       ON CONFLICT (email) DO NOTHING`,
      [leaderPass, collabPass]
    );

    const adminId = adminRes.rows[0].id;
    const prod1 = await client.query(`INSERT INTO products (barcode, name, category, brand, unit, alert_days_before, created_by) VALUES ('7891000100101', 'Ração Premier Formula Cães Adultos 15kg', 'Ração Seca', 'Premier Pet', 'PCT', 120, $1) ON CONFLICT (barcode) DO UPDATE SET name = EXCLUDED.name RETURNING id`, [adminId]);
    const prod2 = await client.query(`INSERT INTO products (barcode, name, category, brand, unit, alert_days_before, created_by) VALUES ('7891000200202', 'Petisco Bifinho Carne para Cães 60g', 'Petiscos', 'Kelco', 'UN', 120, $1) ON CONFLICT (barcode) DO UPDATE SET name = EXCLUDED.name RETURNING id`, [adminId]);
    const prod3 = await client.query(`INSERT INTO products (barcode, name, category, brand, unit, alert_days_before, created_by) VALUES ('7891000300303', 'Antipulgas Simparic 10 a 20kg c/ 3 comp', 'Medicamentos', 'Zoetis', 'CX', 120, $1) ON CONFLICT (barcode) DO UPDATE SET name = EXCLUDED.name RETURNING id`, [adminId]);

    await client.query(
      `INSERT INTO expiration_batches (product_id, expiration_date, quantity, aisle_location, created_by)
       VALUES ($1, CURRENT_DATE + INTERVAL '15 days', 8, 'Corredor 1 - Ração Premium', $4),
              ($2, CURRENT_DATE + INTERVAL '60 days', 24, 'Corredor 3 - Petiscos', $4),
              ($3, CURRENT_DATE + INTERVAL '180 days', 12, 'Balcão Farmácia Vet', $4)
       ON CONFLICT (product_id, expiration_date) DO NOTHING`,
      [prod1.rows[0].id, prod2.rows[0].id, prod3.rows[0].id, adminId]
    );

    await client.query('COMMIT');
    console.log('Seed executado com sucesso!');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Erro ao executar seed:', err);
  } finally {
    client.release();
    await pool.end();
  }
}
runSeed();
