"use strict";
(() => {
const questions = window.casinoQuestions;
const STAKES = [0, 50, 100, 200];
const MAX_PLAYERS = 80;
const POINT_SCALE = 1000;
const random = bytes => Array.from(crypto.getRandomValues(new Uint8Array(bytes)), byte => byte.toString(16).padStart(2, "0")).join("");
const token = () => random(24);
function problem(message, status = 400) {
  throw Object.assign(new Error(message), { status });
}

function serialize(room, key) {
  const player = room.players.get(key);
  const question = questions[room.index];
  const canReveal = room.phase === "reveal";
  const active = room.phase === "open" || room.phase === "clue";
  const opening = player && room.opening.get(key);
  const bet = player && (room.phase === "open" ? opening : room.final.get(key));
  return {
    code: room.code,
    host: key === room.host,
    you: player && { id: player.seat, name: player.name, chips: player.chips },
    phase: room.phase,
    version: room.version,
    hand: room.index + 1,
    handCount: questions.length,
    seconds: room.seconds,
    deadline: active ? room.ends : null,
    serverTime: Date.now(),
    count: room.players.size,
    submitted: room.phase === "open" ? room.opening.size : canReveal
      ? Array.from(room.players.values()).filter(player => player.last.answered).length
      : room.final.size,
    question: (active || canReveal) && {
      prompt: question.prompt, options: question.options, category: question.category,
      special: Boolean(question.clue),
      clue: room.phase !== "open" ? question.clue : undefined,
      correct: canReveal ? question.correct : undefined,
      explanation: canReveal ? question.explanation : undefined
    },
    bet: active && bet && { answer: bet.answer, stake: bet.stake },
    opening: room.phase === "clue" && opening && { answer: opening.answer, stake: opening.stake },
    stakes: active && player ? allowedStakes(room, key).filter(stake => stake <= player.chips) : [],
    leaderboard: Array.from(room.players.values())
      .sort((a, b) => b.points - a.points || a.seat - b.seat)
      .map(({ seat, name, chips, points, correct, last }) => ({
        id: seat, name, chips, points: points / POINT_SCALE, correct,
        last: (canReveal || room.phase === "finished") && last
      })),
    answerKey: room.phase === "finished" ? questions : undefined
  };
}

function enterPhase(room, phase, duration) {
  room.phase = phase;
  room.started = Date.now();
  room.duration = duration;
  room.ends = room.started + duration;
  clearTimeout(room.timer);
  if (duration) room.timer = setTimeout(() => completeWindow(room), duration);
}

function deal(room) {
  room.index += 1;
  if (room.index === questions.length) {
    enterPhase(room, "finished", 0);
    return;
  }
  room.opening = new Map();
  room.final = new Map();
  enterPhase(room, "open", room.seconds * 1000);
}

function allowedStakes(room, key) {
  const opening = room.opening.get(key);
  if (room.phase !== "clue" || !opening) return STAKES;
  return [...new Set(STAKES.filter(stake => stake <= opening.stake).concat(opening.stake * 2))];
}

function recordBet(room, key, data, now) {
  const player = room.players.get(key);
  if (!player) problem("Join as a player to place a bet.", 403);
  if (!["open", "clue"].includes(room.phase) || room.phase !== data.phase || room.index + 1 !== data.hand) {
    problem("This betting window has closed.", 409);
  }
  if (now >= room.ends) {
    problem("This betting window has closed.", 409);
  }
  const bets = room.phase === "open" ? room.opening : room.final;
  if (bets.has(key)) return;
  if (!Number.isInteger(data.answer) || data.answer < 0 || data.answer >= questions[room.index].options.length) {
    problem("Choose one of the answer cards.");
  }
  if (!allowedStakes(room, key).includes(data.stake) || data.stake > player.chips) {
    problem("Choose an available stake.");
  }
  bets.set(key, { answer: data.answer, stake: data.stake, elapsed: Math.max(0, now - room.started) });
  if (bets.size === room.players.size) advancePhase(room);
}

function advancePhase(room) {
  if (room.phase === "open" && questions[room.index].clue) {
    enterPhase(room, "clue", Math.max(10, Math.ceil(room.seconds / 2)) * 1000);
  } else if (room.phase === "open" || room.phase === "clue") {
    settle(room);
  }
}

function settle(room) {
  const question = questions[room.index];
  const hasClue = room.phase === "clue";
  const openingDuration = room.seconds * 1000;
  const totalDuration = openingDuration + (hasClue ? room.duration : 0);
  for (const [key, player] of room.players) {
    const opening = room.opening.get(key);
    const revision = room.final.get(key);
    const bet = revision ?? opening;
    const elapsed = hasClue
      ? (opening?.elapsed ?? openingDuration) + (revision?.elapsed ?? room.duration)
      : bet?.elapsed ?? totalDuration;
    const speed = Math.max(0, 1 - elapsed / totalDuration);
    const correct = bet?.answer === question.correct;
    const stake = bet?.stake ?? 0;
    const chipChange = correct ? stake : -stake;
    const base = !bet ? -1 : correct
      ? 10 + stake + Math.round((20 + stake / 2) * speed)
      : -(Math.round(5 - 3 * speed + stake * (1 - speed / 2)));
    // The seat residue stays below one point across all hands and is unique per player.
    const points = base * POINT_SCALE + player.seat;
    player.points += points;
    player.chips += chipChange;
    player.correct += Number(correct);
    player.last = {
      correct, answered: Boolean(bet), answer: bet?.answer, stake, chipChange,
      elapsed: Math.round(elapsed), points: points / POINT_SCALE
    };
  }
  enterPhase(room, "reveal", 0);
}

function joinRoom(room, name) {
  if (room.phase !== "lobby") problem("This room has already started. Use your original browser tab to reconnect.", 409);
  if (typeof name !== "string") problem("Enter a player name.");
  name = name.trim();
  if (!name || name.length > 28) problem("Use a name of 1 to 28 characters.");
  if (room.players.size >= MAX_PLAYERS) problem("This room is full.", 409);
  if (Array.from(room.players.values()).some(player => player.name.toLowerCase() === name.toLowerCase())) {
    problem("That name is taken. Choose another name.", 409);
  }
  const key = token();
  room.players.set(key, { seat: room.players.size + 1, name, chips: 1000, points: 0, correct: 0 });
  return { code: room.code, token: key };
}

function completeWindow(room) {
  if (Date.now() < room.ends) {
    room.timer = setTimeout(() => completeWindow(room), room.ends - Date.now());
    return;
  }
  advancePhase(room);
  notify(room);
}

function notify(room) {
  room.version += 1;
  room.broadcast();
}

function makeRoom(seconds, broadcast) {
  if (![15, 20, 30, 45, 60].includes(seconds)) problem("Choose a timer setting.");
  return {
    code: random(4).toUpperCase(), seconds, host: token(), version: 0,
    index: -1, phase: "lobby", broadcast, players: new Map(), opening: new Map(), final: new Map()
  };
}

function command(room, route, data) {
  const now = Date.now();
  if (route === "/join") {
    const seat = joinRoom(room, data.name);
    notify(room);
    return seat;
  }
  if (data.token !== room.host && !room.players.has(data.token)) {
    problem("This seat is unavailable. Rejoin with your room code.", 401);
  }
  if (["open", "clue"].includes(room.phase) && now >= room.ends) {
    advancePhase(room);
    notify(room);
  }
  if (route === "/state") return serialize(room, data.token);
  if (route === "/bet") recordBet(room, data.token, data, now);
  else if (route === "/next") {
    if (data.token !== room.host) problem("Only the host can deal a hand.", 403);
    if (!room.players.size) problem("At least one player must join before you deal.");
    if (!["lobby", "reveal"].includes(room.phase) || room.phase !== data.phase || room.index + 1 !== data.hand) {
      problem("The table has already advanced.", 409);
    }
    deal(room);
  } else problem("Unknown game request.", 404);
  notify(room);
  return { ok: true };
}

window.createCasinoTransport = function createCasinoTransport(onSnapshot, onStatus) {
  const peerId = code => "confidence-casino-pages-" + code.toLowerCase();
  const peerOptions = { secure: true };
  const clients = new Map();
  const pending = new Map();
  let library;
  let room;
  let peer;
  let link;
  let requestedCode;
  let localSeat;
  let solo = false;
  let counter = 0;
  let connecting = null;

  function loadPeer() {
    if (window.Peer) return Promise.resolve();
    if (library) return library;
    library = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      const failure = () => {
        clearTimeout(timer);
        script.remove();
        library = undefined;
        reject(new Error("Could not load the live-room connection service. Try again or play solo."));
      };
      const timer = setTimeout(failure, 12000);
      script.src = "https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js";
      script.onload = () => {
        clearTimeout(timer);
        if (window.Peer) resolve();
        else failure();
      };
      script.onerror = failure;
      document.head.append(script);
    });
    return library;
  }

  function openPeer(id) {
    return new Promise((resolve, reject) => {
      const candidate = id ? new window.Peer(id, peerOptions) : new window.Peer(peerOptions);
      let ready = false;
      const timer = setTimeout(() => {
        candidate.destroy();
        reject(new Error("The live-room connection service did not respond. Try again."));
      }, 11000);
      candidate.on("open", () => {
        clearTimeout(timer);
        ready = true;
        resolve(candidate);
      });
      candidate.on("error", error => {
        if (!ready) {
          clearTimeout(timer);
          candidate.destroy();
          reject(new Error("Could not connect to the live-room service. " + error.message));
        } else if (error.type === "peer-unavailable" && connecting) {
          connecting(new Error("The host’s room is unavailable. Check the room link and ask the host to keep the game tab open."));
        }
      });
      candidate.on("disconnected", () => {
        if (candidate.destroyed || !candidate.disconnected) return;
        try { candidate.reconnect(); } catch {}
      });
    });
  }

  function localSnapshot(key) {
    const state = serialize(room, key);
    if (solo) state.solo = true;
    return state;
  }

  function broadcast() {
    if (localSeat) onSnapshot(localSnapshot(localSeat));
    for (const [connection, key] of clients) {
      if (connection.open && room.players.has(key)) {
        try { connection.send({ type: "snapshot", data: serialize(room, key) }); }
        catch { connection.close(); }
      }
    }
  }

  function hostConnection(connection) {
    const admissionTimer = setTimeout(() => {
      if (!clients.has(connection)) connection.close();
    }, 20000);
    connection.on("close", () => {
      clearTimeout(admissionTimer);
      clients.delete(connection);
    });
    connection.on("error", () => connection.close());
    connection.on("data", message => {
      if (!message || typeof message.id !== "number" ||
        !["/join", "/state", "/bet"].includes(message.route)) return;
      const { route, id } = message;
      const input = message.data ?? {};
      const bound = clients.get(connection);
      try {
        if (route === "/join" && bound) problem("This connection already has a seat.", 409);
        if (route !== "/join" && (!room.players.has(input.token) || bound && bound !== input.token)) {
          problem("This seat is unavailable. Rejoin with your room code.", 401);
        }
        const result = command(room, route, input);
        if (route === "/join") clients.set(connection, result.token);
        if (route === "/state") clients.set(connection, input.token);
        if (connection.open) connection.send({ type: "reply", id, data: result });
      } catch (error) {
        if (connection.open) connection.send({ type: "reply", id, error: error.message, status: error.status });
      }
    });
  }

  async function connectTo(code) {
    if (!/^[0-9A-F]{8}$/.test(code)) problem("Enter the eight-character room code.");
    if (link?.open && requestedCode === code) return;
    await loadPeer();
    if (!peer || peer.destroyed) peer = await openPeer();
    const connection = peer.connect(peerId(code), { reliable: true, serialization: "json" });
    if (!connection) problem("Could not open a connection to the host.");
    await new Promise((resolve, reject) => {
      let waiting = true;
      const fail = error => {
        if (!waiting) return;
        waiting = false;
        clearTimeout(timer);
        connecting = null;
        connection.close();
        reject(error);
      };
      connecting = fail;
      const timer = setTimeout(() => fail(new Error("Could not reach the host. Try another network or ask the host to send a new room link.")), 15000);
      connection.on("open", () => {
        if (!waiting) return;
        waiting = false;
        clearTimeout(timer);
        connecting = null;
        link = connection;
        requestedCode = code;
        onStatus("Connected to host");
        resolve();
      });
      connection.on("error", () => {
        if (waiting) fail(new Error("The browser could not connect to the host."));
        else connection.close();
      });
      connection.on("close", () => {
        if (waiting) {
          fail(new Error("The connection to the host closed."));
          return;
        }
        if (link !== connection) return;
        link = null;
        for (const operation of pending.values()) {
          clearTimeout(operation.timer);
          operation.reject(new Error("Connection to the host closed. Refresh this tab to reconnect."));
        }
        pending.clear();
        onStatus("Disconnected. Refresh this tab to reconnect to the host.");
      });
      connection.on("data", message => {
        if (link !== connection || !message) return;
        if (message.type === "snapshot") onSnapshot(message.data);
        if (message.type !== "reply") return;
        const operation = pending.get(message.id);
        if (!operation) return;
        pending.delete(message.id);
        clearTimeout(operation.timer);
        if (message.error) operation.reject(Object.assign(new Error(message.error), { status: message.status }));
        else operation.resolve(message.data);
      });
    });
  }

  function remote(route, data) {
    return new Promise((resolve, reject) => {
      const id = ++counter;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error("The host did not respond. Refresh this tab or try again."));
      }, 9000);
      pending.set(id, { resolve, reject, timer });
      link.send({ id, route, data });
    });
  }

  return {
    get isLocal() { return Boolean(room); },
    async request(route, data) {
      if (route === "/create" || route === "/solo") {
        room = makeRoom(data.seconds, broadcast);
        solo = route === "/solo";
        try {
          if (solo) {
            localSeat = command(room, "/join", { name: "You" }).token;
          } else {
            await loadPeer();
            peer = await openPeer(peerId(room.code));
            peer.on("connection", hostConnection);
            localSeat = room.host;
          }
          return { code: room.code, token: localSeat };
        } catch (error) {
          room = undefined;
          localSeat = undefined;
          throw error;
        }
      }
      if (room) {
        if (route === "/state") {
          const snapshot = command(room, route, data);
          if (solo) snapshot.solo = true;
          return snapshot;
        }
        if (solo && route === "/next") data = { ...data, token: room.host };
        return command(room, route, data);
      }
      await connectTo(String(data.code ?? "").trim().toUpperCase());
      return remote(route, data);
    }
  };
};
})();
