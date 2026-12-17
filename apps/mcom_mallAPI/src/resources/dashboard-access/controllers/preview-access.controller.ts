import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '../../../common/decorators/public.decorator';
import { PreviewTokenVerifyDto } from '../dto/dashboard-access.dto';
import { DashboardPreviewTokenService } from '../services/dashboard-preview-token.service';

@ApiTags('dashboard-access-preview')
@Controller('dashboard-access/preview')
export class PreviewAccessController {
  constructor(private readonly previewTokens: DashboardPreviewTokenService) {}

  @Public()
  @Post('verify')
  @HttpCode(200)
  verify(@Body() dto: PreviewTokenVerifyDto) {
    return this.previewTokens.verify(dto.token);
  }
}
