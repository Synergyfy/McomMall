import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { User } from './entities/user.entity';
import { Brackets, DataSource, ILike, IsNull, Not, Repository } from 'typeorm';
import { InjectRepository } from '@nestjs/typeorm';
import { SearchOwnerDto } from './dto/search-owner.dto';
import { ServiceProviderProfile } from '../service-provider-profile/entities/service-provider-profile.entity';
import { HashService } from '../../common/hash/hash.service';
import { Social } from './entities/social.entity';
import { Transaction } from '../transaction/entities/transaction.entity';
import { Offer } from '../offer/entities/offer.entity';
import { PointTransaction } from '../transaction/entities/point-transaction.entity';
import { EmailService } from '../email/email.service';
import { UserRole } from '../../common/role.enum';
import { Wallet } from '../wallet/entities/wallet.entity';
import { UpdateUserFeaturesDto } from './dto/update-user-features.dto';
import { ProvisionService } from '../provision/provision.service';
import { MembershipService } from '../membership/membership.service';
import { PlansService } from '../plans/services/plans.service';

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    @InjectRepository(User)
    private userRepository: Repository<User>,
    @InjectRepository(ServiceProviderProfile)
    private serviceProviderProfileRepository: Repository<ServiceProviderProfile>,
    @InjectRepository(Social)
    private socialRepository: Repository<Social>,
    @InjectRepository(Transaction)
    private transactionRepository: Repository<Transaction>,
    @InjectRepository(Offer)
    private offerRepository: Repository<Offer>,
    @InjectRepository(PointTransaction)
    private pointTransactionRepository: Repository<PointTransaction>,
    private readonly hashService: HashService,
    private readonly emailService: EmailService,
    private readonly dataSource: DataSource,
    private readonly provisionService: ProvisionService,
    private readonly membershipService: MembershipService,
    private readonly plansService: PlansService,
  ) {}

  async checkEmailExists(email: string): Promise<boolean> {
    if (!email) {
      throw new BadRequestException('Email is required');
    }
    try {
      const emailExists = await this.userRepository.exists({
        where: { email },
      });
      return emailExists;
    } catch (error) {
      throw new BadRequestException(
        `Failed to check email existence: ${error.message}`,
      );
    }
  }
  async checkPhoneNumberExists(phoneNumber: string): Promise<boolean> {
    if (!phoneNumber) {
      throw new BadRequestException('Phone number is required');
    }
    try {
      const exists = await this.userRepository.exists({
        where: { phoneNumber },
      });
      return exists;
    } catch (error) {
      throw new BadRequestException(
        `Failed to check phone number existence: ${error.message}`,
      );
    }
  }

  async create(payload: CreateUserDto): Promise<User> {
    // Validate provision code before transaction if present
    let provision = null;
    if (payload.provisionCode) {
      provision = await this.provisionService.findByCode(payload.provisionCode);
      if (!provision) throw new BadRequestException('Invalid provision code');
      if (provision.isRedeemed)
        throw new BadRequestException('Provision code already redeemed');
      if (new Date() > provision.expiresAt)
        throw new BadRequestException('Provision code expired');
    }

    const createdUser = await this.dataSource.transaction(async (manager) => {
      const { password, referralCode: signupReferralCode } = payload;
      const hashed = await this.hashService.hashPassword(password);

      // Handle referred by
      let referredBy = null;
      if (signupReferralCode) {
        referredBy = await manager.findOne(User, {
          where: { referralCode: signupReferralCode },
        });
      }

      const user = manager.create(User, {
        ...payload,
        fullName: `${payload.firstName} ${payload.lastName}`,
        password: hashed,
        referredBy,
        role: payload.role || UserRole.CUSTOMER,
        referralCode: Math.random().toString(36).substring(2, 10).toUpperCase(),
      });
      const savedUser = await manager.save(user);

      // Redeem provision code inside transaction
      if (provision) {
        await this.provisionService.validateAndMarkRedeemed(
          provision.code,
          savedUser.id,
        );
      }

      const wallet = manager.create(Wallet, {
        user: savedUser,
        balance: 0,
      });
      await manager.save(wallet);

      try {
        await this.emailService.sendUserWelcomeEmail(savedUser);
      } catch (emailError) {
        console.error('Failed to send welcome email:', emailError);
      }
      delete savedUser.password;
      return savedUser;
    });

    // Link any gift cards / vouchers that were sent to this email before the
    // account existed so they appear on the new user's dashboard and can be
    // spent immediately.
    await this.reconcileInstrumentsForUser(createdUser);

    return createdUser;
  }

  /**
   * Idempotently attach unlinked instrument shares / voucher recipients to a
   * user account by email. Called when an account is created (including SSO
   * provisioning) so gifts sent to a not-yet-registered email reconcile as
   * soon as the recipient signs up.
   */
  private async reconcileInstrumentsForUser(user: User): Promise<void> {
    const email = (user?.email || '').trim().toLowerCase();
    if (!user?.id || !email) return;

    const statements: Array<{ label: string; sql: string }> = [
      {
        label: 'gift card shares',
        sql: `UPDATE "gift_card_shares"
              SET "user_id" = $1, "updated_at" = now()
              WHERE LOWER("email") = $2 AND "user_id" IS NULL`,
      },
      {
        label: 'voucher shares',
        sql: `UPDATE "voucher_shares"
              SET "user_id" = $1, "updated_at" = now()
              WHERE LOWER("email") = $2 AND "user_id" IS NULL`,
      },
      {
        label: 'voucher recipients',
        sql: `UPDATE "vouchers"
              SET "recipientId" = $1
              WHERE LOWER("recipientEmail") = $2 AND "recipientId" IS NULL`,
      },
    ];

    for (const statement of statements) {
      if (typeof (this.dataSource as any)?.query !== 'function') return;
      try {
        await this.dataSource.query(statement.sql, [user.id, email]);
      } catch (error: any) {
        this.logger.warn(
          `Instrument reconciliation (${statement.label}) failed for ${email}: ${
            error?.message || error
          }`,
        );
      }
    }
  }

  /**
   * Idempotent user provisioning for MCOM Central SSO.
   *
   * The lookup-then-insert pattern used to race when the SSO callback was
   * processed twice (double-submit / React strict mode / retry). Two requests
   * could both miss and then one hit the `users.email` unique constraint. This
   * helper normalises the email, links `centralUserId` at insert time, and
   * recovers gracefully from a concurrent insert.
   */
  async findOrCreateFromCentralIdentity(input: {
    email: string;
    centralUserId?: string | null;
    firstName: string;
    lastName: string;
    phoneNumber: string;
    role: UserRole;
  }): Promise<User> {
    const email = (input.email || '').trim().toLowerCase();
    if (!email) {
      throw new BadRequestException('Email is required');
    }

    const lookup: Array<Record<string, unknown>> = [{ email: ILike(email) }];
    if (input.centralUserId) {
      lookup.unshift({ centralUserId: input.centralUserId });
    }

    let user = await this.userRepository.findOne({
      where: lookup as any,
      withDeleted: true,
    });

    if (user?.deleted_at) {
      await this.userRepository.restore(user.id);
      user = await this.userRepository.findOne({ where: { id: user.id } });
    }
    if (user) {
      await this.reconcileInstrumentsForUser(user as User);
      return user as User;
    }

    const password = Math.random().toString(36).slice(-10) + 'Aa1!';
    try {
      return await this.create({
        email,
        firstName: input.firstName,
        lastName: input.lastName,
        password,
        confirm_password: password,
        phoneNumber: input.phoneNumber,
        role: input.role,
        centralUserId: input.centralUserId ?? undefined,
      } as CreateUserDto);
    } catch (error: any) {
      const code = error?.code ?? error?.driverError?.code;
      if (code !== '23505') throw error;

      // A concurrent callback won the insert. Return the winner.
      const existing = await this.userRepository.findOne({
        where: lookup as any,
        withDeleted: true,
      });
      if (existing?.deleted_at) {
        await this.userRepository.restore(existing.id);
        return (await this.userRepository.findOne({
          where: { id: existing.id },
        })) as User;
      }
      if (existing) return existing as User;
      throw error;
    }
  }

  async createByAdmin(payload: CreateUserDto): Promise<User> {    // Validate provision code before transaction if present
    let provision = null;
    if (payload.provisionCode) {
      provision = await this.provisionService.findByCode(payload.provisionCode);
      if (!provision) throw new BadRequestException('Invalid provision code');
      if (provision.isRedeemed)
        throw new BadRequestException('Provision code already redeemed');
      if (new Date() > provision.expiresAt)
        throw new BadRequestException('Provision code expired');
    }

    const createdUser = await this.dataSource.transaction(async (manager) => {
      const { password } = payload;
      const hashed = await this.hashService.hashPassword(password);
      const user = manager.create(User, {
        ...payload,
        password: hashed,
        isEmailVerified: true, // Auto-verified by admin
      });
      const savedUser = await manager.save(user);

      // Redeem provision code inside transaction
      if (provision) {
        await this.provisionService.validateAndMarkRedeemed(
          provision.code,
          savedUser.id,
        );
      }

      const wallet = manager.create(Wallet, {
        user: savedUser,
        balance: 0,
      });
      await manager.save(wallet);

      try {
        await this.emailService.sendUserWelcomeEmail(savedUser);
      } catch (emailError) {
        console.error('Failed to send welcome email:', emailError);
      }
      delete savedUser.password;
      return savedUser;
    });

    await this.reconcileInstrumentsForUser(createdUser);

    return createdUser;
  }

  findAll() {
    return `This action returns all users`;
  }

  async findOneByEmail(email: string) {
    const user = await this.userRepository.findOne({
      where: { email },
    });
    return user;
  }

  async findCurrentUser(email: string) {
    const user = await this.userRepository
      .createQueryBuilder('user')
      .where('user.email = :email', { email })
      .getOne();

    return user;
  }

  async findOne(id: string) {
    const user = await this.userRepository.findOne({
      where: { id },
      relations: ['socials'],
    });
    if (!user) {
      throw new NotFoundException(`User with ID ${id} not found`);
    }
    return user;
  }

  async findOneBusinessUser(id: string) {
    const user = await this.userRepository.findOne({
      where: { id },
    });
    return user;
  }

  async update(id: string, updateUserDto: UpdateUserDto) {
    const user = await this.userRepository.findOne({
      where: { id },
      relations: ['socials'],
    });

    if (!user) {
      throw new NotFoundException(`User with ID ${id} not found`);
    }

    const { socials: socialsDto, ...userDto } = updateUserDto;

    // Security: Prevent role updates
    delete (userDto as Partial<CreateUserDto>).role;

    // Update user properties
    this.userRepository.merge(user, userDto);

    // Update social links
    if (socialsDto) {
      if (user.socials) {
        this.socialRepository.merge(user.socials, socialsDto);
      } else {
        const newSocials = this.socialRepository.create({
          ...socialsDto,
          user,
        });
        user.socials = newSocials;
      }
    }

    return this.userRepository.save(user);
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.userRepository.findOne({
      where: { id: userId },
      select: ['id', 'password'],
    });

    if (!user) {
      throw new NotFoundException(`User not found`);
    }

    const isCurrentPasswordCorrect = await this.hashService.comparePassword(
      dto.currentPassword,
      user.password,
    );

    if (!isCurrentPasswordCorrect) {
      throw new BadRequestException('Incorrect current password');
    }

    if (dto.newPassword !== dto.confirmPassword) {
      throw new BadRequestException('Passwords do not match');
    }

    user.password = await this.hashService.hashPassword(dto.newPassword);
    await this.userRepository.save(user);

    return { message: 'Password updated successfully' };
  }

  async searchOwnersWithServiceProfiles(
    query: SearchOwnerDto,
  ): Promise<User[]> {
    const { skills, serviceArea } = query;
    const queryBuilder = this.userRepository
      .createQueryBuilder('user')
      .innerJoinAndSelect(
        'user.serviceProviderProfile',
        'serviceProviderProfile',
      )
      .where('user.role = :role', { role: UserRole.OWNER });

    if (serviceArea) {
      queryBuilder.andWhere(
        'LOWER(serviceProviderProfile.serviceArea) LIKE LOWER(:serviceArea)',
        { serviceArea: `%${serviceArea}%` },
      );
    }

    if (skills && skills.length > 0) {
      queryBuilder.andWhere(
        new Brackets((qb) => {
          skills.forEach((skill, index) => {
            const skillParam = `skill_${index}`;
            if (index === 0) {
              qb.where(
                `LOWER(serviceProviderProfile.skills) LIKE LOWER(:${skillParam})`,
                {
                  [skillParam]: `%${skill}%`,
                },
              );
            } else {
              qb.orWhere(
                `LOWER(serviceProviderProfile.skills) LIKE LOWER(:${skillParam})`,
                {
                  [skillParam]: `%${skill}%`,
                },
              );
            }
          });
        }),
      );
    }

    return queryBuilder.getMany();
  }

  async searchOwners(query: string, currentUserId: string): Promise<User[]> {
    const queryBuilder = this.userRepository
      .createQueryBuilder('u')
      .leftJoin('u.businesses', 'b')
      .leftJoin('b.products', 'p')
      .leftJoin('b.services', 's');

    queryBuilder.where('u.role = :role', { role: UserRole.OWNER });
    queryBuilder.andWhere('u.id != :currentUserId', { currentUserId });
    queryBuilder.andWhere('u.isActive = :isActive', { isActive: true });

    if (query && query.trim() !== '') {
      const searchTerm = `%${query.trim()}%`;
      queryBuilder.andWhere(
        new Brackets((qb) => {
          qb.where('u.firstName ILIKE :searchTerm', { searchTerm })
            .orWhere('u.lastName ILIKE :searchTerm', { searchTerm })
            .orWhere('u.email ILIKE :searchTerm', { searchTerm })
            .orWhere('p.title ILIKE :searchTerm', { searchTerm })
            .orWhere('s.name ILIKE :searchTerm', { searchTerm });
        }),
      );
    }

    return queryBuilder.getMany();
  }

  remove(id: number) {
    return `This action removes a #${id} user`;
  }

  async getRedeemedOffers(userId: string, query: any) {
    const { page = 1, limit = 20 } = query;
    const offset = (page - 1) * limit;

    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException(`User with ID ${userId} not found`);
    }

    const [transactions, total_items] =
      await this.transactionRepository.findAndCount({
        where: { user: { id: userId }, offer: { id: Not(IsNull()) } },
        relations: ['offer'],
        skip: offset,
        take: limit,
        order: { created_at: 'DESC' },
      });

    const total_pages = Math.ceil(total_items / limit);

    return {
      status: 'success',
      pagination: {
        current_page: page,
        total_pages,
        total_items,
        limit,
      },
      data: {
        redeemed_offers: transactions.map((t) => ({
          redemption_id: t.id,
          offer_id: t.offer.id,
          name: t.offer.name,
          description: t.offer.description,
          points_spent: t.offer.points,
          redemption_date: t.created_at,
          status: 'used', // Assuming all transactions are 'used' offers
        })),
      },
    };
  }

  async getTransactionHistory(userId: string, query: any) {
    const { page = 1, limit = 20, type } = query;

    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException(`User with ID ${userId} not found`);
    }

    const transactions = await this.pointTransactionRepository.find({
      where: { user: { id: userId } },
      relations: ['offer'],
      order: { created_at: 'DESC' },
    });

    const allTransactions = transactions
      .filter((transaction) => {
        if (type === 'earn') return transaction.points >= 0;
        if (type === 'spend') return transaction.points < 0;
        return true;
      })
      .map((transaction) => ({
        transaction_id: transaction.id,
        type: transaction.points >= 0 ? 'earn' : 'spend',
        points: transaction.points,
        description: transaction.offer
          ? `Redeemed '${transaction.offer.name}'`
          : transaction.reason ||
            (transaction.points >= 0 ? 'Points earned' : 'Points redeemed'),
        timestamp: transaction.created_at,
        details: {
          offer_id: transaction.offer?.id,
          offer_name: transaction.offer?.name,
        },
      }));

    // Apply pagination
    const total_items = allTransactions.length;
    const total_pages = Math.ceil(total_items / limit);
    const offset = (page - 1) * limit;
    const paginatedTransactions = allTransactions.slice(offset, offset + limit);

    return {
      status: 'success',
      pagination: {
        current_page: page,
        total_pages,
        total_items,
        limit,
      },
      data: {
        transactions: paginatedTransactions,
      },
    };
  }

  async updateFeatures(
    id: string,
    updateUserFeaturesDto: UpdateUserFeaturesDto,
  ) {
    const user = await this.userRepository.findOne({
      where: { id },
    });

    if (!user) {
      throw new NotFoundException(`User with ID ${id} not found`);
    }

    this.userRepository.merge(user, updateUserFeaturesDto);
    return this.userRepository.save(user);
  }

  async getReferredBusinesses(userId: string): Promise<any[]> {
    const referredUsers = await this.userRepository.find({
      where: { referredById: userId, role: UserRole.OWNER },
      relations: ['businesses'],
    });

    return referredUsers.map((u) => ({
      businessId: u.id,
      name:
        u.businesses?.[0]?.businessName ||
        `${u.firstName} ${u.lastName}'s Business`,
      ownerName: `${u.firstName} ${u.lastName}`,
      relationshipTag: 'Referred Business',
    }));
  }

  async deleteByEmail(email: string) {
    const user = await this.userRepository.findOne({
      where: { email },
    });

    if (!user) {
      throw new NotFoundException(`User with email ${email} not found`);
    }

    const userId = user.id;

    await this.dataSource.transaction(async (manager) => {
      // 1. Delete dependent listing data (cascade will handle child rows of businesses)
      await manager.query('DELETE FROM businesses WHERE "userId" = $1', [userId]);

      // 2. Delete rows in other dependent tables
      await manager.query('DELETE FROM wallets WHERE "userId" = $1', [userId]);
      await manager.query('DELETE FROM socials WHERE "userId" = $1', [userId]);
      await manager.query('DELETE FROM memberships WHERE "userId" = $1', [
        userId,
      ]);
      await manager.query(
        'DELETE FROM service_provider_profiles WHERE "userId" = $1',
        [userId],
      );
      await manager.query(
        'DELETE FROM shipping_addresses WHERE "userId" = $1',
        [userId],
      );
      await manager.query('DELETE FROM reviews WHERE "userId" = $1', [userId]);
      await manager.query('DELETE FROM transactions WHERE "userId" = $1', [
        userId,
      ]);
      await manager.query('DELETE FROM voucher_products WHERE "userId" = $1', [
        userId,
      ]);
      await manager.query(
        'DELETE FROM vouchers WHERE "ownerId" = $1 OR "buyerId" = $1',
        [userId, userId],
      );
      await manager.query('DELETE FROM offers WHERE "userId" = $1', [userId]);

      // Update referred users
      await manager.query(
        'UPDATE users SET "referredById" = NULL WHERE "referredById" = $1',
        [userId],
      );

      // Finally delete the user
      await manager.query('DELETE FROM users WHERE id = $1', [userId]);
    });

    return {
      success: true,
      message: `User with email ${email} deleted successfully`,
    };
  }

  async updateLastLogin(id: string) {
    return this.userRepository.update(id, { lastLogin: new Date() });
  }
}
