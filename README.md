# PetValidade — Controle de Validade e Auditoria para Petshops

## Subir com Docker
1. Copie `.env.example` para `.env` e ajuste os segredos.
2. Execute:
   ```bash
   docker compose up -d --build
   docker compose exec backend node dist/seed.js

3.  Acesse http://localhost (Web) ou http://localhost:3001/api/v1/health (API).

Credenciais iniciais (Seed)

  - Admin: ADM001 / Admin@123
  - Líder: LID001 / Lider@123
  - Colaborador: COL001 / Colab@123

Testes Unitários

cd backend
npm install
npm test

