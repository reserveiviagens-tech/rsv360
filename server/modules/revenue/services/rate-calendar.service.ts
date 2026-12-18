import { revenueRepository, requireRevenuePropertyId } from '../db/revenue.repository';
import { pricingEngineService } from './pricing-engine.service';

function dateOnly(value: string | Date) {
  return new Date(value).toISOString().split('T')[0];
}

function daysInRange(startDate: string, endDate: string) {
  const dates: string[] = [];
  const current = new Date(startDate);
  const end = new Date(endDate);
  while (current <= end) {
    dates.push(dateOnly(current));
    current.setUTCDate(current.getUTCDate() + 1);
  }
  return dates;
}

export class RateCalendarService {
  async generateRateCalendar(startDate: string, endDate: string, roomTypeId: number | undefined, propertyId: number) {
    const tenantId = requireRevenuePropertyId(propertyId);
    const dates = daysInRange(startDate, endDate);
    const entries = [];
    for (const date of dates) {
      const calculated = await pricingEngineService.calculateDynamicPrice(roomTypeId || 1, date, {
        basePrice: roomTypeId ? await revenueRepository.getBasePriceForRoomType(roomTypeId, tenantId) : undefined,
        propertyId: tenantId,
      });
      const entry = await revenueRepository.upsertRateEntry({
        room_type_id: roomTypeId || 1,
        date,
        base_price: calculated.basePrice,
        calculated_price: calculated.calculatedPrice,
        manual_override: false,
        final_price: calculated.calculatedPrice,
        applied_rules: calculated.appliedRules,
        occupancy_rate: calculated.occupancyRate,
        property_id: tenantId,
      });
      entries.push(entry);
    }

    const prices = entries.map((entry: any) => Number(entry.final_price || 0));
    const daysGenerated = entries.length;
    return {
      daysGenerated,
      avgPrice: daysGenerated ? prices.reduce((sum, price) => sum + price, 0) / daysGenerated : 0,
      minPrice: daysGenerated ? Math.min(...prices) : 0,
      maxPrice: daysGenerated ? Math.max(...prices) : 0,
    };
  }

  async getRateCalendar(startDate: string, endDate: string, roomTypeId: number | undefined, propertyId: number) {
    const tenantId = requireRevenuePropertyId(propertyId);
    const entries = await revenueRepository.getRateCalendar(startDate, endDate, roomTypeId, tenantId);
    if (entries.length > 0) {
      return entries;
    }
    await this.generateRateCalendar(startDate, endDate, roomTypeId, tenantId);
    return revenueRepository.getRateCalendar(startDate, endDate, roomTypeId, tenantId);
  }

  async overridePrice(roomTypeId: number, date: string, price: number, propertyId: number) {
    return revenueRepository.overridePrice(roomTypeId, date, price, requireRevenuePropertyId(propertyId));
  }

  async removeOverride(roomTypeId: number, date: string, propertyId: number) {
    return revenueRepository.removeOverride(roomTypeId, date, requireRevenuePropertyId(propertyId));
  }

  async bulkOverridePrices(updates: Array<{ roomTypeId: number; date: string; price: number }>, propertyId: number) {
    const tenantId = requireRevenuePropertyId(propertyId);
    let updated = 0;
    for (const update of updates) {
      await this.overridePrice(update.roomTypeId, update.date, update.price, tenantId);
      updated += 1;
    }
    return { updated };
  }

  async getCalendarSummary(month: number, year: number, roomTypeId: number | undefined, propertyId: number) {
    const tenantId = requireRevenuePropertyId(propertyId);
    const startDate = new Date(Date.UTC(year, month - 1, 1)).toISOString().split('T')[0];
    const endDate = new Date(Date.UTC(year, month, 0)).toISOString().split('T')[0];
    const entries = await this.getRateCalendar(startDate, endDate, roomTypeId, tenantId);
    const prices = entries.map((entry: any) => Number(entry.final_price || 0));
    const overrides = entries.filter((entry: any) => entry.manual_override).length;
    const occupancyValues = entries.map((entry: any) => Number(entry.occupancy_rate || 0)).filter((value) => value > 0);
    return {
      avgPrice: prices.length ? prices.reduce((sum, price) => sum + price, 0) / prices.length : 0,
      minPrice: prices.length ? Math.min(...prices) : 0,
      maxPrice: prices.length ? Math.max(...prices) : 0,
      daysWithOverride: overrides,
      occupancyAvg: occupancyValues.length ? occupancyValues.reduce((sum, value) => sum + value, 0) / occupancyValues.length : 0,
    };
  }
}

export const rateCalendarService = new RateCalendarService();
