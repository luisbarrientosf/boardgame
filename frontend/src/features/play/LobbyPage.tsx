import { Skull, Swords, Trophy } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { api } from '../../shared/api/http';
import { getSocket } from '../../shared/api/socket';
import type { Deck, MatchSummary, Room } from '../../shared/api/types';
import { useAuth } from '../../shared/store/auth';
import { useCatalog } from '../../shared/store/catalog';
import { cardArt } from '../../shared/ui/art';
import { openPreview } from '../../shared/ui/CardPreview';
import { ManaPip } from '../../shared/ui/ManaCost';
import { Button, CoinIcon, inputClass, Panel, SectionTitle, Spinner } from '../../shared/ui/primitives';
import { Scene } from '../../shared/ui/Scene';
import { COLOR_META } from '../../shared/ui/theme';
import { toast } from '../../shared/ui/toast';
import { DeckBox, deckChampion, deckColors, deckTitle } from '../decks/DeckBox';

export function LobbyPage() {
  const user = useAuth((s) => s.user)!;
  const navigate = useNavigate();
  const cards = useCatalog((s) => s.cards);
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

  const deck = decks.find((d) => d.id === deckId);
  const champion = deck && deckChampion(deck, cards);
  const realm = champion ? COLOR_META[champion.colors[0] ?? 'W'] : COLOR_META.W;
  const rooms = open.filter((r) => r.hostId !== user.id);
  const canPlay = !!deckId && !playing;

  return (
    <div className="grid gap-x-12 gap-y-10 xl:grid-cols-[minmax(0,1fr)_25rem]">
      {/* The chosen deck's champion watches over the lobby */}
      {champion && <Scene src={cardArt(champion.code)} dim={0.42} emberColor={realm.glow} position="50% 18%" />}

      <section className="min-w-0">
        {playing && (
          <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="panel-ornate mb-8 flex flex-wrap items-center justify-between gap-4 px-4 py-2">
            <span>
              <b className="block font-display text-lg text-gold">Your match is still going</b>
              <span className="text-mist">Room {playing.code}. Finish it before starting another one.</span>
            </span>
            <Button variant="success" onClick={() => navigate(`/play/${playing.code}`)}>
              Resume match
            </Button>
          </motion.div>
        )}

        <div className="mb-8 min-h-[9.5rem]">
          <AnimatePresence mode="wait">
            {deck && (
              <motion.div key={deck.id} initial={{ opacity: 0, x: -24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 12 }} transition={{ duration: 0.28 }}>
                <h1 className="text-metal font-display text-[clamp(2.4rem,5vw,4.2rem)] font-extrabold leading-[1.02]">{deckTitle(deck)}</h1>
                <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-lg [text-shadow:0_2px_6px_#000]">
                  <span className="flex gap-1">
                    {deckColors(deck, cards).map((c) => (
                      <ManaPip key={c} color={c} />
                    ))}
                  </span>
                  {champion && (
                    <button onClick={() => openPreview(champion)} className="font-bold underline decoration-gold/50 underline-offset-4 hover:decoration-gold">
                      Led by {champion.name}
                    </button>
                  )}
                  <Link to={`/decks/${deck.id}`} className="text-mist hover:text-gold">
                    Edit deck
                  </Link>
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <SectionTitle className="mb-5">Choose your deck</SectionTitle>
        {decks.length === 0 ? (
          <p className="text-mist">
            You have no playable deck. <Link to="/decks" className="font-bold text-gold underline underline-offset-4">Build one</Link> with at least 40 cards.
          </p>
        ) : (
          <div role="radiogroup" aria-label="Deck" className="grid grid-cols-[repeat(auto-fill,minmax(8.2rem,1fr))] gap-x-6 gap-y-7">
            {decks.map((d, i) => (
              <motion.button
                key={d.id}
                role="radio"
                aria-checked={deckId === d.id}
                aria-label={d.name}
                onClick={() => setDeckId(d.id)}
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: deckId === d.id ? -8 : 0 }}
                whileHover={{ y: -8 }}
                transition={{ type: 'spring', stiffness: 300, damping: 24, delay: Math.min(i, 9) * 0.025 }}
                className="group rounded-md"
              >
                <DeckBox deck={d} selected={deckId === d.id} />
              </motion.button>
            ))}
          </div>
        )}
      </section>

      <aside className="space-y-8 xl:pt-4">
        <Panel className="px-5 py-5">
          {waiting ? (
            <div className="space-y-4 text-center">
              <p>Send this code to your opponent</p>
              <p className="text-metal select-all font-display text-5xl font-extrabold tracking-[0.18em]">{waiting.code}</p>
              <div className="flex justify-center">
                <Spinner label="Waiting for them to join" />
              </div>
              <Button variant="ghost" onClick={() => cancel(waiting)}>
                Close the room
              </Button>
            </div>
          ) : (
            <div className="space-y-5">
              <div>
                <Button size="lg" className="w-full" disabled={!canPlay} onClick={playBot}>
                  <Swords className="h-6 w-6" aria-hidden /> Play vs bot
                </Button>
                <p className="mt-2.5 flex items-center justify-center gap-1.5 text-mist">
                  Win 50 <CoinIcon className="h-4 w-4" />
                </p>
              </div>
              <div>
                <Button variant="ghost" className="w-full" disabled={!canPlay} onClick={create}>
                  Create a room
                </Button>
                <p className="mt-2.5 flex items-center justify-center gap-1.5 text-mist">
                  Play a friend and win 100 <CoinIcon className="h-4 w-4" />
                </p>
              </div>
            </div>
          )}
          <div className="rule-gold my-5" />
          <form
            className="flex gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              join(code);
            }}
          >
            <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={6} placeholder="Room code" aria-label="Room code" className={`${inputClass} font-display font-bold tracking-[0.12em] placeholder:font-sans placeholder:font-normal placeholder:tracking-normal`} />
            <Button variant="ghost" disabled={code.length !== 6 || !canPlay}>
              Join
            </Button>
          </form>
        </Panel>

        <div>
          <SectionTitle className="mb-3">Open rooms</SectionTitle>
          {rooms.length === 0 && <p className="text-mist">Nobody is waiting right now. Create a room and it will show up here for others.</p>}
          <ul className="space-y-2">
            {rooms.map((r) => (
              <li key={r.code} className="panel-inset flex items-center justify-between gap-3 rounded-md px-4 py-2.5">
                <div className="min-w-0">
                  <p className="truncate font-bold">{r.players[0]?.username}</p>
                  <p className="truncate text-sm text-mist">{r.players[0]?.deckName}</p>
                </div>
                <Button size="sm" disabled={!canPlay} onClick={() => join(r.code)}>
                  Join
                </Button>
              </li>
            ))}
          </ul>
        </div>

        {history.length > 0 && (
          <div>
            <SectionTitle className="mb-3">Recent matches</SectionTitle>
            <ul className="space-y-1.5">
              {history.slice(0, 6).map((m) => {
                const won = m.winnerId === user.id;
                const opp = m.players.find((p) => p.userId !== user.id);
                return (
                  <li key={m.gameId} className="panel-inset flex items-center gap-3 rounded-md px-4 py-2" title={m.endReason ?? undefined}>
                    {won ? <Trophy className="h-5 w-5 shrink-0 text-gold" aria-hidden /> : <Skull className="h-5 w-5 shrink-0 text-mist" aria-hidden />}
                    <span className="min-w-0 flex-1 truncate">
                      <b className={won ? 'text-gold' : 'text-foe'}>{won ? 'Victory' : 'Defeat'}</b> vs {opp?.username}
                    </span>
                    <span className="shrink-0 text-sm text-mist">{m.turns} turns</span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </aside>
    </div>
  );
}
