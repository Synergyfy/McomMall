import {
  Controller,
  Post,
  Body,
  UseGuards,
  Request,
  Get,
  Put,
  Param,
  Query,
} from '@nestjs/common';
import { BookingService } from './booking.service';
import { CheckAvailabilityDto } from './dto/check-availability.dto';
import { CreateBookingDto } from './dto/create-booking.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/role.enum';
import { BlockSlotDto } from './dto/block-slot.dto';
import { PriceModifierDto } from './dto/price-modifier.dto';
import { InitiateBookingPaymentDto } from './dto/initiate-booking-payment.dto';
import { VerifyBookingPaymentDto } from './dto/verify-booking-payment.dto';

import { DashboardPage } from '../dashboard-access/decorators/dashboard-page.decorator';
@Controller('bookings')
export class BookingController {
  constructor(private readonly bookingService: BookingService) {}

  @Post('check-availability')
  checkAvailability(@Body() checkAvailabilityDto: CheckAvailabilityDto) {
    return this.bookingService.checkAvailability(checkAvailabilityDto);
  }

  @Get('available-slots')
  getAvailableTimeSlots(
    @Query('serviceId') serviceId: string,
    @Query('date') date: string,
  ) {
    return this.bookingService.getAvailableTimeSlots(serviceId, date);
  }

  @UseGuards(JwtAuthGuard)
  @Post()
  create(@Body() createBookingDto: CreateBookingDto, @Request() req) {
    return this.bookingService.create(createBookingDto, req.user.id);
  }

  @UseGuards(JwtAuthGuard)
  @DashboardPage('service.bookings')
  @Get('business')
  findAllForBusiness(@Request() req, @Query('days') days: number) {
    return this.bookingService.findAllForBusiness(req.user.id, days);
  }

  @UseGuards(JwtAuthGuard)
  @DashboardPage('main.my-bookings')
  @Get('customer')
  findAllForCustomer(@Request() req, @Query('days') days: number) {
    return this.bookingService.findAllForCustomer(req.user.id, days);
  }

  @UseGuards(JwtAuthGuard)
  @Get(':id/rewards/eligible')
  getEligibleRewards(@Param('id') id: string, @Request() req) {
    return this.bookingService.getEligibleBookingRewards(id, req.user.id);
  }

  @UseGuards(JwtAuthGuard)
  @DashboardPage('service.bookings')
  @Put(':id/approve')
  approve(@Param('id') id: string, @Request() req) {
    return this.bookingService.approve(id, req.user.id);
  }

  @UseGuards(JwtAuthGuard)
  @DashboardPage('service.bookings')
  @Put(':id/decline')
  decline(@Param('id') id: string, @Request() req) {
    return this.bookingService.decline(id, req.user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Put(':id/cancel')
  cancel(@Param('id') id: string, @Request() req) {
    return this.bookingService.cancel(id, req.user.id);
  }

  @UseGuards(JwtAuthGuard)
  @DashboardPage('service.bookings')
  @Post('block-slot')
  blockSlot(@Body() blockSlotDto: BlockSlotDto, @Request() req) {
    return this.bookingService.blockSlot(blockSlotDto, req.user.id);
  }

  @UseGuards(JwtAuthGuard)
  @DashboardPage('service.bookings')
  @Post('price-modifier')
  setPriceModifier(@Body() priceModifierDto: PriceModifierDto, @Request() req) {
    return this.bookingService.setPriceModifier(priceModifierDto, req.user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Post('initiate-payment')
  initiatePayment(
    @Body() initiateBookingPaymentDto: InitiateBookingPaymentDto,
    @Request() req,
  ) {
    return this.bookingService.initiatePayment(
      initiateBookingPaymentDto,
      req.user.id,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Post('verify-payment')
  verifyPayment(
    @Body() verifyBookingPaymentDto: VerifyBookingPaymentDto,
    @Request() req,
  ) {
    return this.bookingService.verifyPayment(
      verifyBookingPaymentDto,
      req.user.id,
    );
  }

  @UseGuards(JwtAuthGuard)
  @DashboardPage('service.bookings')
  @Put(':id/complete')
  complete(@Param('id') id: string, @Request() req) {
    return this.bookingService.completeBooking(id, req.user.id);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @Post(':id/refund')
  refund(@Param('id') id: string, @Request() req) {
    return this.bookingService.refundBooking(id, {
      id: req.user.id,
      role: req.user.role,
    });
  }
}
