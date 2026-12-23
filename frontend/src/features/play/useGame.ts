import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { getSocket } from '../../shared/api/socket';
import type { GameAction, GameView, Room, Square } from '../../shared/api/types';
import { toast } from '../../shared/ui/toast';
import { FLIGHT_MS, type BattleFxHandle } from './fx/BattleFx';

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

/** The opponent is holding one of their units, aiming at `over` (live hint, not a game action). */
export type FoeGrab = { iid: string; over: Square | null };

/**
 * Live "grab" hints between the two players: `sendGrab` tells the opponent which unit you are holding
 * (throttled; null = released) and `foeGrab` is what the opponent is holding right now.
 */
export function useGrab(code: string) {
  const [foeGrab, setFoeGrab] = useState<FoeGrab | null>(null);
  const last = useRef<{ at: number; sig: string; timer?: ReturnType<typeof setTimeout> }>({ at: 0, sig: '' });

  useEffect(() => {
    const socket = getSocket();
    let stale: ReturnType<typeof setTimeout> | undefined;
    const onGrab = (g: { iid: string | null; over: Square | null }) => {
      clearTimeout(stale);
      setFoeGrab(g.iid ? { iid: g.iid, over: g.over } : null);
      // Safety net: forget a grab if the release never arrives (disconnect, tab closed)
      if (g.iid) stale = setTimeout(() => setFoeGrab(null), 8000);
    };
    socket.on('game:grab', onGrab);
    return () => {
      clearTimeout(stale);
      socket.off('game:grab', onGrab);
    };
  }, [code]);

  const sendGrab = useCallback(
    (iid: string | null, over: Square | null = null) => {
      const sig = `${iid}|${over?.x},${over?.y}`;
      const l = last.current;
      if (sig === l.sig) return;
      clearTimeout(l.timer);
      const emit = () => {
        l.at = Date.now();
        l.sig = sig;
        getSocket().emit('game:grab', { code, iid, ...(over ?? {}) });
      };
      const wait = 70 - (Date.now() - l.at);
      // Releases go out at once; moves are throttled but the latest one is always delivered
      if (iid === null || wait <= 0) emit();
      else l.timer = setTimeout(emit, wait);
    },
    [code],
  );

  return { foeGrab, sendGrab };
}

/** How long the board waits after a new attack roll so the 3D dice land before damage shows. */
export const DICE_SUSPENSE_MS = 1250;

/**
 * Plays incoming game states in order. When a state brings a new attack roll, the board keeps
 * showing the previous state for DICE_SUSPENSE_MS (the dice are rolling), then applies it.
 */
export function useDelayedGame(live: GameView | null, fx?: RefObject<BattleFxHandle | null>) {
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
    const show = () => {
      current.current = next;
      setShown(next);
      // After the paint, so new pieces are already measurable
      if (prev && prev.id === next.id) requestAnimationFrame(() => fx?.current?.applied(prev, next));
      pump();
    };
    const roll = next.lastRoll;
    const strikes = !!prev && prev.id === next.id && !!roll && roll.seq !== prev.lastRoll?.seq && (roll.kind === 'attack' || roll.kind === 'spell');
    if (!strikes) return show();
    // Dice need time to land; flat damage only waits for the swing or the projectile
    const wait = roll.rolls.length ? DICE_SUSPENSE_MS : FLIGHT_MS;
    busy.current = true;
    setLagging(true);
    fx?.current?.strike(prev, next, wait);
    setTimeout(() => {
      busy.current = false;
      show();
    }, wait);
  }, [fx]);

  useEffect(() => {
    if (!live) return;
    if (current.current && live.id !== current.current.id) queue.current = [];
    queue.current.push(live);
    pump();
  }, [live, pump]);

  return { game: shown, lagging };
}
