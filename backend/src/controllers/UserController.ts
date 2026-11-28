import { NextFunction, Request, Response } from 'express';
import { UserService } from '../services/UserService';
import { createUserSchema, updateUserSchema } from '../validators/schemas';

export class UserController {
  constructor(private readonly userService: UserService) {}
  list = async (_req: Request, res: Response, next: NextFunction) => { try { res.json(await this.userService.listUsers()); } catch (err) { next(err); } };
  create = async (req: Request, res: Response, next: NextFunction) => { try { res.status(201).json(await this.userService.createUser(createUserSchema.parse(req.body), req.ctx!)); } catch (err) { next(err); } };
  update = async (req: Request, res: Response, next: NextFunction) => { try { res.json(await this.userService.updateUser(req.params.id, updateUserSchema.parse(req.body), req.ctx!)); } catch (err) { next(err); } };
}
