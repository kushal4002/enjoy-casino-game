"use strict";
const get = id => document.getElementById(id);
const letters = ["A", "B", "C", "D"];
const suits = ["♠", "♥", "♣", "♦"];
const coins = new Intl.NumberFormat("en-US");
const points = new Intl.NumberFormat("en-US", { minimumFractionDigits: 3, maximumFractionDigits: 3 });
let session;
let role;
let view;
let selected = null;
let stake = 0;
let busy = false;
let clockEnd = 0;
let timedOut = false;
let soundEnabled = false;
let audio;
let soundBus;
let noise;

const signed = value => (value > 0 ? "+" : "") + points.format(value);

const transport = window.createCasinoTransport(snapshot => {
  if (session?.code === snapshot.code) render(snapshot);
}, status => { get("connection").textContent = status; });
const request = (route, values) => transport.request(route, values);
const seatStorage = "confidence-pages-seat:" + location.pathname;

function showError(error) {
  get("error").textContent = error.message || "This action could not be completed.";
}

async function perform(action, button) {
  if (busy) return;
  busy = true;
  button.disabled = true;
  get("error").textContent = "";
  try { await action(); }
  catch (error) { showError(error); }
  finally {
    busy = false;
    button.disabled = false;
    if (view) updateAction();
  }
}

function playerInvite(code) {
  const invite = new URL(location.href);
  invite.search = "";
  invite.hash = "";
  invite.searchParams.set("room", code);
  return invite;
}

async function connect(credentials, seatRole) {
  const snapshot = await request("/state", credentials);
  if (seatRole === "player" && (snapshot.host || !snapshot.you)) {
    throw new Error("Could not open your player seat. Ask the host for the player invite link.");
  }
  role = seatRole;
  session = credentials;
  if (role !== "solo") {
    // The address bar is safe to share. Host credentials stay in the original tab.
    history.replaceState(null, "", playerInvite(session.code));
  }
  if (role === "player") {
    try { sessionStorage.setItem(seatStorage, JSON.stringify(session)); } catch {}
  }
  render(snapshot);
}

function render(snapshot) {
  if (view && snapshot.version < view.version) return;
  if (role === "player" && (snapshot.host || !snapshot.you)) return;
  get("connection").textContent = snapshot.solo ? "Solo play" : "Live · Room " + snapshot.code;
  const phaseChanged = !view || snapshot.phase !== view.phase || snapshot.hand !== view.hand;
  if (phaseChanged) {
    selected = snapshot.bet?.answer ?? snapshot.opening?.answer ?? null;
    stake = snapshot.bet?.stake ?? snapshot.opening?.stake ?? 0;
    if (snapshot.phase === "open") playSound("deal");
    if (snapshot.phase === "clue") playSound("clue");
    if (snapshot.phase === "reveal") {
      const result = snapshot.leaderboard.find(row => row.id === snapshot.you?.id)?.last;
      playSound(result ? result.correct ? "win" : "miss" : "lock");
    }
    if (snapshot.phase === "finished") playSound("finish");
  }
  view = snapshot;
  timedOut = false;
  clockEnd = performance.now() + (snapshot.deadline ? Math.max(0, snapshot.deadline - snapshot.serverTime) : 0);
  get("entry").hidden = true;
  get("table").hidden = false;
  get("stats").hidden = false;
  get("leave").hidden = false;
  get("stat-label").textContent = view.you ? "Your coins" : "Players";
  get("coins").textContent = view.you ? coins.format(view.you.chips) : view.count;
  get("hand").textContent = Math.min(view.hand, view.handCount) + " / " + view.handCount;
  get("locked").textContent = ["lobby", "finished"].includes(view.phase) ? "—" : view.submitted + " / " + view.count;
  get("invite").hidden = !(view.phase === "lobby" && view.host);
  get("clue").hidden = !view.question?.clue;
  get("clue").textContent = view.question?.clue ? "Dealer’s clue — " + view.question.clue : "";
  if (view.phase === "lobby") renderLobby();
  else if (view.phase === "finished") renderFinish();
  else renderHand(phaseChanged);
  renderLeaderboard();
  updateAction();
  tick();
  if (phaseChanged) {
    get("progress").replaceChildren(...Array.from({ length: view.handCount }, (_, index) => {
      const marker = document.createElement("span");
      marker.className = "dot";
      if (index + 1 < view.hand || view.phase === "reveal" && index + 1 === view.hand) marker.classList.add("played");
      else if (index + 1 === view.hand) marker.classList.add("current");
      return marker;
    }));
    get("prompt").focus({ preventScroll: true });
  }
}

function renderLobby() {
  get("category").textContent = view.solo ? "Solo table" : "Room " + view.code;
  get("prompt").textContent = view.host ? "Invite your players" : "You’re at the table";
  get("status").textContent = view.solo ? "Start whenever you’re ready."
    : view.host ? "Share this link and keep the host tab open. Deal when everyone has joined."
    : "Welcome, " + view.you.name + ". Your presenter will deal the first hand.";
  get("cards").hidden = true;
  get("wager").hidden = true;
  get("feedback").hidden = true;
  get("review").hidden = true;
  get("room-code").textContent = view.code;
  get("join-link").value = playerInvite(view.code).href;
}

function renderHand(newHand) {
  const question = view.question;
  const revealed = view.phase === "reveal";
  get("category").textContent = question.category + (question.special ? " · Double Down" : "");
  get("prompt").textContent = question.prompt;
  get("status").textContent = revealed ? "All bets settled."
    : view.bet ? "Your bet is locked. Waiting for the table."
    : view.host ? "Players are choosing their answers."
    : view.phase === "clue" ? "Review the clue, then lock your final bet."
    : "Pick an answer card and choose a stake.";
  get("cards").hidden = false;
  get("wager").hidden = !view.you || revealed || Boolean(view.bet);
  get("review").hidden = true;
  get("feedback").hidden = !revealed;

  if (newHand || !get("cards").children.length) {
    get("cards").replaceChildren(...question.options.map((option, index) => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "card";
      const corner = document.createElement("span");
      corner.className = "corner";
      corner.append(letters[index]);
      const suit = document.createElement("span");
      suit.className = "suit";
      suit.setAttribute("aria-hidden", "true");
      suit.textContent = suits[index];
      corner.append(suit);
      const label = document.createElement("span");
      label.className = "card-text";
      label.textContent = option;
      const state = document.createElement("span");
      state.className = "card-state";
      card.append(corner, label, state);
      card.addEventListener("click", () => {
        selected = index;
        updateChoices();
        playSound("card");
      });
      return card;
    }));
    get("cards").classList.remove("dealing");
    void get("cards").offsetWidth;
    get("cards").classList.add("dealing");
    get("chips").replaceChildren(...view.stakes.map(value => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "chip";
      chip.dataset.stake = value;
      chip.textContent = value;
      chip.setAttribute("aria-label", "Stake " + value + " coins");
      chip.addEventListener("click", () => {
        stake = value;
        updateChoices();
        playSound("chip");
      });
      return chip;
    }));
  }
  updateChoices();
  if (revealed) {
    const me = view.leaderboard.find(row => row.id === view.you?.id);
    const result = me?.last;
    const title = document.createElement("strong");
    title.textContent = result
      ? (result.answered ? result.correct ? "Correct" : "Incorrect" : "Time’s up") + " · " + signed(result.points) + " points"
      : view.leaderboard.filter(row => row.last?.correct).length + " of " + view.count + " correct";
    const explanation = document.createElement("p");
    explanation.textContent = answerText(question);
    get("feedback").className = "feedback " + (result?.correct ? "win" : result ? "loss" : "");
    get("feedback").replaceChildren(title, explanation);
  }
}

function updateChoices() {
  const settled = view.phase === "reveal";
  const player = view.leaderboard.find(row => row.id === view.you?.id);
  const pick = settled ? player?.last?.answer : view.bet?.answer ?? selected;
  [...get("cards").children].forEach((card, index) => {
    const chosen = pick === index;
    const correct = settled && index === view.question.correct;
    card.classList.toggle("selected", chosen);
    card.classList.toggle("correct", correct);
    card.classList.toggle("miss", settled && chosen && !correct);
    card.disabled = settled || view.host || Boolean(view.bet);
    card.setAttribute("aria-pressed", String(chosen));
    card.querySelector(".card-state").textContent = correct ? "Correct answer" : chosen ? "Your pick" : "";
  });
  [...get("chips").children].forEach(chip => chip.setAttribute("aria-pressed", String(Number(chip.dataset.stake) === stake)));
  get("bet-note").textContent = coins.format(stake) + " coins staked";
  updateAction();
}

function renderLeaderboard() {
  let lastRank = 1;
  get("leaderboard").replaceChildren(...view.leaderboard.map((player, index) => {
    if (index === 0 || player.points !== view.leaderboard[index - 1].points) lastRank = index + 1;
    const row = document.createElement("li");
    const name = document.createElement("span");
    const mine = player.id === view.you?.id;
    name.className = "rank-name" + (mine ? " live-player" : "");
    name.textContent = lastRank + ". " + player.name + (mine ? " (you)" : "");
    const totals = document.createElement("div");
    totals.className = "result-grid";
    const score = document.createElement("strong");
    score.className = "rank-coins";
    score.textContent = points.format(player.points) + " pts";
    totals.append(score);
    const extra = document.createElement("small");
    extra.textContent = coins.format(player.chips) + " coins";
    if (player.last) extra.textContent += " · " + signed(player.last.points) + " pts";
    totals.append(extra);
    row.append(name, totals);
    return row;
  }));
}

function answerText(question) {
  const answer = letters[question.correct] + ". " + question.options[question.correct];
  return question.explanation ? answer + " · " + question.explanation : answer;
}

function renderFinish() {
  get("category").textContent = "10 hands complete";
  get("prompt").textContent = "Table results";
  get("status").textContent = view.leaderboard[0].name + " wins with " + points.format(view.leaderboard[0].points) + " points.";
  get("cards").hidden = true;
  get("wager").hidden = true;
  get("feedback").hidden = true;
  get("review").hidden = false;
  get("answer-key").replaceChildren(...view.answerKey.map(question => {
    const item = document.createElement("li");
    const prompt = document.createElement("strong");
    prompt.textContent = question.prompt;
    const answer = document.createElement("p");
    answer.textContent = answerText(question);
    item.append(prompt, answer);
    return item;
  }));
}

function updateAction() {
  const action = get("action");
  const betting = view.phase === "open" || view.phase === "clue";
  const canDeal = (role === "host" || role === "solo") && ["lobby", "reveal"].includes(view.phase);
  action.hidden = !canDeal && (view.host || !betting || Boolean(view.bet));
  if (canDeal) {
    action.textContent = view.phase === "lobby" ? "Deal First Hand" : view.hand === view.handCount ? "Show Final Results" : "Deal Next Hand";
    action.disabled = busy || !view.count;
  } else {
    action.textContent = view.phase === "open" && view.question?.special ? "Lock Opening Bet" : "Lock Bet";
    action.disabled = busy || selected === null || timedOut || Boolean(view.bet);
  }
}

function tick() {
  if (!view) return;
  const remaining = view.deadline ? Math.max(0, Math.ceil((clockEnd - performance.now()) / 1000)) : null;
  get("clock").textContent = remaining === null ? "—" : remaining + "s";
  get("clock").classList.toggle("timer-warning", remaining !== null && remaining <= 5);
  if (remaining === 0 && !timedOut) {
    timedOut = true;
    updateAction();
  }
}
setInterval(tick, 100);

const invitedRoom = (new URL(location.href).searchParams.get("room") ?? "").trim().toUpperCase();

get("create").addEventListener("submit", event => {
  event.preventDefault();
  if (invitedRoom) return;
  perform(async () => connect(await request("/create", { seconds: Number(get("seconds").value) }), "host"), event.submitter);
});
get("join").addEventListener("submit", event => {
  event.preventDefault();
  const code = invitedRoom || get("code").value;
  perform(async () => connect(await request("/join", { code, name: get("name").value }), "player"), event.submitter);
});
get("solo").addEventListener("click", event => {
  if (invitedRoom) return;
  perform(async () => connect(await request("/solo", { seconds: Number(get("seconds").value) }), "solo"), event.currentTarget);
});
get("action").addEventListener("click", event => {
  perform(async () => {
    const data = { ...session, phase: view.phase, hand: view.hand };
    if ((role === "host" || role === "solo") && ["lobby", "reveal"].includes(view.phase)) await request("/next", data);
    else {
      await request("/bet", { ...data, answer: selected, stake });
      if (view.phase === data.phase) playSound("lock");
    }
  }, event.currentTarget);
});
get("leave").addEventListener("click", () => {
  try { sessionStorage.removeItem(seatStorage); } catch {}
  location.assign(location.pathname);
});
get("copy").addEventListener("click", async () => {
  const input = get("join-link");
  input.select();
  try {
    if (navigator.clipboard) await navigator.clipboard.writeText(input.value);
    else if (!document.execCommand("copy")) throw new Error();
    get("copy").textContent = "Copied";
  } catch {
    get("copy").textContent = "Copy selected link";
  }
});
get("rules-button").addEventListener("click", () => get("rules").showModal());
function playSound(kind) {
  if (!soundEnabled || !audio || audio.state !== "running") return;
  const start = audio.currentTime;
  const motifs = {
    card: [],
    deal: [],
    chip: [[0, 1180, .065, .19], [.025, 1720, .07, .09]],
    lock: [[0, 350, .085, .17], [.065, 560, .11, .15]],
    clue: [[0, 392, .15, .16], [.11, 587, .19, .14], [.24, 784, .24, .12]],
    win: [[0, 523, .16, .21], [.09, 659, .18, .19], [.18, 784, .2, .18], [.28, 1047, .39, .19], [.28, 523, .35, .1]],
    miss: [[0, 330, .18, .18], [.13, 220, .29, .16]],
    finish: [[0, 392, .18, .13], [.12, 523, .18, .16], [.24, 659, .19, .17], [.36, 784, .44, .17], [.36, 523, .4, .12]]
  };
  motifs[kind].forEach(([delay, frequency, duration, level]) => {
    const oscillator = audio.createOscillator();
    const volume = audio.createGain();
    const time = start + delay;
    oscillator.type = kind === "chip" ? "sine" : "triangle";
    oscillator.frequency.value = frequency;
    volume.gain.setValueAtTime(.0001, time);
    volume.gain.exponentialRampToValueAtTime(level, time + .009);
    volume.gain.exponentialRampToValueAtTime(.0001, time + duration);
    oscillator.connect(volume);
    volume.connect(soundBus);
    oscillator.start(time);
    oscillator.stop(time + duration);
  });
  const shuffles = { card: [0], deal: [0, .07, .14], chip: [0, .024], lock: [0] }[kind] ?? [];
  for (const delay of shuffles) {
    const time = start + delay;
    const source = audio.createBufferSource();
    const filter = audio.createBiquadFilter();
    const volume = audio.createGain();
    source.buffer = noise;
    filter.type = "bandpass";
    filter.frequency.value = kind === "chip" ? 2650 : 1600;
    volume.gain.setValueAtTime(.12, time);
    volume.gain.exponentialRampToValueAtTime(.0001, time + .065);
    source.connect(filter);
    filter.connect(volume);
    volume.connect(soundBus);
    source.start(time);
    source.stop(time + .07);
  }
}

get("sound").addEventListener("click", async () => {
  if (soundEnabled) {
    soundEnabled = false;
    soundBus.gain.value = 0;
  } else {
    try {
      if (!audio) {
        const AudioContext = window.AudioContext ?? window.webkitAudioContext;
        audio = new AudioContext();
        soundBus = audio.createGain();
        soundBus.connect(audio.destination);
        noise = audio.createBuffer(1, Math.ceil(audio.sampleRate * .08), audio.sampleRate);
        const samples = noise.getChannelData(0);
        for (let index = 0; index < samples.length; index += 1) samples[index] = Math.random() * 2 - 1;
      }
      await audio.resume();
      soundEnabled = audio.state === "running";
      soundBus.gain.value = soundEnabled ? .55 : 0;
    } catch {
      get("sound").textContent = "Sound unavailable";
      return;
    }
  }
  get("sound").setAttribute("aria-pressed", String(soundEnabled));
  get("sound").textContent = soundEnabled ? "Mute sound" : "Enable sound";
  playSound("chip");
});
if (location.protocol === "file:") {
  get("file-help").hidden = false;
  for (const form of [get("create"), get("join")]) {
    form.querySelector("button").disabled = true;
  }
} else if (invitedRoom) {
  get("entry-heading").textContent = "Join the game";
  get("entry-note").textContent = "Room " + invitedRoom + " · Enter your name to take a seat.";
  get("entry-options").classList.add("invitation");
  get("create").hidden = true;
  get("solo").hidden = true;
  get("code-field").hidden = true;
  get("code").value = invitedRoom;
  get("code").readOnly = true;
  get("join-heading").textContent = "Your player seat";
  try {
    const saved = JSON.parse(sessionStorage.getItem(seatStorage));
    if (saved?.code === invitedRoom) {
      perform(async () => {
        try { await connect(saved, "player"); }
        catch (error) {
          try { sessionStorage.removeItem(seatStorage); } catch {}
          throw error;
        }
      }, get("join").querySelector("button"));
    }
  } catch {
    try { sessionStorage.removeItem(seatStorage); } catch {}
  }
}
