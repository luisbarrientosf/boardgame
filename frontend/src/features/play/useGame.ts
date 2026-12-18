import { useCallback, useEffect, useRef, useState } from 'react';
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

/** How long the board waits after a new attack roll so the 3D dice land before damage shows. */
export const DICE_SUSPENSE_MS = 1250;

/**
 * Plays incoming game states in order. When a state brings a new attack roll, the board keeps
 * showing the previous state for DICE_SUSPENSE_MS (the dice are rolling), then applies it.
 */
export function useDelayedGame(live: GameView | null) {
  const [shown, setShown] = useState<GameView | null>(live);
  const [lagging, setLagging] = useState(false);
  const queue = useRef<GameView[]>([]);
  const current = useRef<GameView | null>(live);
  const busy = useRef(false);

  const pump = useCallback(() => {
    if (busy.current) return;
    const next = queue.current.shift();
    if (!next) return setLagging(false);
    const prev = current.current;
    const newAttack = !!prev && !!next.lastRoll && next.lastRoll.kind === 'attack' && next.lastRoll.seq !== prev.lastRoll?.seq;
    if (!newAttack) {
      current.current = next;
      setShown(next);
      return pump();
    }
    busy.current = true;
    setLagging(true);
    setTimeout(() => {
      busy.current = false;
      current.current = next;
      setShown(next);
      pump();
    }, DICE_SUSPENSE_MS);
  }, []);

  useEffect(() => {
    if (!live) return;
    if (current.current && live.id !== current.current.id) queue.current = [];
    queue.current.push(live);
    pump();
  }, [live, pump]);

  return { game: shown, lagging };
}
