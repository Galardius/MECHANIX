import type {AuditLogInput, AuditRepository} from '../repositories/types';

export class AuditService {
  constructor(private readonly repository: AuditRepository) {}

  async record(entry: AuditLogInput): Promise<void> {
    await this.repository.append(entry);
  }
}
