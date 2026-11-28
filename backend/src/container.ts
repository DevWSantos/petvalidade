import { pool } from './config/database';
import { AuditController } from './controllers/AuditController';
import { AuthController } from './controllers/AuthController';
import { BatchController } from './controllers/BatchController';
import { ProductController } from './controllers/ProductController';
import { ReportController } from './controllers/ReportController';
import { UserController } from './controllers/UserController';
import { AuditRepository } from './repositories/AuditRepository';
import { BatchRepository } from './repositories/BatchRepository';
import { ProductRepository } from './repositories/ProductRepository';
import { UserRepository } from './repositories/UserRepository';
import { AuditService } from './services/AuditService';
import { AuthService } from './services/AuthService';
import { BatchService } from './services/BatchService';
import { ProductService } from './services/ProductService';
import { ReportService } from './services/ReportService';
import { UserService } from './services/UserService';

const userRepo = new UserRepository(pool);
const productRepo = new ProductRepository(pool);
const batchRepo = new BatchRepository(pool);
const auditRepo = new AuditRepository(pool);

export const controllers = {
  auth: new AuthController(new AuthService(userRepo, auditRepo)),
  users: new UserController(new UserService(userRepo, auditRepo)),
  products: new ProductController(new ProductService(productRepo, auditRepo)),
  batches: new BatchController(new BatchService(batchRepo, productRepo, auditRepo)),
  audits: new AuditController(new AuditService(auditRepo, batchRepo)),
  reports: new ReportController(new ReportService(batchRepo, auditRepo))
};
