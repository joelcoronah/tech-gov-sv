import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import bcrypt from 'bcryptjs';
import { Repository } from 'typeorm';
import { User } from '../users/user.entity.js';
import { isUserRole } from './auth-user.js';

// Precomputed bcrypt (cost 10) hash of 'invalid-password-placeholder' so missing users take the same verification path.
const DUMMY_PASSWORD_HASH =
  '$2b$10$LnsAQ9kvxe2Hbz.bE5ropuXWWB7QloRxbjRUFTtiijl9KW6eZujKC';

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @Inject(JwtService)
    private readonly jwtService: JwtService,
  ) {}

  async login(
    username: string,
    password: string,
  ): Promise<{ accessToken: string }> {
    const user = await this.userRepository
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.username = :username', { username })
      .getOne();

    const hashToCompare = user?.passwordHash ?? DUMMY_PASSWORD_HASH;
    const passwordMatches = await bcrypt.compare(password, hashToCompare);

    if (!user || !passwordMatches || !isUserRole(user.role)) {
      throw new UnauthorizedException({ message: 'Credenciales inválidas' });
    }

    const accessToken = await this.jwtService.signAsync({
      sub: String(user.id),
      username: user.username,
      role: user.role,
    });

    return { accessToken };
  }
}
