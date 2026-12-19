import { crmRepository } from '../db/crm.repository';

export class GuestProfileService {
  async create(data: any) { return crmRepository.createProfile(data); }
  async get(id: number, propertyId: number) { return crmRepository.getProfile(id, propertyId); }
  async update(id: number, data: any, propertyId: number) { return crmRepository.updateProfile(id, data, propertyId); }
  async delete(id: number, propertyId: number) { return crmRepository.deleteProfile(id, propertyId); }
  async list(filters: any, page?: number, limit?: number) { return crmRepository.listProfiles(filters, page, limit); }
  async search(query: string, limit = 20, propertyId?: number) { return crmRepository.searchProfiles(query, limit, propertyId); }
  async mergeProfiles(keepId: number, mergeId: number, propertyId: number) { return crmRepository.mergeProfiles(keepId, mergeId, propertyId); }
  async getTimeline(guestId: number, propertyId: number) { return crmRepository.getGuestTimeline(guestId, propertyId); }
  async updateLifecycle(guestId: number, propertyId: number) { return crmRepository.updateLifecycleStage(guestId, propertyId); }
  async refreshAllLifecycles(propertyId: number) {
    const profiles = await crmRepository.listProfiles({ property_id: propertyId }, 1, 9999);
    let updated = 0;
    for (const profile of profiles.data) {
      const before = profile.lifecycle_stage;
      const after = await crmRepository.updateLifecycleStage(profile.id, propertyId);
      if (after && before !== after) updated += 1;
    }
    return { total: profiles.total, updated };
  }
}

export const guestProfileService = new GuestProfileService();
