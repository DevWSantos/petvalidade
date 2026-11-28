import { pool } from './config/database';
import { env } from './config/env';
import { createApp } from './app';

async function bootstrap() {
  try {
    await pool.query('SELECT 1');
    const app = createApp();
    app.listen(env.port, () => console.log(`PetValidade API rodando em http://localhost:${env.port}/api/v1`));
  } catch (err) {
    console.error('Falha ao conectar no PostgreSQL:', err);
    process.exit(1);
  }
}
bootstrap();
