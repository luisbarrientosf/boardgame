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
import { isRoomCode, parseAction } from './action.parser';

type Ack = (response: { ok: boolean; error?: string }) => void;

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
    if (!isRoomCode(body?.code)) return { ok: false, error: 'Invalid room code' };
    try {
      client.emit('room:state', this.rooms.view(user.id, body.code.toUpperCase()));
      return { ok: true };
    } catch (error) {
      return { ok: false, error: this.message(error) };
    }
  }

  @SubscribeMessage('game:action')
  async action(@ConnectedSocket() client: Socket, @MessageBody() body: { code?: unknown; action?: unknown }, ack?: Ack) {
    const user = client.data.user as AuthUser;
    try {
      if (!isRoomCode(body?.code)) throw new DomainError('BAD_REQUEST', 'Invalid room code');
      await this.rooms.act(user.id, body.code.toUpperCase(), parseAction(body.action));
      return { ok: true };
    } catch (error) {
      return { ok: false, error: this.message(error) };
    }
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

  private message(error: unknown): string {
    if (error instanceof DomainError) return error.message;
    this.logger.error(error);
    return 'Unexpected error';
  }
}
