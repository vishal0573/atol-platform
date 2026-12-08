import { Controller, HttpCode, Post, Req, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { RequirePermissions, OperationalAction } from '../../common/decorators/auth.decorators';
import type { Env } from '../../config/env.schema';
import { BULL_BOARD_BASE, BULL_BOARD_COOKIE } from './bull-board.guard';

/**
 * Opens a browser session for Bull Board without putting a token in the URL: the caller (an admin with `config.manage`,
 * already authenticated by the global guards) posts with its Bearer token and gets an HttpOnly, SameSite=Strict cookie
 * scoped to the board path.
 */
@ApiTags('admin')
@ApiBearerAuth()
@Controller('admin/queues')
export class AdminQueuesController {
  constructor(private readonly config: ConfigService<Env, true>) {}

  @Post('session')
  @HttpCode(204)
  @RequirePermissions('config.manage')
  @OperationalAction()
  @ApiOperation({ summary: 'Set the HttpOnly cookie that lets the browser open Bull Board' })
  session(@Req() req: Request, @Res({ passthrough: true }) res: Response): void {
    const token = (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '');
    res.cookie(BULL_BOARD_COOKIE, token, {
      httpOnly: true,
      sameSite: 'strict',
      secure: this.config.get('NODE_ENV', { infer: true }) === 'production',
      path: BULL_BOARD_BASE,
      maxAge: 15 * 60_000,
    });
  }
}
