import { Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { AuthUser } from '../../../shared/auth/auth-user';
import { verifyToken } from '../../../shared/auth/jwt-auth.guard';
import { DomainError } from '../../../shared/domain/domain-error';
import { RoomService } from '../application/room.service';
import { LOBBY_UPDATED, ROOM_UPDATED, RoomUpdatedEvent } from '../domain/room';
import { isCoord, isRoomCode, parseAction } from './action.parser';

/** Max rate of grab hints per socket (~16/s) */
const GRAB_MIN_INTERVAL_MS = 60;
/** Actions and room requests a socket may send per second */
const MAX_REQUESTS_PER_SECOND = 20;
const TOO_FAST = 'Too many actions at once, slow down';

/**
 * Real-time channel (Socket.IO namespace /game). See docs/specs/005-online-rooms.md for the event contract.
 * Each socket joins a private "user:<id>" room so every player receives their own redacted view.
 */
@WebSocketGateway({ namespace: '/game', cors: { origin: process.env.CORS_ORIGIN ?? 'http://localhost:5173', credentials: true } })
export class GameGateway implements OnGatewayConnection {
  private readonly logger = new Logger(GameGateway.name);
  @WebSocketServer() server: Server;

  constructor(
    private readonly rooms: RoomService,
    private readonly jwt: JwtService,
  ) {}

  handleConnection(client: Socket) {
    try {
      const user = verifyToken(this.jwt, String(client.handshake.auth?.token ?? ''));
      client.data.user = user;
      void client.join(`user:${user.id}`);
    } catch {
      client.emit('error:auth', { message: 'Unauthorized' });
      client.disconnect(true);
    }
  }

  @SubscribeMessage('room:watch')
  watch(@ConnectedSocket() client: Socket, @MessageBody() body: { code?: unknown }) {
    const user = client.data.user as AuthUser;
    if (this.tooFast(client)) return { ok: false, error: TOO_FAST };
    if (!isRoomCode(body?.code)) return { ok: false, error: 'Invalid room code' };
    try {
      client.emit('room:state', this.rooms.view(user.id, body.code.toUpperCase()));
      return { ok: true };
    } catch (error) {
      return { ok: false, error: this.message(error) };
    }
  }

  @SubscribeMessage('game:action')
  async action(@ConnectedSocket() client: Socket, @MessageBody() body: { code?: unknown; action?: unknown }) {
    if (this.tooFast(client)) return { ok: false, error: TOO_FAST };
    const user = client.data.user as AuthUser;
    try {
      if (!isRoomCode(body?.code)) throw new DomainError('BAD_REQUEST', 'Invalid room code');
      await this.rooms.act(user.id, body.code.toUpperCase(), parseAction(body.action));
      return { ok: true };
    } catch (error) {
      return { ok: false, error: this.message(error) };
    }
  }

  /**
   * Live "grab" hint: the active player is holding one of their units (iid) and aiming at square x,y.
   * Relayed to the opponent only, as `game:grab`; iid null means the unit was released. Throttled per socket.
   */
  @SubscribeMessage('game:grab')
  grab(@ConnectedSocket() client: Socket, @MessageBody() body: { code?: unknown; iid?: unknown; x?: unknown; y?: unknown }) {
    const user = client.data.user as AuthUser;
    const now = Date.now();
    const released = body?.iid === null;
    if (!released && now - ((client.data.lastGrabAt as number | undefined) ?? 0) < GRAB_MIN_INTERVAL_MS) return;
    client.data.lastGrabAt = now;
    if (!isRoomCode(body?.code)) return;
    if (!released && (typeof body.iid !== 'string' || body.iid.length > 64)) return;
    const coord = (v: unknown) => (isCoord(v) ? v : null);
    const iid = released ? null : (body.iid as string);
    const to = this.rooms.grabRecipient(user.id, body.code.toUpperCase(), iid);
    if (!to) return;
    const x = coord(body.x);
    const y = coord(body.y);
    this.server.to(`user:${to}`).emit('game:grab', { iid, over: x !== null && y !== null ? { x, y } : null });
  }

  @OnEvent(ROOM_UPDATED)
  broadcastRoom({ code }: RoomUpdatedEvent) {
    for (const userId of this.rooms.playerIds(code)) {
      this.server.to(`user:${userId}`).emit('room:state', this.rooms.view(userId, code));
    }
  }

  @OnEvent(LOBBY_UPDATED)
  broadcastLobby() {
    this.server.emit('lobby:rooms', this.rooms.openRooms());
  }

  /** Counts the requests of a socket in one-second windows. */
  private tooFast(client: Socket): boolean {
    const now = Date.now();
    const current = client.data.requests as { since: number; count: number } | undefined;
    const window = current && now - current.since < 1000 ? current : { since: now, count: 0 };
    window.count++;
    client.data.requests = window;
    return window.count > MAX_REQUESTS_PER_SECOND;
  }

  private message(error: unknown): string {
    if (error instanceof DomainError) return error.message;
    this.logger.error(error);
    return 'Unexpected error';
  }
}
