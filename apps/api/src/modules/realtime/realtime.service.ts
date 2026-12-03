import { Injectable } from '@nestjs/common';
import type { Namespace } from 'socket.io';
import { maskConfidential } from '../../common/field-mask/mask';
import { Rooms } from './rooms';

/**
 * Emit API for other modules (`realtime.toUser(...)`, `toBranch(...)`). Payloads are masked with an EMPTY group set,
 * so confidential groups can never leave through a socket (doc 03 section 7). Sockets are hints; REST is the truth.
 */
@Injectable()
export class RealtimeService {
  private namespace?: Namespace;

  attach(namespace: Namespace): void {
    this.namespace = namespace;
  }

  emit(room: string, event: string, payload: unknown): void {
    if (!this.namespace) return;
    this.namespace.to(room).emit(event, maskConfidential(payload, new Set()).value);
  }

  toUser(userId: string, event: string, payload: unknown): void {
    this.emit(Rooms.user(userId), event, payload);
  }

  toBranch(branchId: string, event: string, payload: unknown): void {
    this.emit(Rooms.branch(branchId), event, payload);
  }

  toRequirement(kind: 'enquiry' | 'placement', id: string, event: string, payload: unknown): void {
    this.emit(Rooms.requirement(kind, id), event, payload);
  }

  /** Requirement room minus the given vendors' own rooms: staff-only hints (e.g. other vendors' quotes). */
  toRequirementExceptVendors(
    kind: 'enquiry' | 'placement',
    id: string,
    vendorIds: readonly string[],
    event: string,
    payload: unknown,
  ): void {
    if (!this.namespace) return;
    const masked = maskConfidential(payload, new Set()).value;
    const room = this.namespace.to(Rooms.requirement(kind, id));
    (vendorIds.length ? room.except(vendorIds.map((v) => Rooms.vendor(v))) : room).emit(
      event,
      masked,
    );
  }

  toVendor(vendorId: string, event: string, payload: unknown): void {
    this.emit(Rooms.vendor(vendorId), event, payload);
  }

  /**
   * Tells the client its session ended (`session.revoked`) and closes its sockets. With `deviceRowId` only that
   * device's sockets are closed; without it every socket of the user is.
   */
  async revokeSessions(userId: string, reason: string, deviceRowId?: string): Promise<void> {
    if (!this.namespace) return;
    const sockets = await this.namespace.in(Rooms.user(userId)).fetchSockets();
    for (const s of sockets) {
      const data = s.data as { user?: { deviceId?: string } };
      if (deviceRowId && data.user?.deviceId !== deviceRowId) continue;
      s.emit('session.revoked', { reason });
      s.disconnect(true);
    }
  }
}
