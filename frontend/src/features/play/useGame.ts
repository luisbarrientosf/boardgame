import { useCallback, useEffect, useState } from 'react';
import { getSocket } from '../../shared/api/socket';
import type { GameAction, GameView, Room } from '../../shared/api/types';
import { toast } from '../../shared/ui/toast';

/** Subscribes to a room over Socket.IO and exposes the redacted game view + an action sender. */
export function useGame(code: string) {
  const [room, setRoom] = useState<Room | null>(null);
  const [game, setGame] = useState<GameView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const socket = getSocket();
    const watch = () =>
      socket.emit('room:watch', { code }, (res: { ok: boolean; error?: string }) => {
        if (!res.ok) setError(res.error ?? 'Room not found');
      });
    const onState = (payload: { room: Room; game: GameView | null }) => {
      if (payload.room.code !== code) return;
      setRoom(payload.room);
      // Ignore out-of-order snapshots.
      setGame((current) => (current && payload.game && payload.game.version < current.version ? current : payload.game));
    };
    socket.on('room:state', onState);
    socket.on('connect', watch); // re-sync after reconnects
    if (socket.connected) watch();
    return () => {
      socket.off('room:state', onState);
      socket.off('connect', watch);
    };
  }, [code]);

  const send = useCallback(
    (action: GameAction) =>
      new Promise<boolean>((resolve) => {
        setPending(true);
        getSocket()
          .timeout(8000)
          .emit('game:action', { code, action }, (err: Error | null, res?: { ok: boolean; error?: string }) => {
            setPending(false);
            if (err) toast('Connection problem, try again', 'error');
            else if (!res?.ok) toast(res?.error ?? 'Action rejected', 'error');
            resolve(!err && !!res?.ok);
          });
      }),
    [code],
  );

  return { room, game, error, pending, send };
}
