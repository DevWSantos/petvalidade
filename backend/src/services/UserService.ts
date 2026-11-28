import bcrypt from 'bcryptjs';
import { ConflictError, NotFoundError } from '../domain/errors';
import { RequestContext, UserRole } from '../domain/types';
import { IAuditRepository, IUserRepository } from '../repositories/interfaces';

export class UserService {
  constructor(private readonly userRepo: IUserRepository, private readonly auditRepo: IAuditRepository) {}

  async listUsers() { return this.userRepo.findAll(); }

  async createUser(input: { name: string; email: string; registration_code: string; password: string; role: UserRole }, ctx: RequestContext) {
    if (await this.userRepo.findByEmailOrCode(input.email)) throw new ConflictError('E-mail já cadastrado no sistema.');
    if (await this.userRepo.findByEmailOrCode(input.registration_code)) throw new ConflictError('Matrícula já cadastrada no sistema.');
    const password_hash = await bcrypt.hash(input.password, 12);
    const created = await this.userRepo.create({ name: input.name, email: input.email, registration_code: input.registration_code, password_hash, role: input.role });
    await this.auditRepo.createSystemLog({ user_id: ctx.userId, user_snapshot: ctx.userName, action: 'CREATE', entity_type: 'USER', entity_id: created.id, new_data: { name: created.name, registration_code: created.registration_code, role: created.role }, ip_address: ctx.ipAddress });
    return created;
  }

  async updateUser(id: string, data: { name?: string; role?: UserRole; is_active?: boolean }, ctx: RequestContext) {
    const existing = await this.userRepo.findById(id);
    if (!existing) throw new NotFoundError('Profissional não encontrado.');
    const updated = await this.userRepo.update(id, data);
    await this.auditRepo.createSystemLog({ user_id: ctx.userId, user_snapshot: ctx.userName, action: 'UPDATE', entity_type: 'USER', entity_id: id, old_data: { name: existing.name, role: existing.role, is_active: existing.is_active }, new_data: data, ip_address: ctx.ipAddress });
    return updated;
  }
}
