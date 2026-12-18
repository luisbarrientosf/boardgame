import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { api } from '../../shared/api/http';
import { getSocket } from '../../shared/api/socket';
import type { Deck, MatchSummary, Room } from '../../shared/api/types';
import { useAuth } from '../../shared/store/auth';
import { Button, PageTitle, Panel } from '../../shared/ui/primitives';
import { toast } from '../../shared/ui/toast';

export function LobbyPage() {
  const user = useAuth((s) => s.user)!;
  const navigate = useNavigate();
  const [decks, setDecks] = useState<Deck[]>([]);
  const [deckId, setDeckId] = useState('');
  const [open, setOpen] = useState<Room[]>([]);
  const [mine, setMine] = useState<Room[]>([]);
  const [history, setHistory] = useState<MatchSummary[]>([]);
  const [code, setCode] = useState('');

  useEffect(() => {
    api.decks().then((d) => {
      const valid = d.filter((x) => x.valid);
      setDecks(valid);
      setDeckId((current) => current || valid[0]?.id || '');
    });
    api.openRooms().then(setOpen);
    api.myRooms().then(setMine);
    api.matches().then(setHistory).catch(() => undefined);

    const socket = getSocket();
    const onRooms = (rooms: Room[]) => setOpen(rooms);
    const onRoom = ({ room }: { room: Room }) => {
      if (room.status === 'playing') navigate(`/play/${room.code}`);
    };
    socket.on('lobby:rooms', onRooms);
    socket.on('room:state', onRoom);
    return () => {
      socket.off('lobby:rooms', onRooms);
      socket.off('room:state', onRoom);
    };
  }, [navigate]);

  const playing = mine.find((r) => r.status === 'playing');
  const waiting = mine.find((r) => r.status === 'waiting');

  async function create() {
    try {
      const room = await api.createRoom(deckId);
      setMine([room]);
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  }

  async function playBot() {
    try {
      const room = await api.createBotRoom(deckId);
      navigate(`/play/${room.code}`);
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  }

  async function join(roomCode: string) {
    try {
      const room = await api.joinRoom(roomCode.trim().toUpperCase(), deckId);
      navigate(`/play/${room.code}`);
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  }

  async function cancel(room: Room) {
    await api.closeRoom(room.code);
    setMine([]);
  }

  return (
    <>
      <PageTitle title="Battle Lobby" subtitle="Create a room and share its code, or join an open one." />

      {playing && (
        <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="mb-6 flex items-center justify-between rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4">
          <span>You have a game in progress (room <b>{playing.code}</b>).</span>
          <Button variant="success" onClick={() => navigate(`/play/${playing.code}`)}>Resume game</Button>
        </motion.div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <Panel className="space-y-4 lg:col-span-1">
          <h2 className="font-display text-lg text-gold">1. Choose your deck</h2>
          {decks.length === 0 ? (
            <p className="text-sm text-slate-400">No valid decks. <Link to="/decks" className="text-amber-300 underline">Build one</Link>.</p>
          ) : (
            <div className="space-y-2">
              {decks.map((d) => (
                <label key={d.id} className={`flex cursor-pointer items-center justify-between rounded-lg border px-3 py-2 transition ${deckId === d.id ? 'border-amber-400/70 bg-amber-400/10' : 'border-edge hover:bg-white/5'}`}>
                  <span className="flex items-center gap-2">
                    <input type="radio" name="deck" className="accent-amber-400" checked={deckId === d.id} onChange={() => setDeckId(d.id)} />
                    {d.name}
                  </span>
                  <span className="text-xs text-slate-500">{d.cardCount} cards</span>
                </label>
              ))}
            </div>
          )}
        </Panel>

        <Panel className="space-y-4">
          <h2 className="font-display text-lg text-gold">2. Create a room</h2>
          {waiting ? (
            <div className="space-y-4 text-center">
              <p className="text-sm text-slate-400">Share this code with your opponent:</p>
              <p className="font-display text-4xl font-extrabold tracking-[0.3em] text-amber-300">{waiting.code}</p>
              <div className="flex items-center justify-center gap-2 text-sm text-slate-400">
                <span className="h-2 w-2 animate-ping rounded-full bg-emerald-400" /> Waiting for an opponent…
              </div>
              <Button variant="ghost" onClick={() => cancel(waiting)}>Cancel</Button>
            </div>
          ) : (
            <div className="space-y-2">
              <Button className="w-full" disabled={!deckId || !!playing} onClick={create}>Create room</Button>
              <Button variant="ghost" className="w-full" disabled={!deckId || !!playing} onClick={playBot}>🤖 Play vs Bot</Button>
              <p className="text-center text-xs text-slate-500">Practice match · +50 coins if you win</p>
            </div>
          )}
          <div className="border-t border-edge pt-4">
            <h3 className="mb-2 text-sm font-medium text-slate-300">Join with a code</h3>
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); join(code); }}>
              <input value={code} onChange={(e) => setCode(e.target.value)} maxLength={6} placeholder="ABC123" className="w-full rounded-lg border border-edge bg-night/70 px-3 py-2 font-mono uppercase tracking-widest outline-none focus:border-amber-400/60" />
              <Button disabled={code.length !== 6 || !deckId}>Join</Button>
            </form>
          </div>
        </Panel>

        <Panel className="space-y-3">
          <h2 className="font-display text-lg text-gold">Open rooms</h2>
          {open.filter((r) => r.hostId !== user.id).length === 0 && <p className="text-sm text-slate-500">No open rooms right now.</p>}
          {open.filter((r) => r.hostId !== user.id).map((r) => (
            <div key={r.code} className="flex items-center justify-between rounded-lg bg-white/5 px-3 py-2">
              <div>
                <p className="font-medium">{r.players[0]?.username}</p>
                <p className="text-xs text-slate-500">{r.players[0]?.deckName} · {r.code}</p>
              </div>
              <Button disabled={!deckId || !!playing} onClick={() => join(r.code)}>Join</Button>
            </div>
          ))}
        </Panel>
      </div>

      {history.length > 0 && (
        <Panel className="mt-6">
          <h2 className="mb-3 font-display text-lg text-gold">Recent matches</h2>
          <ul className="divide-y divide-edge text-sm">
            {history.map((m) => {
              const won = m.winnerId === user.id;
              const opp = m.players.find((p) => p.userId !== user.id);
              return (
                <li key={m.gameId} className="flex items-center justify-between py-2">
                  <span><b className={won ? 'text-emerald-400' : 'text-red-400'}>{won ? 'Victory' : 'Defeat'}</b> vs {opp?.username}</span>
                  <span className="text-slate-500">{m.turns} turns · {m.endReason}</span>
                </li>
              );
            })}
          </ul>
        </Panel>
      )}
    </>
  );
}
