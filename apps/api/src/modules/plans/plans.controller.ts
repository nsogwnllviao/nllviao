import { Controller, Get } from '@nestjs/common';
import { Public } from '../auth/decorators/public.decorator';
import { PlansService } from './plans.service';
import { PlanSummary } from './plans.types';

@Controller('plans')
@Public()
export class PlansController {
  constructor(private readonly plansService: PlansService) {}

  @Get()
  async list(): Promise<{ plans: PlanSummary[] }> {
    const plans = await this.plansService.listActive();

    return {
      plans: plans.map((plan) => this.plansService.toSummary(plan)),
    };
  }
}
