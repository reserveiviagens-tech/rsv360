import { PropertyRepository } from '../db/property.repository';

export class TenantService {
  constructor(private repo: PropertyRepository) {}

  async resolvePropertyId(userId?: number, requestedPropertyId?: number): Promise<number | null> {
    if (requestedPropertyId) {
      if (userId) {
        const access = await this.repo.validateUserAccess(requestedPropertyId, userId);
        if (!access) {
          return null;
        }
      }
      return requestedPropertyId;
    }

    if (userId) {
      return this.repo.getDefaultPropertyForUser(userId);
    }

    return null;
  }
}