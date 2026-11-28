import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { UnauthorizedError } from '../domain/errors';
import { IAuditRepository, IUserRepository } from '../repositories/interfaces';

export class AuthService {
  constructor(private readonly userRepo: IUserRepository, private readonly auditRepo: IAuditRepository) {}

  async login(identifier: string, password: string, ipAddress: string) {
    const user = await this.userRepo.findByEmailOrCode(identifier);
    if (!user || !user.is_active || !user.password_hash) throw new UnauthorizedError('Usuário ou senha inválidos, ou conta inativa.');
    const passwordValid = await bcrypt.compare(password, user.password_hash);
    if (!passwordValid) throw new UnauthorizedError('Usuário ou senha inválidos.');
    const token = jwt.sign({ sub: user.id, name: user.name, role: user.role }, env.jwtSecret, { expiresIn: env.jwtExpiresIn as jwt.SignOptions['expiresIn'] });
    await this.auditRepo.createSystemLog({ user_id: user.id, user_snapshot: `${user.name} (${user.registration_code})`, action: 'LOGIN', entity_type: 'USER', entity_id: user.id, ip_address: ipAddress });
    return { token, user: { id: user.id, name: user.name, email: user.email, registration_code: user.registration_code, role: user.role, lgpd_consent_at: user.lgpd_consent_at } };
  }

  async getMe(userId: string) {
    const user = await this.userRepo.findById(userId);
    if (!user || !user.is_active) throw new UnauthorizedError();
    return user;
  }

  async acceptLgpd(userId: string, userName: string, ipAddress: string) {
    await this.userRepo.recordLgpdConsent(userId);
    await this.auditRepo.createSystemLog({ user_id: userId, user_snapshot: userName, action: 'LGPD_CONSENT', entity_type: 'USER', entity_id: userId, ip_address: ipAddress });
  }
}
