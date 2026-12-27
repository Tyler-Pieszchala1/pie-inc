const loading = document.querySelector("#loading");
const error = document.querySelector("#error");
const savedNote = document.querySelector("#saved-note");
const hero = document.querySelector("#hero");
const later = document.querySelector("#later");
const list = document.querySelector("#list");
const statusLine = document.querySelector("#status-line");
const themeBar = document.querySelector("#theme");

const title = document.querySelector("#title");
const vehicle = document.querySelector("#vehicle");
const boosterLineEl = document.querySelector("#booster-line");
const routeLine = document.querySelector("#route");
const pill = document.querySelector("#pill");
const meta = document.querySelector("#meta");
const brief = document.querySelector("#brief");
const when = document.querySelector("#when");
const slipNote = document.querySelector("#slip-note");
const desc = document.querySelector("#desc");
const more = document.querySelector("#more");
const watch = document.querySelector("#watch");
const shot = document.querySelector("#shot");
const photo = document.querySelector("#photo");

const countNote = document.querySelector("#count-note");
const missionNow = document.querySelector("#mission-now");
const missionNote = document.querySelector("#mission-note");
const daysEl = document.querySelector("#days");
const hoursEl = document.querySelector("#hours");
const minutesEl = document.querySelector("#minutes");
const secondsEl = document.querySelector("#seconds");
const openNext = document.querySelector("#open-next");
const detail = document.querySelector("#detail");
const detailTitle = document.querySelector("#detail-title");
const detailStatus = document.querySelector("#detail-status");
const detailWhen = document.querySelector("#detail-when");
const detailSlipNote = document.querySelector("#detail-slip-note");
const detailUntil = document.querySelector("#detail-until");
const detailSchedule = document.querySelector("#detail-schedule");
const detailSite = document.querySelector("#detail-site");
const detailShot = document.querySelector("#detail-shot");
const detailPhoto = document.querySelector("#detail-photo");
const detailBrief = document.querySelector("#detail-brief");
const detailSteps = document.querySelector("#detail-steps");
const detailMission = document.querySelector("#detail-mission");
const detailDesc = document.querySelector("#detail-desc");
const detailFlight = document.querySelector("#detail-flight");
const detailLanding = document.querySelector("#detail-landing");
const detailWatchNote = document.querySelector("#detail-watch-note");
const detailWatch = document.querySelector("#detail-watch");
const detailYoutube = document.querySelector("#detail-youtube");
const detailInfo = document.querySelector("#detail-info");
const detailRocketName = document.querySelector("#detail-rocket-name");
const detailRocketDesc = document.querySelector("#detail-rocket-desc");
const detailSize = document.querySelector("#detail-size");
const detailStats = document.querySelector("#detail-stats");
const detailRocket = document.querySelector("#detail-rocket");
const eyebrow = document.querySelector("#eyebrow");
const outcomeEl = document.querySelector("#outcome");
const count = document.querySelector("#count");
const laterTitle = document.querySelector("#later-title");
const detailResult = document.querySelector("#detail-result");
const viewBar = document.querySelector("#view");
const whenSection = document.querySelector("#when-section");
const settings = document.querySelector("#settings");
const settingsOpen = document.querySelector("#settings-open");
const settingsPanel = document.querySelector("#settings-panel");
const settingsClear = document.querySelector("#settings-clear");
const whenChoices = document.querySelector("#when-choices");
const whoChoices = document.querySelector("#who-choices");
const whereChoices = document.querySelector("#where-choices");
const rocketChoices = document.querySelector("#rocket-choices");
const audienceBar = document.querySelector("#audience");
const detailAudience = document.querySelector("#detail-audience");
const listNote = document.querySelector(".list-note");
const empty = document.querySelector("#empty");
const detailRocketLink = document.querySelector("#detail-rocket-link");
const favoritesRoot = document.querySelector("#favorites");
const favoritesOpen = document.querySelector("#favorites-open");
const favoritesPanel = document.querySelector("#favorites-panel");
const favoritesClear = document.querySelector("#favorites-clear");
const favoritesOnlyBtn = document.querySelector("#favorites-only");
const favWhoChoices = document.querySelector("#fav-who-choices");
const favWhereChoices = document.querySelector("#fav-where-choices");
const favRocketChoices = document.querySelector("#fav-rocket-choices");
const favMissionChoices = document.querySelector("#fav-mission-choices");
const favMissionSection = document.querySelector("#fav-mission-section");
const favoritesSearch = document.querySelector("#favorites-search");
const favoritesSearchEmpty = document.querySelector("#favorites-search-empty");
const favoritesPresetName = document.querySelector("#favorites-preset-name");
const favoritesPresetSave = document.querySelector("#favorites-preset-save");
const favoritesPresetList = document.querySelector("#favorites-preset-list");
const favoritesPresetEmpty = document.querySelector("#favorites-preset-empty");
const favoritesPresetUndo = document.querySelector("#favorites-preset-undo");
const favoritesPresetUndoMsg = document.querySelector("#favorites-preset-undo-msg");
const favoritesPresetUndoAction = document.querySelector("#favorites-preset-undo-action");
const PRESET_UNDO_MS = 8000;
const settingsSearch = document.querySelector("#settings-search");
const settingsSearchEmpty = document.querySelector("#settings-search-empty");
const heroFav = document.querySelector("#hero-fav");
const detailFav = document.querySelector("#detail-fav");

const FAVORITES_KEY = "launch-favorites";
const FAVORITES_ONLY_KEY = "launch-favorites-only";
const FAVORITE_PRESETS_KEY = "launch-favorite-presets";

let launches = [];
let pastError = false;
let savedList = false;
let view = "upcoming";
let nextLaunch = null;
let openLaunch = null;
let choice = { when: "all", who: new Set(), where: new Set(), rocket: new Set() };
let audience = "plain";
let favoriteDims = { who: new Set(), where: new Set(), rocket: new Set() };
let favoriteLaunches = new Set();
let favoriteExtras = { who: [], where: [], rocket: [], missions: [] };
let catalogHits = { who: [], where: [], rocket: [], missions: [] };
let catalogSearchTimer = 0;
let catalogSearchSeq = 0;
let favoritePresets = [];
let activePresetId = "";
let favoritesOnly = false;
let pendingPresetUndo = null;

try {
  const saved = localStorage.getItem("launch-audience");
  if (saved === "plain" || saved === "technical") audience = saved;
  const savedView = localStorage.getItem("launch-view");
  if (savedView === "upcoming" || savedView === "inflight" || savedView === "past") view = savedView;
} catch (error) {
  audience = "plain";
}

function isPlain() {
  return audience === "plain";
}

function statusKind(name) {
  const label = String(name || "").toLowerCase();
  if (label.includes("scrub")) return "scrub";
  if (label.includes("hold")) return "hold";
  if (label.includes("partial")) return "partial";
  if (label.includes("fail")) return "failure";
  if (label.includes("success")) return "success";
  if (label.includes("in flight") || label.includes("flight")) return "flight";
  if (label.includes("go")) return "go";
  if (label.includes("to be confirmed") || label === "tbc") return "tbc";
  if (label.includes("to be determined") || label === "tbd") return "tbd";
  return "other";
}

function statusClass(name) {
  const kind = statusKind(name);
  if (kind === "scrub" || kind === "hold" || kind === "failure" || kind === "partial") return "hold";
  if (kind === "go" || kind === "success" || kind === "flight") return "go";
  return "tbd";
}

function statusLabel(launch) {
  const kind = statusKind(launch?.status);
  const plain = isPlain();
  if (kind === "go") return "Go";
  if (kind === "hold") return "Hold";
  if (kind === "scrub") return "Scrub";
  if (kind === "tbc") return "TBC";
  if (kind === "tbd") return "TBD";
  if (kind === "flight") return "In flight";
  if (kind === "success") return plain ? "Succeeded" : "Success";
  if (kind === "failure") return plain ? "Failed" : "Failure";
  if (kind === "partial") return plain ? "Partly worked" : "Partial";
  return String(launch?.status || (plain ? "Status unknown" : "Unknown")).trim() || "Unknown";
}

function paintStatus(node, launch) {
  if (!node) return;
  node.textContent = statusLabel(launch);
  node.className = `pill ${statusClass(launch.status)}`;
  node.title = launch?.status ? String(launch.status) : "";
}

function clockPassed(launch) {
  return Boolean(launch.net) && new Date(launch.net).getTime() <= Date.now() - 60 * 1000;
}

function outcomeOf(launch) {
  const name = String(launch.status || "").toLowerCase();
  if (name.includes("partial")) return "partial";
  if (name.includes("fail")) return "failure";
  if (name.includes("success")) return "success";
  if (name.includes("in flight")) return "inflight";
  if (launch.group !== "past" && clockPassed(launch) && (name.includes("go") || launch.live)) return "unconfirmed";
  if (launch.group === "past") return "past";
  return "upcoming";
}

function phaseOf(launch) {
  const outcome = outcomeOf(launch);
  if (outcome === "inflight" || outcome === "unconfirmed") return "inflight";
  if (outcome === "upcoming") return "upcoming";
  return "past";
}

function isHotLaunch(launch) {
  if (!launch) return false;
  if (phaseOf(launch) === "inflight") return true;
  if (phaseOf(launch) !== "upcoming" || !launch.net) return false;
  const delta = new Date(launch.net).getTime() - Date.now();
  return delta <= HOT_WINDOW_MS && delta >= -60 * 1000;
}

// Last-seen NET by launch id — used only to notice a schedule move in-session.
const seenNets = new Map();
const slippedIds = new Set();

function rememberNets(list) {
  (list || []).forEach((launch) => {
    if (!launch || !launch.id || !launch.net) return;
    seenNets.set(launch.id, launch.net);
  });
}

function markNetMoves(list) {
  (list || []).forEach((launch) => {
    if (!launch || !launch.id || !launch.net) return;
    const prior = seenNets.get(launch.id);
    if (prior && prior !== launch.net) slippedIds.add(launch.id);
    const reason = String(launch.holdReason || "").trim();
    const status = String(launch.status || "").toLowerCase();
    const holding = status.includes("hold") || status.includes("scrub");
    // Drop the in-session slip mark once upstream no longer explains a hold/scrub.
    if (!reason && !holding) slippedIds.delete(launch.id);
  });
}

function scheduleMoved(launch) {
  if (!launch || !launch.id) return false;
  if (slippedIds.has(launch.id)) return true;
  const status = String(launch.status || "").toLowerCase();
  return status.includes("hold") || status.includes("scrub");
}

// Slim cache holdReason only. Empty → hide the note (no invented copy).
function slipReasonText(launch) {
  if (!launch || phaseOf(launch) !== "upcoming") return "";
  if (!scheduleMoved(launch)) return "";
  return String(launch.holdReason || "").trim();
}

function fillSlipNote(node, launch) {
  if (!node) return;
  const reason = slipReasonText(launch);
  if (!reason) {
    node.replaceChildren();
    node.hidden = true;
    return;
  }
  const label = document.createElement("span");
  label.className = "slip-label";
  label.textContent = isPlain() ? "Why it moved" : "Why this slipped";
  const body = document.createElement("span");
  body.className = "slip-reason";
  body.textContent = reason;
  node.replaceChildren(label, body);
  node.hidden = false;
}

function hasHotLaunch(list) {
  return (list || launches).some((launch) => isHotLaunch(launch));
}

function catalog() {
  return launches.filter((launch) => phaseOf(launch) === view);
}

function landingState(launch) {
  const booster = launch.booster;
  if (!booster) return "none";
  if (booster.landingSuccess === true) return "landed";
  if (booster.landingSuccess === false) return "missed";
  if (booster.landingAttempt === false) return "none";
  if (booster.landingAttempt === true || landingKind(booster)) return "pending";
  return "none";
}

function landingClause(launch) {
  const state = landingState(launch);
  const outcome = outcomeOf(launch);
  if (state === "landed") return isPlain() ? "The booster landed." : "Booster landing succeeded.";
  if (state === "missed") return isPlain() ? "The booster did not land." : "Booster landing failed.";
  if (state !== "pending") return "";
  if (outcome === "inflight") return isPlain() ? "There is no word yet on the booster landing." : "Landing result not reported.";
  return isPlain() ? "A landing result was not reported." : "Landing result not reported.";
}

function statusHint(launch) {
  const kind = statusKind(launch?.status);
  if (kind === "go") {
    if (launch && !timeIsExact(launch)) {
      return isPlain() ? "Cleared to launch." : "Go for launch.";
    }
    return isPlain() ? "Cleared to launch on the current time." : "Go for the current T-0.";
  }
  if (kind === "hold") {
    const reason = String(launch.holdReason || "").trim();
    if (reason) return isPlain() ? `On hold — ${reason}` : `Hold — ${reason}`;
    return isPlain() ? "On hold for now." : "On hold.";
  }
  if (kind === "scrub") {
    const reason = String(launch.holdReason || launch.failReason || "").trim();
    if (reason) return isPlain() ? `Scrubbed — ${reason}` : `Scrub — ${reason}`;
    return isPlain() ? "This attempt was scrubbed." : "Scrubbed.";
  }
  return "";
}

function resultSentence(launch) {
  const outcome = outcomeOf(launch);
  const landing = landingClause(launch);
  const reason = String(launch.failReason || "").trim();
  if (outcome === "upcoming") return statusHint(launch);
  if (outcome === "inflight") {
    const marks = flightMarks(launch);
    if (marks.length) {
      const here = marks.filter((event) => event.state === "now").pop();
      const next = marks.find((event) => event.state === "ahead");
      const hereText = here ? `${isPlain() ? "Right now" : "Now"}: ${eventWords(here)}.` : "";
      const nextText = next
        ? `Next: ${eventWords(next)}.`
        : (isPlain() ? "The planned steps are finished." : "Planned events are complete.");
      return [liftoffPhrase(launch), hereText, nextText].filter(Boolean).join(" ");
    }
    const lead = isPlain()
      ? "It did launch, and the mission is still going."
      : "Liftoff confirmed. The mission is in flight.";
    return [liftoffPhrase(launch), lead, landing].filter(Boolean).join(" ");
  }
  if (outcome === "unconfirmed") {
    return isPlain()
      ? "The liftoff time has passed. There is no word yet on whether it actually launched."
      : "The planned liftoff time has passed. Liftoff is not confirmed yet.";
  }
  if (outcome === "success") {
    const lead = isPlain()
      ? "The launch worked. The rocket got what it was carrying onto the planned path."
      : "Launch successful.";
    return [lead, landing].filter(Boolean).join(" ");
  }
  if (outcome === "failure") {
    const lead = isPlain() ? "The launch failed." : "Launch failed.";
    return [lead, reason, landing].filter(Boolean).join(" ");
  }
  if (outcome === "partial") {
    const lead = isPlain() ? "Part of the mission worked, and part did not." : "Partial failure.";
    return [lead, reason, landing].filter(Boolean).join(" ");
  }
  if (outcome === "past") return [statusLabel(launch), landing].filter(Boolean).join(" ");
  return "";
}

function shortResult(launch) {
  const outcome = outcomeOf(launch);
  if (outcome === "inflight") return "In flight";
  if (outcome === "unconfirmed") return isPlain() ? "No word yet" : "Unconfirmed";
  return statusLabel(launch);
}

function progressSteps(launch) {
  const outcome = outcomeOf(launch);
  const landing = landingState(launch);
  const flew = outcome === "inflight" || outcome === "success" || outcome === "past";
  const steps = [];
  if (outcome === "unconfirmed") {
    steps.push({ state: "now", text: isPlain() ? "Liftoff is not confirmed yet." : "Liftoff not confirmed." });
  } else if (outcome === "failure" || outcome === "partial") {
    steps.push({ state: "done", text: isPlain() ? "The launch was attempted." : "Launch attempted." });
  } else if (flew) {
    steps.push({ state: "done", text: isPlain() ? "It launched." : "Liftoff confirmed." });
  } else {
    steps.push({ state: "ahead", text: isPlain() ? "It has not launched." : "Awaiting liftoff." });
  }
  if (landing !== "none") {
    if (landing === "landed") steps.push({ state: "done", text: isPlain() ? "The booster landed." : "Booster landing succeeded." });
    else if (landing === "missed") steps.push({ state: "done", text: isPlain() ? "The booster did not land." : "Booster landing failed." });
    else if (outcome === "inflight" || outcome === "unconfirmed") steps.push({ state: "now", text: isPlain() ? "The booster landing has not been reported yet." : "Landing result not reported." });
    else steps.push({ state: "done", text: isPlain() ? "No landing result was reported." : "Landing result not reported." });
  }
  if (outcome === "inflight") steps.push({ state: "now", text: isPlain() ? "The mission is still in progress." : "Mission in flight." });
  else if (outcome === "success") steps.push({ state: "done", text: isPlain() ? "The mission succeeded." : "Mission success." });
  else if (outcome === "failure") steps.push({ state: "done", text: isPlain() ? "The mission failed." : "Mission failure." });
  else if (outcome === "partial") steps.push({ state: "done", text: isPlain() ? "The mission partly worked." : "Partial failure." });
  else if (outcome === "past") steps.push({ state: "done", text: launch.status || (isPlain() ? "The mission is finished." : "Mission complete.") });
  else if (outcome === "unconfirmed") steps.push({ state: "ahead", text: isPlain() ? "How the mission went is not in yet." : "Mission result not reported." });
  else steps.push({ state: "ahead", text: isPlain() ? "The mission has not started." : "Mission not started." });
  return steps;
}

function sortForView(items) {
  const copy = items.slice();
  copy.sort((a, b) => new Date(a.net) - new Date(b.net));
  if (view !== "upcoming") copy.reverse();
  return copy;
}

function placeLine(launch) {
  return [launch.pad, launch.location].filter(Boolean).join(", ");
}

function metaLine(launch) {
  const orbit = isPlain() ? (orbitGuide(launch.orbit)?.short || usableOrbit(launch.orbit)) : launch.orbit;
  return [launch.provider, placeLine(launch), orbit].filter(Boolean).join(" · ");
}

function timeIsExact(launch) {
  const precision = String(launch.precision || "MIN").toUpperCase();
  return precision === "MIN" || precision === "SEC" || precision === "MINUTE" || precision === "SECOND";
}

function knownWindow(launch) {
  const start = launch && (launch.windowStart || "");
  const end = launch && (launch.windowEnd || "");
  if (!start || !end || start === end) return null;
  const startDate = new Date(start);
  const endDate = new Date(end);
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) return null;
  return { startDate, endDate };
}

function inexactUntilText(launch) {
  const window = knownWindow(launch);
  if (!window) return isPlain() ? "Time not set" : "NET TBD";
  const start = zoneParts(window.startDate, "America/New_York");
  const end = zoneParts(window.endDate, "America/New_York");
  if (start.day === end.day) return `${start.clock}–${end.clock} ET`;
  return `${start.day}, ${start.clock} – ${end.day}, ${end.clock} ET`;
}

function fillKnownWindow(node, launch) {
  const window = knownWindow(launch);
  if (!window) return;
  const startEastern = zoneParts(window.startDate, "America/New_York");
  const endEastern = zoneParts(window.endDate, "America/New_York");
  const startUtc = zoneParts(window.startDate, "UTC");
  const endUtc = zoneParts(window.endDate, "UTC");

  const primary = document.createElement("span");
  primary.className = "zone window";
  const windowLabel = document.createElement("small");
  windowLabel.textContent = isPlain() ? "Window, Eastern time" : "Window, Eastern";
  const windowTime = document.createElement("strong");
  windowTime.textContent = startEastern.day === endEastern.day
    ? `${startEastern.clock}–${endEastern.clock}`
    : `${startEastern.clock} – ${endEastern.day}, ${endEastern.clock}`;
  primary.append(windowLabel, windowTime);
  node.appendChild(primary);

  const alt = document.createElement("span");
  alt.className = "zone alt";
  const utcTime = document.createElement("strong");
  utcTime.textContent = startUtc.day === endUtc.day
    ? `${startUtc.clock}–${endUtc.clock}`
    : `${startUtc.day}, ${startUtc.clock} – ${endUtc.day}, ${endUtc.clock}`;
  const utcLabel = document.createElement("small");
  utcLabel.textContent = isPlain() ? "World time, UTC" : "UTC";
  alt.append(utcTime, utcLabel);
  node.appendChild(alt);
}

function zoneParts(date, timeZone) {
  return {
    day: date.toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      timeZone
    }),
    clock: date.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      timeZone
    })
  };
}

function splitName(name) {
  const pieces = String(name || "").split("|").map((part) => part.trim()).filter(Boolean);
  if (pieces.length < 2) return { mission: name || "Upcoming launch", vehicle: "" };
  return { vehicle: pieces[0], mission: pieces.slice(1).join(" · ") };
}

function fillWhen(node, launch) {
  node.replaceChildren();
  const start = new Date(launch.net);
  const eastern = zoneParts(start, "America/New_York");
  if (!timeIsExact(launch)) {
    const note = document.createElement("p");
    note.className = "unscheduled";
    note.textContent = `${eastern.day} · time not set`;
    node.appendChild(note);
    fillKnownWindow(node, launch);
    return;
  }

  const end = launch.windowEnd ? new Date(launch.windowEnd) : start;
  const easternEnd = zoneParts(end, "America/New_York");
  const utc = zoneParts(start, "UTC");
  const utcEnd = zoneParts(end, "UTC");
  const hasGate = end.getTime() !== start.getTime();

  const primary = document.createElement("span");
  primary.className = "zone";
  const day = document.createElement("small");
  day.textContent = eastern.day;
  const liftoff = document.createElement("strong");
  liftoff.textContent = eastern.clock;
  const flying = outcomeOf(launch) === "inflight";
  const easternLabel = document.createElement("small");
  easternLabel.textContent = flying
    ? (isPlain() ? "Lifted off, Eastern time" : "Liftoff, Eastern")
    : (isPlain() ? "Eastern time" : "Eastern");
  primary.append(day, liftoff, easternLabel);
  node.appendChild(primary);

  if (hasGate && !flying) {
    const gate = document.createElement("span");
    gate.className = "zone alt";
    const gateLabel = document.createElement("small");
    gateLabel.textContent = isPlain() ? "As late as" : "Window";
    const gateTime = document.createElement("strong");
    if (isPlain()) {
      gateTime.textContent = easternEnd.day === eastern.day
        ? easternEnd.clock
        : `${easternEnd.day}, ${easternEnd.clock}`;
    } else {
      gateTime.textContent = easternEnd.day === eastern.day
        ? `to ${easternEnd.clock}`
        : `to ${easternEnd.day}, ${easternEnd.clock}`;
    }
    gate.append(gateLabel, gateTime);
    node.appendChild(gate);
  }

  const alt = document.createElement("span");
  alt.className = "zone alt";
  const utcTime = document.createElement("strong");
  if (!hasGate || flying) {
    utcTime.textContent = utc.day === eastern.day ? utc.clock : `${utc.day}, ${utc.clock}`;
  } else if (utc.day === utcEnd.day) {
    utcTime.textContent = `${utc.clock}–${utcEnd.clock}`;
  } else {
    utcTime.textContent = `${utc.day}, ${utc.clock} – ${utcEnd.day}, ${utcEnd.clock}`;
  }
  const utcLabel = document.createElement("small");
  utcLabel.textContent = isPlain() ? "World time, UTC" : "UTC";
  alt.append(utcTime, utcLabel);
  node.appendChild(alt);
}

function remaining(iso) {
  const totalSeconds = Math.floor((new Date(iso).getTime() - Date.now()) / 1000);
  const clamped = Math.max(totalSeconds, 0);
  return {
    done: totalSeconds < 0,
    days: Math.floor(clamped / 86400),
    hours: Math.floor((clamped % 86400) / 3600),
    minutes: Math.floor((clamped % 3600) / 60),
    seconds: clamped % 60
  };
}

function shortRemaining(parts) {
  if (parts.done) return "Liftoff time passed";
  if (parts.days > 0) return `${parts.days}d ${parts.hours}h`;
  if (parts.hours > 0) return `${parts.hours}h ${parts.minutes}m`;
  return `${parts.minutes}m ${parts.seconds}s`;
}


function elapsed(iso) {
  const totalSeconds = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  return {
    days: Math.floor(totalSeconds / 86400),
    hours: Math.floor((totalSeconds % 86400) / 3600),
    minutes: Math.floor((totalSeconds % 3600) / 60),
    seconds: totalSeconds % 60
  };
}

function sinceText(iso) {
  const parts = elapsed(iso);
  if (parts.days > 0) return `${parts.days}d ${parts.hours}h since liftoff`;
  if (parts.hours > 0) return `${parts.hours}h ${parts.minutes}m since liftoff`;
  return `${parts.minutes}m ${pad(parts.seconds)}s since liftoff`;
}

function relativeSeconds(value) {
  const match = /^(-)?P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/i.exec(String(value || ""));
  if (!match) return null;
  const sign = match[1] ? -1 : 1;
  const days = Number(match[2] || 0);
  const hours = Number(match[3] || 0);
  const minutes = Number(match[4] || 0);
  const seconds = Number(match[5] || 0);
  return sign * (((days * 24 + hours) * 60 + minutes) * 60 + seconds);
}

const plainCallouts = {
  "Liftoff": "Liftoff",
  "Max-Q": "Maximum pressure on the rocket",
  "MECO": "Booster engines shut off",
  "Stage 2 Separation": "Booster separates",
  "Stage 1 Flip": "Booster flips around",
  "SES-1": "Upper stage engine starts",
  "Booster Boostback Burn Startup": "Booster fires to turn back",
  "Fairing Separation": "Nose cone comes off",
  "Booster Boostback Burn Shutdown": "Booster finishes turning back",
  "Entry Burn Startup": "Booster fires to slow down",
  "Entry Burn Shutdown": "Booster finishes slowing down",
  "Stage 1 Landing Burn": "Booster starts landing",
  "Stage 1 Landing": "Booster lands",
  "SECO-1": "Upper stage engine shuts off",
  "SES-2": "Upper stage engine starts again",
  "SECO-2": "Upper stage engine shuts off again",
  "Payload Separation": "Satellites are released",
  "SES-3": "Upper stage engine starts again",
  "SECO-3": "Upper stage engine shuts off again"
};

function missionEvents(launch) {
  return (launch.timeline || []).map((event) => {
    const offset = relativeSeconds(event.at);
    if (offset == null || offset < 0) return null;
    return { ...event, offset };
  }).filter(Boolean).sort((a, b) => a.offset - b.offset || String(a.name).localeCompare(String(b.name)));
}

function flightMarks(launch) {
  const events = missionEvents(launch);
  const gone = Math.floor((Date.now() - new Date(launch.net).getTime()) / 1000);
  let current = -1;
  events.forEach((event, index) => {
    if (event.offset <= gone) current = index;
  });
  return events.map((event, index) => ({
    ...event,
    state: index < current ? "done" : index === current ? "now" : "ahead"
  }));
}

function eventWords(event) {
  if (!isPlain()) return event.name || event.detail;
  return plainCallouts[event.name] || event.detail || event.name;
}

function plusClock(seconds) {
  const abs = Math.abs(seconds);
  const hours = Math.floor(abs / 3600);
  const minutes = Math.floor((abs % 3600) / 60);
  const remain = abs % 60;
  if (hours) return `T+${hours}:${pad(minutes)}:${pad(remain)}`;
  return `T+${minutes}:${pad(remain)}`;
}

function eventLine(launch, event) {
  const when = new Date(new Date(launch.net).getTime() + event.offset * 1000);
  const clock = zoneParts(when, "America/New_York").clock;
  if (isPlain()) return `${clock} ET · ${eventWords(event)}`;
  return `${clock} ET · ${plusClock(event.offset)} · ${event.name}`;
}

function liftoffPhrase(launch) {
  const eastern = zoneParts(new Date(launch.net), "America/New_York");
  const utc = zoneParts(new Date(launch.net), "UTC");
  if (isPlain()) return `Lifted off at ${eastern.clock} Eastern, ${utc.clock} UTC.`;
  return `Liftoff ${eastern.clock} ET, ${utc.clock} UTC.`;
}

function paintClock(parts) {
  daysEl.textContent = String(parts.days);
  daysEl.parentElement.hidden = parts.days === 0;
  hoursEl.textContent = pad(parts.hours);
  minutesEl.textContent = pad(parts.minutes);
  secondsEl.textContent = pad(parts.seconds);
}

let missionFollow = true;
let missionAdjusting = false;

missionNow.addEventListener("scroll", () => {
  if (!missionAdjusting) missionFollow = false;
});

function paintMission(launch, list) {
  const marks = flightMarks(launch);
  if (!marks.length) {
    list.hidden = true;
    list.replaceChildren();
    delete list.dataset.painted;
    return marks;
  }
  if (list === missionNow && list.dataset.launch !== launch.id) {
    list.dataset.launch = launch.id;
    delete list.dataset.placed;
    missionFollow = true;
  }
  const signature = marks.map((event) => `${event.state}\t${eventLine(launch, event)}`).join("\n");
  const changed = list.dataset.painted !== signature;
  if (changed) {
    const scroll = list.scrollTop;
    list.replaceChildren();
    marks.forEach((event) => {
      const item = document.createElement("li");
      item.className = event.state;
      item.textContent = eventLine(launch, event);
      list.appendChild(item);
    });
    list.dataset.painted = signature;
    list.hidden = false;
    if (list === missionNow) {
      missionAdjusting = true;
      list.scrollTop = scroll;
      missionAdjusting = false;
    }
  } else {
    list.hidden = false;
  }
  if (list !== missionNow) {
    const current = list.querySelector(".now");
    if (current) {
      const top = current.offsetTop - list.offsetTop;
      if (top < list.scrollTop || top > list.scrollTop + list.clientHeight - 28) {
        list.scrollTop = Math.max(0, top - 28);
      }
    }
  }
  return marks;
}

function placeMission(list) {
  if (!missionFollow || list.dataset.placed === "1" || list.clientHeight === 0) return;
  const current = list.querySelector(".now");
  if (!current) return;
  const top = current.offsetTop - list.offsetTop;
  missionAdjusting = true;
  list.scrollTop = Math.max(0, top - 28);
  missionAdjusting = false;
  list.dataset.placed = "1";
}

function pad(value) {
  return String(value).padStart(2, "0");
}

function trimNumber(value) {
  return Number(value).toLocaleString(undefined, { maximumFractionDigits: 2 });
}

function meters(value) {
  return value ? `${trimNumber(value)} m` : "";
}

function tonnes(value) {
  return value ? `${trimNumber(value)} tonnes` : "";
}

function kilograms(value) {
  return value ? `${Math.round(value).toLocaleString()} kg` : "";
}

function kilonewtons(value) {
  return value ? `${Math.round(value).toLocaleString()} kN` : "";
}

function formatDay(iso) {
  if (!iso) return "";
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  const date = dateOnly
    ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]))
    : new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function boosterLine(booster) {
  if (!booster) return "";
  const parts = [];
  if (booster.serial) parts.push(booster.serial);
  if (booster.flights) parts.push(`flight ${booster.flights}`);
  if (booster.reused === true) parts.push("flown before");
  if (booster.reused === false) parts.push("first flight");
  return parts.join(" · ");
}

const droneShips = [
  { code: "OCISLY", name: "Of Course I Still Love You" },
  { code: "JRTI", name: "Just Read the Instructions" },
  { code: "ASOG", name: "A Shortfall of Gravitas" }
];

const orbitGuides = [
  {
    test: /sun[- ]synchronous|\bSSO\b/i,
    short: "Sun-synchronous orbit",
    fact: "The path is sun-synchronous orbit: the satellite passes overhead at the same local time each day, which makes photos easier to compare."
  },
  {
    test: /geostationary transfer|\bGTO\b/i,
    short: "Geostationary transfer orbit",
    fact: "The path is a geostationary transfer orbit, a stretched route toward the high orbit where a satellite can stay over one spot on Earth."
  },
  {
    test: /geostationary|\bGEO\b/i,
    short: "Geostationary orbit",
    fact: "The path is geostationary orbit, about 22,000 miles up, where a satellite stays over one spot on Earth."
  },
  {
    test: /geosynchronous/i,
    short: "Geosynchronous orbit",
    fact: "The path is geosynchronous orbit. The satellite circles Earth once a day and stays over the same region."
  },
  {
    test: /medium earth|\bMEO\b/i,
    short: "Medium Earth orbit",
    fact: "The path is medium Earth orbit, higher than the usual low orbits. Navigation satellites often fly here."
  },
  {
    test: /polar/i,
    short: "Polar orbit",
    fact: "The path is a polar orbit. It passes over the poles, so the satellite can eventually see all of Earth."
  },
  {
    test: /retrograde/i,
    short: "Opposite Earth's spin",
    fact: "The path goes the opposite way Earth spins. Some Earth-watching satellites use that kind of route."
  },
  {
    test: /suborbital/i,
    short: "Suborbital",
    fact: "This flight reaches space and then comes back down. It does not stay in orbit."
  },
  {
    test: /\blunar\b|\bmoon\b/i,
    short: "Toward the Moon",
    fact: "This flight is aimed at the Moon, rather than a loop around Earth."
  },
  {
    test: /heliocentric|interplanetary|solar orbit/i,
    short: "A path around the Sun",
    fact: "This flight leaves Earth orbit for a path around the Sun."
  },
  {
    test: /low earth|\bLEO\b/i,
    short: "Low Earth orbit",
    fact: "The path is low Earth orbit, a few hundred miles up. Satellites there circle Earth about every 90 minutes."
  }
];

const purposeGloss = [
  [/communication/i, "These pass phone, internet, radio, or TV signals."],
  [/earth science|earth observation/i, "These study Earth, often with cameras or radar."],
  [/navigation/i, "These help phones and ships figure out where they are."],
  [/resupply/i, "This carries cargo to a space station."],
  [/tourism|human spaceflight|crewed/i, "This carries people."],
  [/test flight|demonstration/i, "This is a test of the rocket or the spacecraft."],
  [/rideshare/i, "Several smaller satellites share this rocket."],
  [/planetary/i, "This sends a spacecraft away from Earth orbit."],
  [/reconnaissance|intelligence|surveillance/i, "These watch Earth for government or military use."],
  [/government|military|defense/i, "This is a government or defense flight."],
  [/top secret|classified/i, "Some details of this flight are not public."]
];

function usableOrbit(name) {
  if (!name || /^(unknown|tbd|n\/a|none)$/i.test(name.trim())) return "";
  return name;
}

function orbitGuide(name) {
  const orbit = usableOrbit(name);
  if (!orbit) return null;
  return orbitGuides.find((item) => item.test.test(orbit)) || null;
}

function landingBlob(booster) {
  if (!booster) return "";
  return `${booster.landing || ""} ${booster.landingPlace || ""} ${booster.landingType || ""}`;
}

function namedShip(booster) {
  const blob = landingBlob(booster);
  return droneShips.find((item) => blob.includes(item.code) || blob.includes(item.name)) || null;
}

function landingKind(booster) {
  const blob = landingBlob(booster);
  if (!blob.trim()) return "";
  if (/expend|no attempt|no landing|will not land|not recover/i.test(blob)) return "";
  if (/drone ship|\bASDS\b|OCISLY|JRTI|ASOG/i.test(blob)) return "drone";
  if (/land back|landing zone|\bRTLS\b|return to launch|\bLZ-\d/i.test(blob)) return "pad";
  return "land";
}

function boosterWho(booster) {
  const serial = booster.serial || ((booster.landing || "").match(/\bB\d{4}\b/) || [])[0];
  return serial ? `Booster ${serial}` : "The first stage";
}

function flightCount(booster) {
  return booster.flights ? `, on flight ${booster.flights}` : "";
}

function landingParagraph(booster) {
  if (!booster || !booster.landing) return "";
  if (!isPlain()) return booster.landing;
  const kind = landingKind(booster);
  const who = boosterWho(booster);
  const flight = flightCount(booster);
  if (kind === "drone") {
    const ship = namedShip(booster);
    const named = ship
      ? ` named ${ship.name} (${ship.code})`
      : booster.landingPlace ? ` named ${booster.landingPlace}` : "";
    return `${who} will fly back and land on a drone ship${named}${flight}. A drone ship is an uncrewed barge that waits in the ocean so the booster can land and fly again.`;
  }
  if (kind === "pad") {
    const where = booster.landingPlace ? ` at ${booster.landingPlace}` : " near the launch pad";
    return `${who} will turn around and land back${where}${flight}. Landing near the pad means the booster can be flown again.`;
  }
  return booster.landing;
}

function landingFact(booster) {
  if (!booster) return "";
  const kind = landingKind(booster);
  if (!kind) return "";
  const ship = namedShip(booster);
  if (!isPlain()) {
    if (ship) return `${ship.code} · ${ship.name}`;
    return [booster.landingType, booster.landingPlace].filter(Boolean).join(" · ");
  }
  if (kind === "drone") {
    return ship ? `A drone ship in the ocean, ${ship.name}` : "A drone ship in the ocean";
  }
  if (kind === "pad") {
    return booster.landingPlace ? `Back at the pad, ${booster.landingPlace}` : "Back near the launch pad";
  }
  return booster.landingPlace || booster.landingType || "";
}

function boosterFact(booster) {
  if (!booster) return "";
  if (!isPlain()) return boosterLine(booster);
  const serial = booster.serial ? ` (${booster.serial})` : "";
  if (booster.reused === true && booster.flights) {
    const before = booster.flights - 1;
    if (before <= 0) return `First flight of this booster${serial}.`;
    const times = before === 1 ? "time" : "times";
    return `This booster${serial} has already flown ${before} ${times}. This is flight ${booster.flights}.`;
  }
  if (booster.reused === false || booster.flights === 1) return `First flight of this booster${serial}.`;
  return boosterLine(booster);
}

function plainBrief(launch) {
  const names = splitName(launch.name);
  const rocket = names.vehicle || launch.rocket || "a rocket";
  const who = launch.provider || "This flight";
  const mission = names.vehicle ? names.mission : "";
  let line = mission
    ? `${who} is launching ${mission} on a ${rocket}.`
    : `${who} is launching on a ${rocket}.`;
  const orbit = orbitGuide(launch.orbit);
  if (orbit) line += ` ${orbit.fact}`;
  else if (usableOrbit(launch.orbit)) line += ` The planned path is ${launch.orbit}.`;
  const kind = landingKind(launch.booster);
  if (kind === "drone") line += " The booster is planned to land on a drone ship in the ocean so it can fly again.";
  else if (kind === "pad") line += " The booster is planned to fly back and land near the pad so it can fly again.";
  return line;
}

function missionBlob(launch) {
  return [
    launch.name,
    launch.mission,
    launch.missionType,
    launch.provider,
    (launch.agencies || []).join(" "),
    launch.description,
    launch.orbit,
  ]
    .filter(Boolean)
    .join(" ");
}

function softenMissionJargon(text) {
  return String(text || "")
    .replace(/\bNational Reconnaissance Office\b/gi, "the U.S. National Reconnaissance Office (the agency that builds spy satellites)")
    .replace(/\bNRO\b/g, "the National Reconnaissance Office")
    .replace(/\bClassified payload\b/gi, "A secret satellite")
    .replace(/\bclassified\b/gi, "secret")
    .replace(/\bpayload\b/gi, "cargo")
    .replace(/\blaunch azimuth\b/gi, "direction of the launch")
    .replace(/\bazimuth\b/gi, "flight direction")
    .replace(/\bretrograde orbit\b/gi, "a path that goes the opposite way Earth spins")
    .replace(/\bretrograde\b/gi, "the opposite way Earth spins")
    .replace(/\bprograde\b/gi, "the same way Earth spins")
    .replace(/\bnext-generation radar imaging satellite\b/gi, "newer radar satellite that can map the ground through clouds and at night")
    .replace(/\bradar imaging satellite\b/gi, "radar satellite that can map the ground through clouds and at night")
    .replace(/\bimaging satellite\b/gi, "satellite that takes pictures of Earth")
    .replace(/\bsun[- ]synchronous orbit\b/gi, "a path that passes overhead at the same local time each day")
    .replace(/\bgeostationary transfer orbit\b/gi, "a stretched path toward high orbit over one spot on Earth")
    .replace(/\bgeostationary orbit\b/gi, "high orbit over one spot on Earth")
    .replace(/\blow Earth orbit\b/gi, "a low path a few hundred miles up")
    .replace(/\binclination\b/gi, "tilt of the path")
    .replace(/\bapogee\b/gi, "highest point")
    .replace(/\bperigee\b/gi, "lowest point")
    .replace(/\bSSO\b/g, "a sun-timed Earth orbit")
    .replace(/\bGTO\b/g, "a path toward high orbit over one spot on Earth")
    .replace(/\bLEO\b/g, "low Earth orbit")
    .replace(/\bGEO\b/g, "high orbit over one spot on Earth")
    .replace(/\s+/g, " ")
    .trim();
}

function stillTooTechnical(text) {
  return /azimuth|inclination|delta-?v|apogee|perigee|retrograde|sun[- ]synchronous|\bGTO\b|\bSSO\b|\bLEO\b|\bGEO\b|based on the launch/i.test(
    text || ""
  );
}

function composePlainMission(launch) {
  const parts = [];
  const blob = missionBlob(launch);
  const purpose = purposeLine(launch.missionType);
  const names = splitName(launch.name);
  const mission = launch.mission || names.mission || "";

  if (/national reconnaissance office|\bNRO\b|nrol-?\d+/i.test(blob)) {
    parts.push(
      "This flight carries a secret U.S. government satellite for the National Reconnaissance Office, which builds spy satellites."
    );
    if (/radar/i.test(blob)) {
      parts.push(
        "People who follow launches think it may use radar to map the ground through clouds and in the dark."
      );
    } else {
      parts.push("Exactly what it will do is not public.");
    }
  } else if (/classified|top secret/i.test(blob)) {
    parts.push("This flight carries a secret satellite. Many of the details are not public.");
    if (purpose) parts.push(purpose[1]);
  } else if (purpose) {
    parts.push(purpose[1]);
    if (mission && !/unknown|tbd/i.test(mission) && !purpose[1].includes(mission)) {
      parts.push(`The mission is called ${mission}.`);
    }
  } else if (mission && !/unknown|tbd/i.test(mission)) {
    parts.push(`This flight is carrying ${mission}.`);
  }

  if (/retrograde/i.test(blob)) {
    parts.push("It is headed the opposite way Earth spins, a path some Earth-watching satellites use.");
  } else {
    const orbit = orbitGuide(launch.orbit);
    if (orbit) parts.push(orbit.fact);
  }

  return parts.join(" ").trim();
}

function plainMissionCopy(launch) {
  const raw = String(launch.description || "").trim();
  const composed = composePlainMission(launch);
  if (!raw) return composed;

  const softened = softenMissionJargon(raw);
  if (stillTooTechnical(softened) || /national reconnaissance office|\bNRO\b|classified/i.test(missionBlob(launch))) {
    return composed || softened;
  }
  if (composed && softened.length > 280) return composed;
  return softened;
}

function missionCopy(launch) {
  if (!isPlain()) return launch.description || "";
  return plainMissionCopy(launch);
}

function flightSteps(launch) {
  const kind = landingKind(launch.booster);
  const steps = ["Liftoff. The engines light and the rocket leaves the pad."];
  if (kind) {
    steps.push("The booster, which is the first stage, shuts down and separates.");
    if (kind === "drone") steps.push("The booster lands on a drone ship waiting in the ocean.");
    else if (kind === "pad") steps.push("The booster turns around and lands near the launch pad.");
    else steps.push("The booster comes back down for a landing.");
    steps.push("The upper stage keeps going and releases what it is carrying.");
  } else {
    steps.push("The stages separate on the way up.");
    steps.push("What the rocket is carrying is released onto its path.");
  }
  return steps;
}

function purposeFact(type) {
  if (!type || /^(unknown|tbd|n\/a|none)$/i.test(String(type).trim())) return "";
  if (!isPlain()) return type;
  const gloss = purposeGloss.find(([test]) => test.test(type));
  return gloss ? `${type}. ${gloss[1]}` : type;
}

const purposeLines = [
  [/communication/i, "This flight carries satellites that pass phone, internet, or TV signals.", "Communications"],
  [/earth science|earth observation/i, "This flight carries satellites that study Earth.", "Earth science"],
  [/navigation/i, "This flight carries satellites that help people find where they are.", "Navigation"],
  [/resupply/i, "This flight carries cargo to a space station.", "Resupply"],
  [/tourism|human spaceflight|crewed/i, "This flight carries people.", "Crewed"],
  [/test flight|demonstration/i, "This flight is a test of the rocket or the spacecraft.", "Test flight"],
  [/rideshare/i, "Several smaller satellites share this rocket.", "Rideshare"],
  [/planetary/i, "This flight sends a spacecraft away from Earth.", "Planetary"],
  [/reconnaissance|intelligence|surveillance/i, "This flight carries a government satellite meant to watch Earth.", "Reconnaissance"],
  [/government|military|defense/i, "This is a government or defense flight.", "Government"],
  [/top secret|classified/i, "Some details of what this flight is carrying are not public.", "Government"]
];

const coastGuides = [
  { test: /cape canaveral|kennedy space|ksc\b/i, heading: 90, plain: "It lifts off from Florida's east coast and heads out over the Atlantic.", short: "Florida, east over the Atlantic" },
  { test: /vandenberg/i, heading: 185, plain: "It lifts off from California's west coast and heads south over the Pacific.", short: "California, south over the Pacific" },
  { test: /wallops/i, heading: 100, plain: "It lifts off from Virginia and heads east over the Atlantic.", short: "Virginia, east over the Atlantic" },
  { test: /starbase|boca chica/i, heading: 95, plain: "It lifts off from the Texas Gulf coast and heads over the Gulf of Mexico.", short: "Texas Gulf coast, over the Gulf" },
  { test: /guiana|kourou/i, heading: 80, plain: "It lifts off from the coast of French Guiana and heads east over the Atlantic.", short: "French Guiana, east over the Atlantic" },
  { test: /mahia|new zealand/i, heading: 150, plain: "It lifts off from New Zealand and heads out over the Pacific.", short: "New Zealand, over the Pacific" },
  { test: /wenchang/i, heading: 120, plain: "It lifts off from China's island coast, at Wenchang, and heads out over the Pacific.", short: "Wenchang, over the Pacific" }
];

function purposeLine(type) {
  if (!type) return null;
  return purposeLines.find(([test]) => test.test(type)) || null;
}

function coastGuide(launch) {
  const blob = `${launch.pad || ""} ${launch.location || ""}`;
  return coastGuides.find((item) => item.test.test(blob)) || null;
}

function routeText(launch) {
  const purpose = purposeLine(launch.missionType);
  const coast = coastGuide(launch);
  if (isPlain()) {
    return [purpose ? purpose[1] : "", coast ? coast.plain : ""].filter(Boolean).join(" ");
  }
  const rawType = launch.missionType && !/unknown/i.test(launch.missionType) ? launch.missionType : "";
  const typeLabel = purpose ? purpose[2] : rawType;
  return [typeLabel, coast ? coast.short : ""].filter(Boolean).join(" · ");
}

function usableSerial(booster) {
  const serial = booster && String(booster.serial || "").trim();
  if (!serial || /unknown/i.test(serial)) return "";
  return serial;
}

function boosterTag(booster) {
  const serial = usableSerial(booster);
  const flights = booster && booster.flights;
  if (!serial && !flights) return "";
  if (isPlain()) {
    if (serial && flights) return `Booster ${serial}, flight ${flights}`;
    if (serial) return `Booster ${serial}`;
    return `Booster flight ${flights}`;
  }
  return [serial, flights ? `flight ${flights}` : ""].filter(Boolean).join(" · ");
}

function stampFact(iso) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const eastern = zoneParts(date, "America/New_York");
  const utc = zoneParts(date, "UTC");
  return `${eastern.day}, ${eastern.clock} Eastern · ${utc.clock} UTC`;
}

function windowFact(launch) {
  const start = launch.windowStart || launch.net;
  const end = launch.windowEnd || "";
  if (!start) return "";
  if (!end || end === start) return stampFact(start);
  return `${stampFact(start)} – ${stampFact(end)}`;
}

function coordFact(launch) {
  if (launch.latitude == null || launch.longitude == null) return "";
  return `${Number(launch.latitude).toFixed(4)}°, ${Number(launch.longitude).toFixed(4)}°`;
}

function agenciesFact(launch) {
  const names = Array.isArray(launch.agencies) ? launch.agencies.filter(Boolean) : [];
  if (names.length === 1 && names[0] === launch.provider) return "";
  return names.join(", ");
}

function orbitFact(name) {
  const orbit = usableOrbit(name);
  if (!orbit) return "";
  if (!isPlain()) return orbit;
  return orbitGuide(orbit)?.fact || orbit;
}

function sizeNote(rocket) {
  if (!isPlain() || !rocket.length) return "";
  const feet = Math.round(rocket.length * 3.28084).toLocaleString();
  const stories = Math.max(1, Math.round(rocket.length / 3));
  return `About ${feet} feet tall, roughly ${stories} stories.`;
}

function feet(value) {
  return value ? `${Math.round(value * 3.28084).toLocaleString()} ft` : "";
}

function compactPounds(pounds, suffix) {
  if (pounds >= 1000000) {
    const millions = pounds / 1000000;
    const shown = millions >= 10 ? Math.round(millions).toLocaleString() : (Math.round(millions * 10) / 10).toLocaleString();
    return `${shown} million lb${suffix}`;
  }
  return `${Math.round(pounds).toLocaleString()} lb${suffix}`;
}

function plainMass(value) {
  return value ? compactPounds(value * 2204.62262, "") : "";
}

function plainKilograms(value) {
  return value ? compactPounds(value * 2.20462262, "") : "";
}

function plainThrust(value) {
  return value ? compactPounds(value * 224.808943, "") : "";
}

function rocketConfigKnown(rocket) {
  return Boolean(
    rocket.description ||
    rocket.length != null ||
    rocket.diameter != null ||
    rocket.mass != null ||
    rocket.manufacturer ||
    rocket.flights != null
  );
}

function reuseFact(rocket) {
  // mode=normal cache stores missing reusable as false. Hide that guess.
  if (!rocketConfigKnown(rocket)) return "";
  if (rocket.reusable === true) return isPlain() ? "Yes. The booster is meant to land and fly again." : "Built to fly again";
  if (rocket.reusable === false) return isPlain() ? "This rocket is used once." : "Used once";
  return "";
}

function recordCounts(rocket) {
  if (rocket.flights == null || rocket.successes == null) return null;
  const failed = rocket.failures || 0;
  const pending = rocket.flights - rocket.successes - failed;
  return { flights: rocket.flights, successes: rocket.successes, failed, pending };
}

function recordFact(rocket) {
  if (!isPlain()) return recordLine(rocket);
  const counts = recordCounts(rocket);
  if (!counts) return "";
  const parts = [`${counts.successes} successful`];
  if (counts.failed) parts.push(`${counts.failed} that failed`);
  if (counts.pending > 0) parts.push(`${counts.pending} still waiting on a result`);
  return `This kind of rocket has flown ${counts.flights} times: ${parts.join(", ")}.`;
}

function watchNote(launch) {
  if (!isPlain() || !launch.watch || !/spacex/i.test(launch.provider || "")) return "";
  if (outcomeOf(launch) !== "upcoming") return "";
  return "SpaceX usually starts the livestream about 15 minutes before liftoff.";
}

function fillSteps(launch) {
  detailSteps.replaceChildren();
  const outcome = outcomeOf(launch);
  if (outcome === "upcoming") {
    if (!isPlain()) {
      detailSteps.hidden = true;
      return;
    }
    flightSteps(launch).forEach((text) => {
      const item = document.createElement("li");
      item.textContent = text;
      detailSteps.appendChild(item);
    });
    detailSteps.hidden = false;
    return;
  }
  if (outcome === "inflight" && missionEvents(launch).length) {
    paintMission(launch, detailSteps);
    detailSteps.hidden = false;
    return;
  }
  progressSteps(launch).forEach((step) => {
    const item = document.createElement("li");
    item.className = step.state;
    item.textContent = step.text;
    detailSteps.appendChild(item);
  });
  detailSteps.hidden = false;
}

function recordLine(rocket) {
  const counts = recordCounts(rocket);
  if (!counts) return "";
  const pieces = [`${counts.flights} flights`, `${counts.successes} successful`];
  if (counts.failed) pieces.push(`${counts.failed} failed`);
  if (counts.pending > 0) pieces.push(`${counts.pending} pending`);
  return pieces.join(" · ");
}

function fillStats(container, pairs) {
  container.replaceChildren();
  pairs.forEach(([label, value]) => {
    if (!value) return;
    const stat = document.createElement("div");
    const number = document.createElement("strong");
    number.textContent = value;
    const caption = document.createElement("small");
    caption.textContent = label;
    stat.append(number, caption);
    container.appendChild(stat);
  });
  container.hidden = container.childElementCount === 0;
}

function fillFacts(list, pairs) {
  list.replaceChildren();
  pairs.forEach(([label, value]) => {
    if (!value) return;
    const term = document.createElement("dt");
    term.textContent = label;
    const definition = document.createElement("dd");
    definition.textContent = value;
    list.append(term, definition);
  });
  list.hidden = list.childElementCount === 0;
}

function safeHttpsUrl(url) {
  if (typeof url !== "string") return "";
  const trimmed = url.trim();
  if (!trimmed.startsWith("https://")) return "";
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return "";
    return parsed.href;
  } catch (problem) {
    return "";
  }
}

function setLink(node, url, label) {
  const safe = safeHttpsUrl(url);
  if (!safe) {
    node.removeAttribute("href");
    node.hidden = true;
    return;
  }
  node.href = safe;
  node.textContent = label;
  node.hidden = false;
}

function setText(node, value) {
  node.textContent = value || "";
  node.hidden = !value;
}

function openDetail(launch) {
  if (!launch) return;
  fillDetail(launch);
}

function fillDetail(launch) {
  if (!launch) return;
  openLaunch = launch;
  const rocket = launch.rocketInfo || {};

  detailTitle.textContent = launch.name;
  paintStatus(detailStatus, launch);
  paintFavButton(detailFav, launch);
  fillWhen(detailWhen, launch);
  fillSlipNote(detailSlipNote, launch);
  fillFacts(detailSchedule, [
    ["Window", timeIsExact(launch) || knownWindow(launch) ? "" : windowFact(launch)],
    ["Webcast", launch.live ? "Live" : ""]
  ]);
  const outcome = outcomeOf(launch);
  delete detailUntil.dataset.net;
  delete detailUntil.dataset.up;
  delete detailUntil.dataset.result;
  if (outcome === "upcoming") {
    if (timeIsExact(launch)) {
      detailUntil.dataset.net = launch.net;
      detailUntil.textContent = shortRemaining(remaining(launch.net));
    } else {
      detailUntil.textContent = inexactUntilText(launch);
    }
  } else if (outcome === "inflight") {
    detailUntil.dataset.up = launch.net;
    detailUntil.textContent = sinceText(launch.net);
  } else {
    detailUntil.dataset.result = "1";
    detailUntil.textContent = shortResult(launch);
  }
  setText(detailResult, resultSentence(launch));
  if (detailResult) {
    detailResult.classList.toggle("is-status", outcome === "upcoming" && Boolean(statusHint(launch)));
  }

  const detailImageUrl = safeHttpsUrl(launch.image);
  if (detailImageUrl) {
    detailPhoto.src = detailImageUrl;
    detailPhoto.alt = launch.name;
    detailShot.hidden = false;
  } else {
    detailPhoto.removeAttribute("src");
    detailShot.hidden = true;
  }

  setText(detailBrief, outcome === "upcoming" && isPlain() ? plainBrief(launch) : "");
  fillSteps(launch);
  setText(detailMission, launch.mission);
  setText(detailDesc, missionCopy(launch));
  setText(detailLanding, outcome === "upcoming" ? landingParagraph(launch.booster) : "");
  setText(detailWatchNote, watchNote(launch));
  fillFacts(detailFlight, [
    [isPlain() ? "Purpose" : "Type", purposeFact(launch.missionType)],
    [isPlain() ? "Path" : "Orbit", orbitFact(launch.orbit)],
    [isPlain() ? "Who" : "Provider", launch.provider],
    ["Agencies", agenciesFact(launch)],
    ["Hold reason", launch.holdReason],
    ["Fail reason", launch.failReason],
    ["Coast", coastGuide(launch) ? (isPlain() ? coastGuide(launch).plain : coastGuide(launch).short) : ""],
    ["Booster", boosterFact(launch.booster)],
    ["Landing", landingFact(launch.booster)]
  ]);
  fillFacts(detailSite, [
    ["Pad", launch.pad],
    ["Location", launch.location],
    ["Coordinates", coordFact(launch)]
  ]);

  setText(detailRocketName, rocket.name || launch.rocket);
  setText(detailRocketDesc, rocket.description);
  setText(detailSize, sizeNote(rocket));
  fillStats(detailStats, isPlain() ? [
    ["Height", feet(rocket.length)],
    ["Width", feet(rocket.diameter)],
    ["Mass", plainMass(rocket.mass)],
    ["Thrust", plainThrust(rocket.thrust)],
    ["Low-orbit capacity", plainKilograms(rocket.leo)],
    ["Higher-orbit capacity", plainKilograms(rocket.gto)]
  ] : [
    ["Height", meters(rocket.length)],
    ["Width", meters(rocket.diameter)],
    ["Mass", tonnes(rocket.mass)],
    ["Thrust", kilonewtons(rocket.thrust)],
    ["LEO payload", kilograms(rocket.leo)],
    ["GTO payload", kilograms(rocket.gto)]
  ]);
  fillFacts(detailRocket, [
    ["Family", rocket.family || launch.rocketFamily],
    ["Variant", rocket.variant],
    [isPlain() ? "Built by" : "Maker", rocket.manufacturer],
    [isPlain() ? "Flies again" : "Reuse", reuseFact(rocket)],
    [isPlain() ? "First flew" : "First flight", formatDay(rocket.maiden)],
    [isPlain() ? "Record" : "Record", recordFact(rocket)]
  ]);

  setLink(detailWatch, launch.watch, outcome === "upcoming" || outcome === "inflight" || outcome === "unconfirmed" ? "Watch the livestream" : "Watch the recording");
  const youtubeUrl = safeHttpsUrl(launch.youtube);
  const watchUrl = safeHttpsUrl(launch.watch);
  setLink(detailYoutube, youtubeUrl && youtubeUrl !== watchUrl ? youtubeUrl : "", "YouTube");
  setLink(detailInfo, launch.info, "Official page");
  setLink(detailRocketLink, rocket.info, "Rocket website");

  if (!detail.open) {
    lockPage();
    detail.showModal();
  }
}

let lockedScroll = 0;

function lockPage() {
  lockedScroll = window.scrollY;
  document.body.style.position = "fixed";
  document.body.style.top = `-${lockedScroll}px`;
  document.body.style.left = "0";
  document.body.style.right = "0";
  document.body.style.width = "100%";
}

function unlockPage() {
  document.body.style.position = "";
  document.body.style.top = "";
  document.body.style.left = "";
  document.body.style.right = "";
  document.body.style.width = "";
  window.scrollTo(0, lockedScroll);
}

function showNext(launch) {
  const names = splitName(launch.name);
  title.textContent = names.mission;
  vehicle.textContent = names.vehicle;
  vehicle.hidden = !names.vehicle;
  paintStatus(pill, launch);
  paintFavButton(heroFav, launch);
  meta.textContent = metaLine(launch);
  fillWhen(when, launch);
  fillSlipNote(slipNote, launch);
  setText(boosterLineEl, boosterTag(launch.booster));
  setText(routeLine, routeText(launch));
  const outcome = outcomeOf(launch);
  setText(brief, outcome === "upcoming" && isPlain() ? plainBrief(launch) : "");
  setText(outcomeEl, resultSentence(launch));
  if (outcomeEl) {
    outcomeEl.classList.toggle("is-status", outcome === "upcoming" && Boolean(statusHint(launch)));
  }
  setDescription(missionCopy(launch));
  if (outcome === "inflight" || outcome === "unconfirmed") openNext.textContent = isPlain() ? "Where it is" : "Flight status";
  else if (outcome !== "upcoming") openNext.textContent = isPlain() ? "How it went" : "Mission result";
  else openNext.textContent = isPlain() ? "Explain this launch" : "Rocket and flight";

  const watchUrl = safeHttpsUrl(launch.watch);
  if (watchUrl) {
    watch.href = watchUrl;
    watch.hidden = false;
  } else {
    watch.removeAttribute("href");
    watch.hidden = true;
  }

  const imageUrl = safeHttpsUrl(launch.image);
  if (imageUrl) {
    photo.src = imageUrl;
    photo.alt = launch.name;
    shot.hidden = false;
  } else {
    photo.removeAttribute("src");
    shot.hidden = true;
  }
}

function makeFavButton(launch) {
  const button = document.createElement("button");
  button.className = "fav";
  button.type = "button";
  paintFavButton(button, launch);
  button.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    toggleFavorite(launch);
  });
  return button;
}

function showList(launches) {
  list.replaceChildren();
  launches.forEach((launch) => {
    const item = document.createElement("li");
    item.className = "row";

    const time = document.createElement("time");
    time.dateTime = launch.net;
    const parts = zoneParts(new Date(launch.net), "America/New_York");
    const utc = zoneParts(new Date(launch.net), "UTC");
    if (!timeIsExact(launch)) {
      time.textContent = `${parts.day} · time not set`;
    } else {
      const day = document.createElement("span");
      day.textContent = parts.day;
      const eastern = document.createElement("span");
      eastern.textContent = `${parts.clock} ET`;
      const universal = document.createElement("span");
      universal.className = "utc";
      universal.textContent = parts.day === utc.day
        ? `${utc.clock} UTC`
        : `${utc.day}, ${utc.clock} UTC`;
      time.append(day, eastern, universal);
    }

    const copy = document.createElement("div");
    const heading = document.createElement("h3");
    heading.textContent = launch.name;
    const detail = document.createElement("p");
    detail.textContent = metaLine(launch);
    copy.append(heading, detail);
    const tag = boosterTag(launch.booster);
    if (tag) {
      const booster = document.createElement("p");
      booster.className = "booster-tag";
      booster.textContent = tag;
      copy.append(booster);
    }
    if (slipReasonText(launch)) {
      const slip = document.createElement("p");
      slip.className = "slip-note";
      fillSlipNote(slip, launch);
      copy.append(slip);
    }

    const side = document.createElement("div");
    side.className = "row-side";
    const status = document.createElement("p");
    paintStatus(status, launch);
    side.append(status);

    const until = document.createElement("p");
    until.className = "until";
    if (phaseOf(launch) === "upcoming") {
      if (timeIsExact(launch)) {
        until.dataset.net = launch.net;
        until.textContent = shortRemaining(remaining(launch.net));
      } else {
        until.textContent = inexactUntilText(launch);
      }
    } else if (outcomeOf(launch) === "inflight") {
      until.dataset.up = launch.net;
      until.textContent = sinceText(launch.net);
    } else {
      until.dataset.result = "1";
      until.textContent = shortResult(launch);
      // Past/result text already names the outcome; keep the pill as the color cue.
      until.hidden = statusLabel(launch) === until.textContent;
    }
    side.append(until);

    item.append(time, copy, makeFavButton(launch), side);
    item.tabIndex = 0;
    item.setAttribute("role", "button");
    item.addEventListener("click", () => openDetail(launch));
    item.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openDetail(launch);
      }
    });
    list.appendChild(item);
  });
}

function hideMissionClock() {
  countNote.hidden = true;
  missionNow.hidden = true;
  missionNote.hidden = true;
}

function tick() {
  const flying = nextLaunch && view === "inflight" && outcomeOf(nextLaunch) === "inflight";
  if (flying) {
    paintClock(elapsed(nextLaunch.net));
    if (missionEvents(nextLaunch).length) paintMission(nextLaunch, missionNow);
  } else if (nextLaunch && view === "upcoming" && timeIsExact(nextLaunch)) {
    paintClock(remaining(nextLaunch.net));
  }

  document.querySelectorAll(".until").forEach((node) => {
    if (node.dataset.up) {
      node.textContent = sinceText(node.dataset.up);
      return;
    }
    if (!node.dataset.net || node.dataset.result) return;
    node.textContent = shortRemaining(remaining(node.dataset.net));
  });
}

function updateMoreButton() {
  const text = desc.textContent || "";
  if (!text || desc.hidden || desc.classList.contains("is-open")) {
    if (!text || desc.hidden) more.hidden = true;
    return;
  }
  const width = desc.clientWidth || Math.min(608, Math.max(280, window.innerWidth - 40));
  const styles = window.getComputedStyle(desc);
  const lineHeight = Number.parseFloat(styles.lineHeight) || Number.parseFloat(styles.fontSize) * 1.45 || 22;
  const clampedHeight = desc.clientHeight > 0 ? desc.clientHeight : Math.round(lineHeight * 2);
  const probe = desc.cloneNode(true);
  probe.classList.add("is-open");
  probe.style.cssText = "visibility:hidden;position:absolute;left:0;top:0;pointer-events:none;";
  probe.style.width = `${width}px`;
  document.body.appendChild(probe);
  const needsMore = probe.scrollHeight > clampedHeight + 1;
  probe.remove();
  more.hidden = !needsMore;
}

function setDescription(text) {
  desc.textContent = text || "";
  desc.hidden = !text;
  desc.classList.remove("is-open");
  more.hidden = true;
  more.textContent = "See more";
  more.setAttribute("aria-expanded", "false");
  if (!text) return;
  requestAnimationFrame(updateMoreButton);
}

more.addEventListener("click", (event) => {
  event.stopPropagation();
  const open = desc.classList.toggle("is-open");
  more.textContent = open ? "See less" : "See more";
  more.setAttribute("aria-expanded", open ? "true" : "false");
});

hero.addEventListener("click", (event) => {
  if (event.target.closest("a, button, .desc")) return;
  openDetail(nextLaunch);
});

openNext.addEventListener("click", (event) => {
  event.stopPropagation();
  openDetail(nextLaunch);
});

document.querySelector("#detail-close").addEventListener("click", () => {
  detail.close();
});

detail.addEventListener("click", (event) => {
  if (event.target === detail) detail.close();
});

detail.addEventListener("close", () => {
  openLaunch = null;
  unlockPage();
});

const whoGroups = [
  [/spacex/i, "spacex", "SpaceX"],
  [/national aeronautics|\bnasa\b/i, "nasa", "NASA"],
  [/european space agency|\besa\b/i, "esa", "ESA"],
  [/china aerospace|china national space|\bcnsa\b|\bcasc\b/i, "china", "China"],
  [/roscosmos|russian federal space/i, "roscosmos", "Roscosmos"],
  [/indian space research|\bisro\b/i, "isro", "ISRO"],
  [/japan aerospace|\bjaxa\b/i, "jaxa", "JAXA"],
  [/arianespace/i, "arianespace", "Arianespace"],
  [/rocket lab/i, "rocketlab", "Rocket Lab"],
  [/united launch alliance|\bula\b/i, "ula", "ULA"],
  [/blue origin/i, "blue", "Blue Origin"],
  [/northrop/i, "northrop", "Northrop Grumman"],
  [/\bavio\b/i, "avio", "Avio"]
];

const whereGroups = [
  [/kennedy/i, "ksc", "Kennedy Space Center"],
  [/cape canaveral/i, "cape", "Cape Canaveral"],
  [/vandenberg/i, "vandenberg", "Vandenberg"],
  [/starbase|boca chica/i, "starbase", "Starbase"],
  [/wallops/i, "wallops", "Wallops"],
  [/jiuquan/i, "jiuquan", "Jiuquan"],
  [/wenchang/i, "wenchang", "Wenchang"],
  [/xichang/i, "xichang", "Xichang"],
  [/taiyuan/i, "taiyuan", "Taiyuan"],
  [/kourou|guiana/i, "kourou", "Kourou"],
  [/mahia/i, "mahia", "Mahia"],
  [/baikonur/i, "baikonur", "Baikonur"],
  [/plesetsk/i, "plesetsk", "Plesetsk"],
  [/tanegashima/i, "tanegashima", "Tanegashima"],
  [/satish dhawan|sriharikota/i, "sriharikota", "Satish Dhawan"]
];

const rocketGroups = [
  [/super heavy/i, "superheavy", "Super Heavy"],
  [/starship/i, "starship", "Starship"],
  [/falcon heavy/i, "falconheavy", "Falcon Heavy"],
  [/falcon/i, "falcon", "Falcon 9"],
  [/long march/i, "longmarch", "Long March"],
  [/ariane/i, "ariane", "Ariane"],
  [/vega/i, "vega", "Vega"],
  [/electron/i, "electron", "Electron"],
  [/soyuz/i, "soyuz", "Soyuz"],
  [/atlas/i, "atlas", "Atlas"],
  [/vulcan/i, "vulcan", "Vulcan"],
  [/new glenn/i, "newglenn", "New Glenn"],
  [/\bh3\b|\bh-3\b/i, "h3", "H3"]
];

function namedGroup(groups, text) {
  const hit = groups.find(([test]) => test.test(text || ""));
  if (!hit) return null;
  return { id: hit[1], label: hit[2] };
}

function slug(name) {
  return String(name || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "other";
}

function whoOf(launch) {
  const names = [launch.provider, ...(launch.agencies || [])].filter(Boolean);
  const found = [];
  names.forEach((name) => {
    const group = namedGroup(whoGroups, name) || { id: slug(name), label: name };
    if (!found.some((item) => item.id === group.id)) found.push(group);
  });
  return found;
}

function whereOf(launch) {
  const blob = `${launch.location || ""} ${launch.pad || ""}`;
  return namedGroup(whereGroups, blob) || {
    id: slug(launch.location || launch.pad || "site"),
    label: (launch.location || launch.pad || "Unknown site").split(",")[0]
  };
}

function rocketOf(launch) {
  const blob = `${launch.rocketFamily || ""} ${launch.rocket || ""}`;
  return namedGroup(rocketGroups, blob) || {
    id: slug(launch.rocketFamily || launch.rocket || "rocket"),
    label: launch.rocketFamily || launch.rocket || "Other rocket"
  };
}

function readChoice() {
  try {
    const saved = JSON.parse(localStorage.getItem("launch-filters") || "");
    choice = {
      when: ["all", "week", "month"].includes(saved.when) ? saved.when : "all",
      who: new Set(Array.isArray(saved.who) ? saved.who : []),
      where: new Set(Array.isArray(saved.where) ? saved.where : []),
      rocket: new Set(Array.isArray(saved.rocket) ? saved.rocket : [])
    };
  } catch (error) {
    choice = { when: "all", who: new Set(), where: new Set(), rocket: new Set() };
  }
}

function saveChoice() {
  try {
    localStorage.setItem("launch-filters", JSON.stringify({
      when: choice.when,
      who: [...choice.who],
      where: [...choice.where],
      rocket: [...choice.rocket]
    }));
  } catch (error) {
    // The filters still work for this visit if storage is blocked.
  }
}

function asIdSet(value) {
  return new Set(Array.isArray(value) ? value.filter((id) => typeof id === "string" && id) : []);
}

function asExtraList(value) {
  const rows = [];
  const seen = new Set();
  for (const item of Array.isArray(value) ? value : []) {
    if (!item || typeof item !== "object") continue;
    const id = typeof item.id === "string" ? item.id.trim() : "";
    const label = typeof item.label === "string" ? item.label.trim() : "";
    if (!id || !label || seen.has(id)) continue;
    seen.add(id);
    rows.push({ id, label });
  }
  return rows;
}

function readFavorites() {
  favoriteDims = { who: new Set(), where: new Set(), rocket: new Set() };
  favoriteLaunches = new Set();
  favoriteExtras = { who: [], where: [], rocket: [], missions: [] };
  favoritesOnly = false;
  try {
    const saved = JSON.parse(localStorage.getItem(FAVORITES_KEY) || "null");
    if (Array.isArray(saved)) {
      favoriteLaunches = asIdSet(saved);
    } else if (saved && typeof saved === "object") {
      favoriteDims = {
        who: asIdSet(saved.who),
        where: asIdSet(saved.where),
        rocket: asIdSet(saved.rocket)
      };
      favoriteLaunches = asIdSet(saved.launches);
      favoriteExtras = {
        who: asExtraList(saved.extras && saved.extras.who),
        where: asExtraList(saved.extras && saved.extras.where),
        rocket: asExtraList(saved.extras && saved.extras.rocket),
        missions: asExtraList(saved.extras && saved.extras.missions)
      };
      favoritesOnly = Boolean(saved.only);
    }
  } catch (error) {
    favoriteDims = { who: new Set(), where: new Set(), rocket: new Set() };
    favoriteLaunches = new Set();
    favoriteExtras = { who: [], where: [], rocket: [], missions: [] };
  }
  try {
    if (localStorage.getItem(FAVORITES_ONLY_KEY) === "1") favoritesOnly = true;
  } catch (error) {
    // Keep the in-memory filter if storage is blocked.
  }
}

function saveFavoritesState() {
  try {
    localStorage.setItem(FAVORITES_KEY, JSON.stringify({
      only: favoritesOnly,
      who: [...favoriteDims.who],
      where: [...favoriteDims.where],
      rocket: [...favoriteDims.rocket],
      launches: [...favoriteLaunches],
      extras: favoriteExtras
    }));
    localStorage.removeItem(FAVORITES_ONLY_KEY);
  } catch (error) {
    // Favorites still work for this visit if storage is blocked.
  }
}

function favoritesPickCount() {
  return favoriteDims.who.size + favoriteDims.where.size + favoriteDims.rocket.size + favoriteLaunches.size;
}

function hasFavoritePicks() {
  return favoritesPickCount() > 0;
}

function isLaunchMarked(launch) {
  return Boolean(launch && launch.id && favoriteLaunches.has(launch.id));
}

function extraRocketMatches(launch) {
  const blob = `${launch.rocketFamily || ""} ${launch.rocket || ""} ${launch.name || ""}`.toLowerCase();
  for (const extra of favoriteExtras.rocket) {
    if (!favoriteDims.rocket.has(extra.id)) continue;
    if (extra.id === "superheavy" && /starship|super heavy/.test(blob)) return true;
    if (extra.label && blob.includes(extra.label.toLowerCase())) return true;
  }
  return false;
}

function matchesFavoriteDims(launch) {
  if (!launch) return false;
  if (isLaunchMarked(launch)) return true;
  if (favoriteDims.who.size && whoOf(launch).some((item) => favoriteDims.who.has(item.id))) return true;
  if (favoriteDims.where.size && favoriteDims.where.has(whereOf(launch).id)) return true;
  if (favoriteDims.rocket.size && favoriteDims.rocket.has(rocketOf(launch).id)) return true;
  if (favoriteDims.rocket.size && extraRocketMatches(launch)) return true;
  return false;
}

function paintFavButton(button, launch) {
  if (!button) return;
  if (!launch || !launch.id) {
    button.hidden = true;
    return;
  }
  const on = isLaunchMarked(launch);
  button.hidden = false;
  button.dataset.launchId = launch.id;
  button.setAttribute("aria-pressed", on ? "true" : "false");
  button.setAttribute("aria-label", on ? "Remove launch from favorites" : "Save this launch as a short-lived favorite");
  button.textContent = on ? "Favorited" : "Favorite";
}

function updateFavoritesButton() {
  const count = favoritesPickCount();
  favoritesOpen.textContent = count ? `Favorites · ${count}` : "Favorites";
  favoritesOpen.setAttribute("aria-pressed", favoritesOnly ? "true" : "false");
  favoritesOnlyBtn.setAttribute("aria-pressed", favoritesOnly ? "true" : "false");
}

function syncFavButtons() {
  paintFavButton(heroFav, nextLaunch);
  paintFavButton(detailFav, openLaunch);
  document.querySelectorAll(".row .fav").forEach((button) => {
    const on = favoriteLaunches.has(button.dataset.launchId);
    button.setAttribute("aria-pressed", on ? "true" : "false");
    button.setAttribute("aria-label", on ? "Remove launch from favorites" : "Save this launch as a short-lived favorite");
    button.textContent = on ? "Favorited" : "Favorite";
  });
  updateFavoritesButton();
}

function setFavorite(launch, on) {
  if (!launch || !launch.id) return;
  if (on) favoriteLaunches.add(launch.id);
  else favoriteLaunches.delete(launch.id);
  saveFavoritesState();
  if (favoritesOnly) render();
  else {
    syncFavButtons();
    updateFavoritesButton();
  }
}

function toggleFavorite(launch) {
  setFavorite(launch, !isLaunchMarked(launch));
}

function setFavoritesOnly(next) {
  favoritesOnly = Boolean(next);
  saveFavoritesState();
  syncFavButtons();
  if (launches.length) render();
}

function clearFavoritePicks() {
  favoriteDims.who.clear();
  favoriteDims.where.clear();
  favoriteDims.rocket.clear();
  favoriteLaunches.clear();
  favoriteExtras = { who: [], where: [], rocket: [], missions: [] };
  favoritesOnly = false;
  activePresetId = "";
  favoritesRoot.querySelectorAll(".choice input").forEach((input) => {
    input.checked = false;
  });
  saveFavoritesState();
  syncFavButtons();
  renderFavoritePresets();
  if (launches.length) render();
}

function snapshotFavoriteSet() {
  return {
    who: [...favoriteDims.who],
    where: [...favoriteDims.where],
    rocket: [...favoriteDims.rocket],
    launches: [...favoriteLaunches],
    extras: {
      who: favoriteExtras.who.map((item) => ({ id: item.id, label: item.label })),
      where: favoriteExtras.where.map((item) => ({ id: item.id, label: item.label })),
      rocket: favoriteExtras.rocket.map((item) => ({ id: item.id, label: item.label })),
      missions: favoriteExtras.missions.map((item) => ({ id: item.id, label: item.label }))
    }
  };
}

function applyFavoriteSnapshot(snapshot) {
  const saved = snapshot && typeof snapshot === "object" ? snapshot : {};
  favoriteDims = {
    who: asIdSet(saved.who),
    where: asIdSet(saved.where),
    rocket: asIdSet(saved.rocket)
  };
  favoriteLaunches = asIdSet(saved.launches);
  favoriteExtras = {
    who: asExtraList(saved.extras && saved.extras.who),
    where: asExtraList(saved.extras && saved.extras.where),
    rocket: asExtraList(saved.extras && saved.extras.rocket),
    missions: asExtraList(saved.extras && saved.extras.missions)
  };
}

function readFavoritePresets() {
  favoritePresets = [];
  activePresetId = "";
  try {
    const saved = JSON.parse(localStorage.getItem(FAVORITE_PRESETS_KEY) || "null");
    const rows = Array.isArray(saved) ? saved : (saved && Array.isArray(saved.presets) ? saved.presets : []);
    favoritePresets = rows.filter((row) => row && typeof row.id === "string" && typeof row.name === "string" && row.name.trim());
    if (saved && typeof saved.activeId === "string") activePresetId = saved.activeId;
  } catch (error) {
    favoritePresets = [];
    activePresetId = "";
  }
}

function saveFavoritePresets() {
  try {
    localStorage.setItem(FAVORITE_PRESETS_KEY, JSON.stringify({
      activeId: activePresetId,
      presets: favoritePresets
    }));
  } catch (error) {
    // Presets still work for this visit if storage is blocked.
  }
}

function renderFavoritePresets() {
  favoritesPresetList.replaceChildren();
  favoritePresets.forEach((preset) => {
    const row = document.createElement("div");
    row.className = "preset-item";
    const apply = document.createElement("button");
    apply.type = "button";
    apply.className = "preset-apply";
    apply.dataset.presetId = preset.id;
    apply.textContent = preset.name;
    apply.setAttribute("aria-pressed", preset.id === activePresetId ? "true" : "false");
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "preset-delete";
    remove.dataset.presetId = preset.id;
    remove.setAttribute("aria-label", `Delete ${preset.name}`);
    remove.textContent = "×";
    row.append(apply, remove);
    favoritesPresetList.appendChild(row);
  });
  favoritesPresetEmpty.hidden = favoritePresets.length > 0;
}

function saveCurrentFavoritePreset() {
  const name = String(favoritesPresetName.value || "").trim();
  if (!name) {
    favoritesPresetName.focus();
    return;
  }
  const existing = favoritePresets.find((preset) => preset.name.toLowerCase() === name.toLowerCase());
  const preset = {
    id: existing ? existing.id : `preset-${Date.now()}`,
    name,
    set: snapshotFavoriteSet()
  };
  favoritePresets = favoritePresets.filter((row) => row.id !== preset.id);
  favoritePresets.push(preset);
  activePresetId = preset.id;
  saveFavoritePresets();
  favoritesPresetName.value = "";
  renderFavoritePresets();
}

function switchFavoritePreset(id) {
  const preset = favoritePresets.find((row) => row.id === id);
  if (!preset) return;
  applyFavoriteSnapshot(preset.set);
  activePresetId = preset.id;
  saveFavoritesState();
  saveFavoritePresets();
  if (launches.length) buildFavorites();
  syncFavButtons();
  renderFavoritePresets();
  if (launches.length) render();
}

function hidePresetUndoToast() {
  if (pendingPresetUndo?.timer) clearTimeout(pendingPresetUndo.timer);
  pendingPresetUndo = null;
  if (favoritesPresetUndo) favoritesPresetUndo.hidden = true;
}

function offerPresetUndo(deleted) {
  hidePresetUndoToast();
  pendingPresetUndo = {
    ...deleted,
    timer: setTimeout(() => hidePresetUndoToast(), PRESET_UNDO_MS)
  };
  if (favoritesPresetUndoMsg) favoritesPresetUndoMsg.textContent = `Deleted ${deleted.preset.name}`;
  if (favoritesPresetUndo) favoritesPresetUndo.hidden = false;
}

function undoDeletedFavoritePreset() {
  if (!pendingPresetUndo) return;
  const { preset, index, activeId } = pendingPresetUndo;
  hidePresetUndoToast();
  if (favoritePresets.some((row) => row.id === preset.id)) return;
  const next = favoritePresets.slice();
  next.splice(Math.max(0, Math.min(index, next.length)), 0, preset);
  favoritePresets = next;
  if (activeId && !activePresetId) activePresetId = activeId;
  saveFavoritePresets();
  renderFavoritePresets();
}

function deleteFavoritePreset(id) {
  const index = favoritePresets.findIndex((row) => row.id === id);
  if (index < 0) return;
  const preset = favoritePresets[index];
  const wasActiveId = activePresetId === id ? id : "";
  favoritePresets = favoritePresets.filter((row) => row.id !== id);
  if (activePresetId === id) activePresetId = "";
  saveFavoritePresets();
  renderFavoritePresets();
  offerPresetUndo({ preset, index, activeId: wasActiveId });
}

function closeSettingsPanel() {
  settingsPanel.hidden = true;
  settingsOpen.setAttribute("aria-expanded", "false");
}

function closeFavoritesPanel() {
  favoritesPanel.hidden = true;
  favoritesOpen.setAttribute("aria-expanded", "false");
}

function setFavoritesPanelOpen(open) {
  if (open) closeSettingsPanel();
  favoritesPanel.hidden = !open;
  favoritesOpen.setAttribute("aria-expanded", open ? "true" : "false");
}

function setSettingsPanelOpen(open) {
  if (open) closeFavoritesPanel();
  settingsPanel.hidden = !open;
  settingsOpen.setAttribute("aria-expanded", open ? "true" : "false");
}

function choiceCount() {
  return choice.who.size + choice.where.size + choice.rocket.size + (choice.when === "all" ? 0 : 1);
}

function isNarrowed() {
  return choiceCount() > 0 || favoritesOnly;
}

function updateSettingsButton() {
  const count = choiceCount();
  settingsOpen.textContent = count ? `Settings · ${count}` : "Settings";
}

function setWhen(next) {
  choice.when = next;
  whenChoices.querySelectorAll("[data-when]").forEach((button) => {
    button.setAttribute("aria-pressed", button.dataset.when === next ? "true" : "false");
  });
}

function tally(pick) {
  const map = new Map();
  launches.forEach((launch) => {
    pick(launch).forEach((item) => {
      if (!map.has(item.id)) map.set(item.id, { id: item.id, label: item.label, count: 0 });
    });
  });
  catalog().forEach((launch) => {
    pick(launch).forEach((item) => {
      const row = map.get(item.id);
      if (row) row.count += 1;
    });
  });
  return [...map.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

function fillChoices(container, items, selected, keepSelected) {
  const rows = items.slice();
  if (keepSelected) {
    const present = new Set(rows.map((item) => item.id));
    selected.forEach((id) => {
      if (present.has(id)) return;
      rows.push({ id, label: id, count: 0, catalog: true });
    });
    rows.sort((a, b) => {
      const aOn = selected.has(a.id) ? 0 : 1;
      const bOn = selected.has(b.id) ? 0 : 1;
      return aOn - bOn || b.count - a.count || a.label.localeCompare(b.label);
    });
  }
  container.replaceChildren();
  rows.forEach((item) => {
    const label = document.createElement("label");
    label.className = "choice";
    label.dataset.label = item.label;
    const input = document.createElement("input");
    input.type = "checkbox";
    input.value = item.id;
    input.checked = selected.has(item.id);
    const name = document.createElement("span");
    name.textContent = item.label;
    const count = document.createElement("small");
    count.textContent = item.catalog ? "catalog" : String(item.count);
    label.append(input, name, count);
    container.appendChild(label);
  });
  if (!keepSelected) {
    const keep = new Set(rows.filter((item) => selected.has(item.id)).map((item) => item.id));
    selected.clear();
    keep.forEach((id) => selected.add(id));
  }
}

function withSelectedLabels(items, selected, extras) {
  const rows = items.slice();
  const present = new Set(rows.map((item) => item.id));
  selected.forEach((id) => {
    if (present.has(id)) return;
    const extra = (extras || []).find((item) => item.id === id);
    rows.push({ id, label: (extra && extra.label) || id, count: 0, catalog: true });
  });
  return rows;
}

function mergeChoiceItems(base, extras, hits) {
  const map = new Map();
  for (const item of base || []) {
    map.set(item.id, { id: item.id, label: item.label, count: item.count || 0, catalog: false });
  }
  for (const item of extras || []) {
    if (!map.has(item.id)) map.set(item.id, { id: item.id, label: item.label, count: 0, catalog: true });
  }
  for (const item of hits || []) {
    if (!map.has(item.id)) map.set(item.id, { id: item.id, label: item.label, count: 0, catalog: true });
  }
  return [...map.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

function rememberFavoriteExtra(kind, id, label, on) {
  if (!favoriteExtras[kind]) return;
  favoriteExtras[kind] = favoriteExtras[kind].filter((item) => item.id !== id);
  if (on && id && label) favoriteExtras[kind].push({ id, label });
}

function rocketCatalogItem(name) {
  const label = String(name || "").trim();
  if (!label) return null;
  const grouped = namedGroup(rocketGroups, label);
  if (grouped) return grouped;
  return { id: slug(label), label };
}

function whoCatalogItem(name) {
  const label = String(name || "").trim();
  if (!label) return null;
  return namedGroup(whoGroups, label) || { id: slug(label), label };
}

function whereCatalogItem(name) {
  const label = String(name || "").trim();
  if (!label) return null;
  const grouped = namedGroup(whereGroups, label);
  if (grouped) return grouped;
  return { id: slug(label.split(",")[0]), label: label.split(",")[0] };
}

function aliasCatalogHits(query) {
  const hits = { who: [], where: [], rocket: [], missions: [] };
  if (/super\s*heavy/.test(query)) {
    hits.rocket.push({ id: "superheavy", label: "Super Heavy" });
  }
  return hits;
}

function uniqueHits(items) {
  const seen = new Set();
  const rows = [];
  for (const item of items || []) {
    if (!item || !item.id || seen.has(item.id)) continue;
    seen.add(item.id);
    rows.push(item);
  }
  return rows;
}

const SHARED_CATALOG_URL =
  "https://raw.githubusercontent.com/Tyler-Pieszchala1/pie-inc/main/catalog.json";
let favoriteCatalog = null;
let favoriteCatalogLoad = null;

function catalogFieldsMatch(query, fields) {
  return fields.some((field) => String(field || "").toLowerCase().includes(query));
}

function rankedCatalogRows(rows, query, limit, fieldsFor) {
  const starts = [];
  const contains = [];
  for (const row of rows || []) {
    const fields = fieldsFor(row).map((field) => String(field || "").toLowerCase());
    if (fields.some((field) => field.startsWith(query))) starts.push(row);
    else if (fields.some((field) => field.includes(query))) contains.push(row);
  }
  return starts.concat(contains).slice(0, limit);
}

async function fetchFavoriteCatalog(url) {
  const response = await fetch(url, { cache: "no-cache" });
  if (!response.ok) {
    const error = new Error("favorites catalog missing");
    error.code = response.status;
    throw error;
  }
  const data = await response.json();
  if (!data || typeof data !== "object") {
    throw new Error("favorites catalog incomplete");
  }
  data.rockets = Array.isArray(data.rockets) ? data.rockets : [];
  data.agencies = Array.isArray(data.agencies) ? data.agencies : [];
  data.locations = Array.isArray(data.locations) ? data.locations : [];
  data.missions = Array.isArray(data.missions) ? data.missions : [];
  return data;
}

function catalogRefreshComplete(data) {
  const refresh = data && data.refresh;
  if (!refresh || typeof refresh !== "object") {
    return Boolean((data.rockets || []).length && (data.agencies || []).length && (data.locations || []).length);
  }
  return ["rockets", "agencies", "locations", "missions"].every((key) => refresh[key] && refresh[key].done);
}

function catalogCoverage(data) {
  return (data.rockets || []).length + (data.agencies || []).length + (data.locations || []).length + (data.missions || []).length;
}

async function loadFavoriteCatalog() {
  if (favoriteCatalog) return favoriteCatalog;
  if (favoriteCatalogLoad) return favoriteCatalogLoad;
  favoriteCatalogLoad = (async () => {
    // A published copy can lag the shared file while a refresh is still paging.
    // Keep looking until one copy is complete, and never call Launch Library here.
    const hosted = location.hostname !== "127.0.0.1" && location.hostname !== "localhost";
    const urls = hosted || proxyMissing
      ? [SHARED_CATALOG_URL, "/catalog.json"]
      : ["/catalog.json", SHARED_CATALOG_URL];
    let best = null;
    let lastError = null;
    for (const url of urls) {
      try {
        const data = await fetchFavoriteCatalog(url);
        if (!best || catalogCoverage(data) > catalogCoverage(best)) best = data;
        if (catalogRefreshComplete(data)) {
          favoriteCatalog = data;
          return favoriteCatalog;
        }
      } catch (problem) {
        lastError = problem;
      }
    }
    if (best) {
      favoriteCatalog = best;
      return favoriteCatalog;
    }
    throw lastError || new Error("favorites catalog unavailable");
  })();
  try {
    return await favoriteCatalogLoad;
  } catch (problem) {
    favoriteCatalogLoad = null;
    throw problem;
  }
}

async function searchFavoriteCatalog(query) {
  const hits = aliasCatalogHits(query);
  let catalog = null;
  try {
    catalog = await loadFavoriteCatalog();
  } catch (problem) {
    catalog = null;
  }
  if (catalog) {
    for (const row of rankedCatalogRows(catalog.rockets, query, 12, (item) => [item.fullName, item.name, item.family])) {
      const item = rocketCatalogItem(row.fullName || row.name);
      if (item) hits.rocket.push(item);
    }
    for (const row of rankedCatalogRows(catalog.agencies, query, 8, (item) => [item.name, item.abbrev])) {
      const item = whoCatalogItem(row.name);
      if (item) hits.who.push(item);
    }
    for (const row of rankedCatalogRows(catalog.locations, query, 8, (item) => [item.name])) {
      const item = whereCatalogItem(row.name);
      if (item) hits.where.push(item);
    }
    for (const row of rankedCatalogRows(catalog.missions, query, 8, (item) => [item.name])) {
      const id = String(row.id || "").trim();
      const label = String(row.name || "").trim();
      if (id && label) hits.missions.push({ id, label });
    }
  }
  return {
    who: uniqueHits(hits.who),
    where: uniqueHits(hits.where),
    rocket: uniqueHits(hits.rocket),
    missions: uniqueHits(hits.missions)
  };
}

function scheduleCatalogSearch() {
  const query = listSearchQuery(favoritesSearch);
  if (catalogSearchTimer) window.clearTimeout(catalogSearchTimer);
  if (query.length < 2) {
    catalogHits = { who: [], where: [], rocket: [], missions: [] };
    if (launches.length) buildFavorites();
    return;
  }
  catalogHits = {
    ...catalogHits,
    rocket: uniqueHits([...(aliasCatalogHits(query).rocket || []), ...(catalogHits.rocket || [])])
  };
  if (launches.length) buildFavorites();
  catalogSearchTimer = window.setTimeout(async () => {
    catalogSearchTimer = 0;
    const seq = ++catalogSearchSeq;
    try {
      const hits = await searchFavoriteCatalog(query);
      if (seq !== catalogSearchSeq) return;
      if (listSearchQuery(favoritesSearch) !== query) return;
      catalogHits = hits;
      buildFavorites();
    } catch (problem) {
      if (seq !== catalogSearchSeq) return;
      catalogHits = aliasCatalogHits(query);
      buildFavorites();
    }
  }, 280);
}

function fillMissionChoices(items) {
  const rows = items.slice();
  const present = new Set(rows.map((item) => item.id));
  favoriteLaunches.forEach((id) => {
    if (present.has(id)) return;
    const extra = favoriteExtras.missions.find((item) => item.id === id);
    rows.push({ id, label: (extra && extra.label) || id, count: 0, catalog: true });
  });
  rows.sort((a, b) => {
    const aOn = favoriteLaunches.has(a.id) ? 0 : 1;
    const bOn = favoriteLaunches.has(b.id) ? 0 : 1;
    return aOn - bOn || a.label.localeCompare(b.label);
  });
  favMissionChoices.replaceChildren();
  rows.forEach((item) => {
    const label = document.createElement("label");
    label.className = "choice";
    label.dataset.label = item.label;
    const input = document.createElement("input");
    input.type = "checkbox";
    input.value = item.id;
    input.checked = favoriteLaunches.has(item.id);
    const name = document.createElement("span");
    name.textContent = item.label;
    const count = document.createElement("small");
    count.textContent = "catalog";
    label.append(input, name, count);
    favMissionChoices.appendChild(label);
  });
  favMissionSection.hidden = rows.length === 0;
}

function listSearchQuery(input) {
  return String((input && input.value) || "").trim().toLowerCase();
}

function filterPanelLists(containers, query, emptyNote, keepChecked) {
  let visible = 0;
  containers.forEach((container) => {
    const section = container.closest("section");
    let shown = 0;
    container.querySelectorAll(".choice").forEach((label) => {
      const text = String(label.dataset.label || label.textContent || "").toLowerCase();
      const checked = Boolean(label.querySelector("input") && label.querySelector("input").checked);
      const match = !query || text.includes(query) || (keepChecked && checked);
      label.hidden = !match;
      if (match) shown += 1;
    });
    visible += shown;
    if (section && container.querySelectorAll(".choice").length) {
      section.hidden = Boolean(query) && shown === 0;
    }
  });
  if (emptyNote) emptyNote.hidden = !query || visible > 0;
}

function applyFavoritesSearch() {
  filterPanelLists(
    [favWhoChoices, favWhereChoices, favRocketChoices, favMissionChoices],
    listSearchQuery(favoritesSearch),
    favoritesSearchEmpty,
    true
  );
  if (!favMissionChoices.querySelectorAll(".choice").length) favMissionSection.hidden = true;
  else if ([...favMissionChoices.querySelectorAll(".choice")].some((label) => !label.hidden)) {
    favMissionSection.hidden = false;
  }
}

function applySettingsSearch() {
  filterPanelLists(
    [whoChoices, whereChoices, rocketChoices],
    listSearchQuery(settingsSearch),
    settingsSearchEmpty
  );
}

function buildFavorites() {
  const query = listSearchQuery(favoritesSearch);
  const hits = query.length >= 2 ? catalogHits : { who: [], where: [], rocket: [], missions: [] };
  fillChoices(
    favWhoChoices,
    withSelectedLabels(mergeChoiceItems(tally((launch) => whoOf(launch)), favoriteExtras.who, hits.who), favoriteDims.who, favoriteExtras.who),
    favoriteDims.who,
    true
  );
  fillChoices(
    favWhereChoices,
    withSelectedLabels(mergeChoiceItems(tally((launch) => [whereOf(launch)]), favoriteExtras.where, hits.where), favoriteDims.where, favoriteExtras.where),
    favoriteDims.where,
    true
  );
  fillChoices(
    favRocketChoices,
    withSelectedLabels(mergeChoiceItems(tally((launch) => [rocketOf(launch)]), favoriteExtras.rocket, hits.rocket), favoriteDims.rocket, favoriteExtras.rocket),
    favoriteDims.rocket,
    true
  );
  fillMissionChoices(mergeChoiceItems([], favoriteExtras.missions, hits.missions));
  applyFavoritesSearch();
  updateFavoritesButton();
}

function buildSettings() {
  fillChoices(whoChoices, tally((launch) => whoOf(launch)), choice.who);
  fillChoices(whereChoices, tally((launch) => [whereOf(launch)]), choice.where);
  fillChoices(rocketChoices, tally((launch) => [rocketOf(launch)]), choice.rocket);
  setWhen(choice.when);
  refreshAvailability();
  applySettingsSearch();
  updateSettingsButton();
  buildFavorites();
}

function inWindow(launch, when) {
  if (when === "all" || view === "inflight") return true;
  const delta = new Date(launch.net).getTime() - Date.now();
  const limit = (when === "week" ? 7 : 30) * 24 * 60 * 60 * 1000;
  if (view === "past") return delta < 0 && -delta <= limit;
  return delta <= limit;
}

function matchesExcept(launch, skip) {
  if (skip !== "when" && !inWindow(launch, choice.when)) return false;
  if (skip !== "who" && choice.who.size && !whoOf(launch).some((item) => choice.who.has(item.id))) return false;
  if (skip !== "where" && choice.where.size && !choice.where.has(whereOf(launch).id)) return false;
  if (skip !== "rocket" && choice.rocket.size && !choice.rocket.has(rocketOf(launch).id)) return false;
  return true;
}

function optionCount(group, id) {
  return catalog().filter((launch) => {
    if (!matchesExcept(launch, group)) return false;
    if (group === "when") return inWindow(launch, id);
    if (group === "who") return whoOf(launch).some((item) => item.id === id);
    if (group === "where") return whereOf(launch).id === id;
    return rocketOf(launch).id === id;
  }).length;
}

function refreshAvailability() {
  const groups = [
    [whoChoices, "who"],
    [whereChoices, "where"],
    [rocketChoices, "rocket"]
  ];
  groups.forEach(([container, group]) => {
    container.querySelectorAll("input").forEach((input) => {
      const count = optionCount(group, input.value);
      const label = input.closest(".choice");
      label.querySelector("small").textContent = String(count);
      const impossible = count === 0 && !input.checked;
      label.classList.toggle("is-impossible", impossible);
      input.disabled = impossible;
    });
  });
  whenChoices.querySelectorAll("[data-when]").forEach((button) => {
    const pressed = button.getAttribute("aria-pressed") === "true";
    const impossible = optionCount("when", button.dataset.when) === 0 && !pressed;
    button.classList.toggle("is-impossible", impossible);
    button.disabled = impossible;
  });
}

function matchesFilter(launch) {
  if (favoritesOnly) {
    if (!hasFavoritePicks()) return false;
    if (!matchesFavoriteDims(launch)) return false;
  }
  return matchesExcept(launch, null);
}

function viewLabel() {
  if (view === "inflight") return "in flight";
  if (view === "past") return "past";
  return "upcoming";
}

function emptyMessage() {
  if (favoritesOnly && !hasFavoritePicks()) {
    return "No favorites yet. Open Favorites to pick companies, rockets, or places.";
  }
  if (favoritesOnly && choiceCount() > 0) return "No favorites match these settings.";
  if (favoritesOnly) return "No favorites in this view.";
  if (choiceCount() > 0) return "Nothing matches these settings.";
  if (view === "inflight") return "Nothing is in flight right now.";
  if (view === "past" && pastError) return "Recent launches are not available right now. Refresh in a minute.";
  if (view === "past") return "No past launches were listed.";
  return "Nothing in this view.";
}

function render() {
  const pool = catalog();
  const shown = sortForView(pool.filter(matchesFilter));
  const narrowed = isNarrowed();
  statusLine.textContent = narrowed ? `${shown.length} of ${pool.length}` : `${pool.length} ${viewLabel()}`;
  savedNote.hidden = !savedList;
  updateSettingsButton();
  syncFavButtons();
  empty.textContent = emptyMessage();
  eyebrow.textContent = view === "inflight" ? "In flight" : view === "past" ? "Most recent" : "Next launch";
  laterTitle.textContent = view === "inflight" ? "Also in flight" : view === "past" ? "Earlier" : "After that";

  if (!shown.length) {
    nextLaunch = null;
    paintFavButton(heroFav, null);
    hero.hidden = true;
    later.hidden = true;
    empty.hidden = false;
    count.hidden = true;
    hideMissionClock();
    return;
  }

  empty.hidden = true;
  if (view === "inflight") {
    listNote.textContent = isPlain()
      ? "Click a flight to see whether it launched and how far along it is."
      : "Click a flight for liftoff, landing, and mission status.";
  } else if (view === "past") {
    listNote.textContent = isPlain()
      ? "Click a launch to see how the mission went."
      : "Click a launch for the mission result.";
  } else {
    listNote.textContent = isPlain()
      ? "Click any launch. The page explains the rocket and what happens after liftoff."
      : "Click any launch for the rocket and the flight.";
  }
  nextLaunch = shown[0];
  hero.hidden = false;
  showNext(nextLaunch);
  const flying = outcomeOf(nextLaunch) === "inflight";
  count.hidden = !((view === "upcoming" && timeIsExact(nextLaunch)) || flying);
  countNote.hidden = !flying;
  if (flying && missionEvents(nextLaunch).length) {
    missionNote.hidden = false;
    paintMission(nextLaunch, missionNow);
  } else {
    hideMissionClock();
    countNote.hidden = !flying;
  }
  showList(shown.slice(1));
  tick();
  requestAnimationFrame(updateMoreButton);
  if (!missionNow.hidden) placeMission(missionNow);
  later.hidden = shown.length < 2;
  list.hidden = shown.length < 2;
}

function fail(message) {
  loading.hidden = true;
  savedNote.hidden = true;
  hero.hidden = true;
  later.hidden = true;
  error.hidden = false;
  error.textContent = message;
  statusLine.textContent = "List unavailable";
  settings.hidden = false;
}

function setAudience(next) {
  audience = next === "technical" ? "technical" : "plain";
  try {
    localStorage.setItem("launch-audience", audience);
  } catch (error) {
    // The page still switches for this visit if storage is blocked.
  }
  document.querySelectorAll("[data-audience]").forEach((button) => {
    const on = button.dataset.audience === audience;
    button.setAttribute("aria-pressed", on ? "true" : "false");
    button.setAttribute("aria-selected", on ? "true" : "false");
  });
  if (launches.length) render();
  if (detail.open && openLaunch) openDetail(openLaunch);
}

function onAudienceClick(event) {
  const button = event.target.closest("[data-audience]");
  if (!button || button.dataset.audience === audience) return;
  setAudience(button.dataset.audience);
}

audienceBar.addEventListener("click", onAudienceClick);
detailAudience.addEventListener("click", onAudienceClick);

setAudience(audience);

let theme = document.documentElement.dataset.theme === "light" ? "light" : "dark";

function setTheme(next) {
  theme = next === "light" ? "light" : "dark";
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem("launch-theme", theme);
  } catch (error) {
    // The page still switches for this visit if storage is blocked.
  }
  themeBar.querySelectorAll("[data-theme-choice]").forEach((button) => {
    const on = button.dataset.themeChoice === theme;
    button.setAttribute("aria-pressed", on ? "true" : "false");
    button.setAttribute("aria-selected", on ? "true" : "false");
  });
}

themeBar.addEventListener("click", (event) => {
  const button = event.target.closest("[data-theme-choice]");
  if (!button || button.dataset.themeChoice === theme) return;
  setTheme(button.dataset.themeChoice);
});

themeBar.addEventListener("keydown", (event) => {
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight" && event.key !== "Home" && event.key !== "End") return;
  const buttons = Array.from(themeBar.querySelectorAll("[data-theme-choice]"));
  if (!buttons.length) return;
  event.preventDefault();
  const next = event.key === "ArrowLeft" || event.key === "Home" ? buttons[0] : buttons[buttons.length - 1];
  setTheme(next.dataset.themeChoice);
  next.focus();
});

setTheme(theme);

readChoice();
readFavorites();
readFavoritePresets();
renderFavoritePresets();
setWhen(choice.when);
syncFavButtons();

settingsOpen.addEventListener("click", () => {
  setSettingsPanelOpen(settingsPanel.hidden);
});

settingsClear.addEventListener("click", () => {
  choice.who.clear();
  choice.where.clear();
  choice.rocket.clear();
  setWhen("all");
  settings.querySelectorAll(".choice input").forEach((input) => {
    input.checked = false;
  });
  refreshAvailability();
  saveChoice();
  render();
});

favoritesOpen.addEventListener("click", () => {
  setFavoritesPanelOpen(favoritesPanel.hidden);
});

favoritesClear.addEventListener("click", () => {
  clearFavoritePicks();
});

favoritesOnlyBtn.addEventListener("click", () => {
  setFavoritesOnly(!favoritesOnly);
});

heroFav.addEventListener("click", (event) => {
  event.preventDefault();
  event.stopPropagation();
  if (!nextLaunch) return;
  toggleFavorite(nextLaunch);
});

detailFav.addEventListener("click", (event) => {
  event.preventDefault();
  event.stopPropagation();
  if (!openLaunch) return;
  toggleFavorite(openLaunch);
});

whenChoices.addEventListener("click", (event) => {
  const button = event.target.closest("[data-when]");
  if (!button || button.dataset.when === choice.when) return;
  setWhen(button.dataset.when);
  refreshAvailability();
  saveChoice();
  render();
});

function watchChoices(container, selected) {
  container.addEventListener("change", () => {
    selected.clear();
    container.querySelectorAll("input:checked").forEach((input) => selected.add(input.value));
    refreshAvailability();
    saveChoice();
    render();
  });
}

function watchFavoriteChoices(container, selected, extraKind) {
  container.addEventListener("change", (event) => {
    const input = event.target.closest("input");
    if (!input) return;
    if (input.checked) selected.add(input.value);
    else selected.delete(input.value);
    if (extraKind) {
      const label = input.closest(".choice");
      rememberFavoriteExtra(extraKind, input.value, (label && label.dataset.label) || "", input.checked);
    }
    saveFavoritesState();
    updateFavoritesButton();
    activePresetId = "";
    renderFavoritePresets();
    applyFavoritesSearch();
    if (favoritesOnly) render();
  });
}

watchChoices(whoChoices, choice.who);
watchChoices(whereChoices, choice.where);
watchChoices(rocketChoices, choice.rocket);
watchFavoriteChoices(favWhoChoices, favoriteDims.who, "who");
watchFavoriteChoices(favWhereChoices, favoriteDims.where, "where");
watchFavoriteChoices(favRocketChoices, favoriteDims.rocket, "rocket");
favMissionChoices.addEventListener("change", (event) => {
  const input = event.target.closest("input");
  if (!input) return;
  if (input.checked) favoriteLaunches.add(input.value);
  else favoriteLaunches.delete(input.value);
  const label = input.closest(".choice");
  rememberFavoriteExtra("missions", input.value, (label && label.dataset.label) || "", input.checked);
  saveFavoritesState();
  updateFavoritesButton();
  activePresetId = "";
  renderFavoritePresets();
  applyFavoritesSearch();
  if (favoritesOnly) render();
});

favoritesSearch.addEventListener("input", () => {
  applyFavoritesSearch();
  scheduleCatalogSearch();
});
settingsSearch.addEventListener("input", applySettingsSearch);

favoritesPresetSave.addEventListener("click", saveCurrentFavoritePreset);
favoritesPresetName.addEventListener("keydown", (event) => {
  if (event.key !== "Enter") return;
  event.preventDefault();
  saveCurrentFavoritePreset();
});
favoritesPresetList.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button || !button.dataset.presetId) return;
  if (button.classList.contains("preset-delete")) deleteFavoritePreset(button.dataset.presetId);
  else switchFavoritePreset(button.dataset.presetId);
});
if (favoritesPresetUndoAction) {
  favoritesPresetUndoAction.addEventListener("click", undoDeletedFavoritePreset);
}

function canScroll(element, deltaY) {
  const overflow = getComputedStyle(element).overflowY;
  if (overflow !== "auto" && overflow !== "scroll" && overflow !== "overlay") return false;
  if (element.scrollHeight <= element.clientHeight + 1) return false;
  if (deltaY < 0) return element.scrollTop > 0;
  return element.scrollTop + element.clientHeight < element.scrollHeight - 1;
}

function trapPanelWheel(panel, root) {
  panel.addEventListener("wheel", (event) => {
    let node = event.target instanceof Element ? event.target : panel;
    while (node && root.contains(node)) {
      if (canScroll(node, event.deltaY)) return;
      node = node.parentElement;
    }
    event.preventDefault();
  }, { passive: false });
}

trapPanelWheel(settingsPanel, settings);
trapPanelWheel(favoritesPanel, favoritesRoot);

document.addEventListener("click", (event) => {
  const target = event.target;
  if (favoritesPresetUndo && favoritesPresetUndo.contains(target)) return;
  const inSettings = settings.contains(target);
  const inFavorites = favoritesRoot.contains(target);
  let closed = false;
  if (!settingsPanel.hidden && !inSettings) {
    closeSettingsPanel();
    closed = true;
  }
  if (!favoritesPanel.hidden && !inFavorites) {
    closeFavoritesPanel();
    closed = true;
  }
  if (closed && !inSettings && !inFavorites) {
    event.preventDefault();
    event.stopPropagation();
  }
}, true);

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  if (!settingsPanel.hidden) closeSettingsPanel();
  if (!favoritesPanel.hidden) closeFavoritesPanel();
});

function applyViewChrome() {
  viewBar.querySelectorAll("[data-view]").forEach((button) => {
    const on = button.dataset.view === view;
    button.setAttribute("aria-pressed", on ? "true" : "false");
  });
  const week = whenChoices.querySelector('[data-when="week"]');
  const month = whenChoices.querySelector('[data-when="month"]');
  if (week) week.textContent = view === "past" ? "Last 7 days" : "Next 7 days";
  if (month) month.textContent = view === "past" ? "Last 30 days" : "Next 30 days";
  if (whenSection) whenSection.hidden = view === "inflight";
}

function setView(next) {
  view = next === "inflight" || next === "past" ? next : "upcoming";
  try {
    localStorage.setItem("launch-view", view);
  } catch (error) {
    // The page still switches for this visit if storage is blocked.
  }
  applyViewChrome();
  if (!launches.length) return;
  buildSettings();
  render();
}

viewBar.addEventListener("click", (event) => {
  const button = event.target.closest("[data-view]");
  if (!button || button.dataset.view === view) return;
  setView(button.dataset.view);
});

applyViewChrome();

const LL_UPCOMING = "https://ll.thespacedevs.com/2.2.0/launch/upcoming/?limit=40&mode=normal";
const LL_PREVIOUS = "https://ll.thespacedevs.com/2.2.0/launch/previous/?limit=30&mode=normal";
// Scheduled shared cache on main — live browsers read this instead of calling Launch Library.
const SHARED_LAUNCHES_URL =
  "https://raw.githubusercontent.com/Tyler-Pieszchala1/pie-inc/main/launches.json";
const LAUNCH_CACHE_KEY = "pie-launch-cache-v3";
const LAUNCH_FRESH_MS = 90 * 1000;
const SHARED_FRESH_MS = 25 * 60 * 1000;
const SHARED_MAX_MS = 3 * 60 * 60 * 1000;
const LAUNCH_CACHE_MS = 30 * 60 * 1000;
const HOT_WINDOW_MS = 20 * 60 * 1000;
// Open Rockets tabs re-read the shared JSON this often while T-20 / in flight.
const HOT_POLL_MS = 60 * 1000;
const REFRESH_DELAYS_MS = [2500, 6000, 15000, 30000, 60000];
let proxyMissing = false;
let sharedMissing = false;
let refreshTimer = 0;
let refreshAttempt = 0;
let hotPollTimer = 0;
let hotPollInFlight = false;

function httpsUrl(value) {
  if (typeof value === "string" && value.startsWith("https://")) return value;
  if (value && typeof value === "object") {
    const nested = value.image_url || value.url;
    if (typeof nested === "string" && nested.startsWith("https://")) return nested;
  }
  return "";
}

function asNumber(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function asCoord(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function asFlag(value) {
  return typeof value === "boolean" ? value : null;
}

function firstLink(items) {
  for (const item of items || []) {
    const url = httpsUrl((item || {}).url);
    if (url) return url;
  }
  return "";
}

function isYoutube(url) {
  const text = String(url || "").toLowerCase();
  return text.includes("youtube.com/") || text.includes("youtu.be/");
}

function videoKind(item) {
  const kind = (item && item.type) || {};
  if (kind && typeof kind === "object") return String(kind.name || "").trim().toLowerCase();
  return String(kind || "").trim().toLowerCase();
}

function pickWebcast(items) {
  let official = "";
  let fallback = "";
  for (const item of items || []) {
    if (!item || typeof item !== "object") continue;
    const url = httpsUrl(item.url);
    if (!url) continue;
    if (!fallback) fallback = url;
    if (!official && videoKind(item) === "official webcast") official = url;
  }
  return official || fallback;
}

function pickYoutube(items) {
  let official = "";
  let fallback = "";
  for (const item of items || []) {
    if (!item || typeof item !== "object") continue;
    const url = httpsUrl(item.url);
    if (!url || !isYoutube(url)) continue;
    if (!fallback) fallback = url;
    if (!official && videoKind(item) === "official webcast") official = url;
  }
  return official || fallback;
}

function nameList(items) {
  const names = [];
  for (const item of items || []) {
    let name = "";
    if (item && typeof item === "object") name = item.name || "";
    else if (typeof item === "string") name = item;
    name = String(name).trim();
    if (name && !names.includes(name)) names.push(name);
  }
  return names;
}

function slimBooster(rocket) {
  const stages = rocket.launcher_stage || [];
  if (!stages.length) return null;
  const stage = stages[0] || {};
  const launcher = stage.launcher || {};
  const landing = stage.landing || {};
  return {
    serial: launcher.serial_number || "",
    flights: asNumber(stage.launcher_flight_number),
    reused: stage.reused != null ? Boolean(stage.reused) : null,
    turnaround: asNumber(stage.turn_around_time_days),
    landing: landing.description || "",
    landingType: (landing.type || {}).name || "",
    landingPlace: (landing.location || {}).name || "",
    landingAttempt: asFlag(landing.attempt),
    landingSuccess: asFlag(landing.success),
  };
}

function slimRocket(cfg) {
  const manufacturer = cfg.manufacturer || {};
  return {
    name: cfg.full_name || cfg.name || "",
    family: cfg.family || "",
    variant: cfg.variant || "",
    description: cfg.description || "",
    length: asNumber(cfg.length),
    diameter: asNumber(cfg.diameter),
    mass: asNumber(cfg.launch_mass),
    leo: asNumber(cfg.leo_capacity),
    gto: asNumber(cfg.gto_capacity),
    thrust: asNumber(cfg.to_thrust),
    reusable: typeof cfg.reusable === "boolean" ? cfg.reusable : null,
    maiden: cfg.maiden_flight || "",
    flights: asNumber(cfg.total_launch_count),
    successes: asNumber(cfg.successful_launches),
    failures: asNumber(cfg.failed_launches),
    manufacturer: manufacturer.name || "",
    info: httpsUrl(cfg.info_url) || httpsUrl(cfg.wiki_url),
  };
}

function slimTimeline(items) {
  const events = [];
  for (const item of items || []) {
    if (!item || typeof item !== "object") continue;
    const kind = item.type || {};
    const relative = item.relative_time || "";
    const name = kind.abbrev || "";
    const detail = item.description || kind.description || "";
    if (!relative || !(name || detail)) continue;
    events.push({ at: relative, name, detail });
  }
  return events;
}

function slimLaunch(launch) {
  const mission = launch.mission || {};
  const pad = launch.pad || {};
  const location = pad.location || {};
  const rocketBlock = launch.rocket || {};
  const rocket = rocketBlock.configuration || {};
  const provider = launch.launch_service_provider || {};
  const status = launch.status || {};
  const orbit = (mission.orbit || {}).name || "";
  let missionType = mission.type || "";
  if (missionType && typeof missionType === "object") missionType = missionType.name || "";
  return {
    id: launch.id || "",
    name: launch.name || "Launch",
    net: launch.net,
    precision: (launch.net_precision || {}).abbrev || "",
    windowStart: launch.window_start || launch.net,
    windowEnd: launch.window_end || "",
    status: status.name || "Schedule not set",
    statusDetail: status.description || "",
    failReason: launch.failreason || "",
    holdReason: launch.holdreason || "",
    live: Boolean(launch.webcast_live),
    provider: provider.name || "",
    agencies: nameList(mission.agencies),
    rocket: rocket.full_name || rocket.name || "",
    rocketFamily: rocket.family || "",
    pad: pad.name || "",
    location: location.name || "",
    latitude: asCoord(pad.latitude),
    longitude: asCoord(pad.longitude),
    mission: mission.name || "",
    missionType: missionType || "",
    description: mission.description || "",
    orbit,
    image: httpsUrl(launch.image),
    watch: pickWebcast(launch.vidURLs),
    youtube: pickYoutube(launch.vidURLs),
    info: firstLink(launch.infoURLs),
    rocketInfo: slimRocket(rocket),
    booster: slimBooster(rocketBlock),
    timeline: slimTimeline(launch.timeline),
  };
}

function readLaunchCache() {
  try {
    const raw = sessionStorage.getItem(LAUNCH_CACHE_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw);
    if (!saved || !Array.isArray(saved.launches) || !saved.at) return null;
    const age = Date.now() - saved.at;
    if (age > LAUNCH_CACHE_MS || age < 0) return null;
    const pastError = Boolean(saved.pastError);
    return {
      launches: saved.launches,
      pastError,
      at: saved.at,
      age,
      // Incomplete past lists must not count as fresh or Past stays near-empty.
      stale: pastError || age >= LAUNCH_FRESH_MS,
    };
  } catch (problem) {
    return null;
  }
}

function writeLaunchCache(payload) {
  try {
    sessionStorage.setItem(
      LAUNCH_CACHE_KEY,
      JSON.stringify({
        at: Date.now(),
        launches: payload.launches || [],
        pastError: Boolean(payload.pastError),
      })
    );
  } catch (problem) {
    // Storage may be blocked; the live fetch still works for this visit.
  }
}

function clearRefreshTimer() {
  if (refreshTimer) {
    window.clearTimeout(refreshTimer);
    refreshTimer = 0;
  }
}

function clearHotPollTimer() {
  if (hotPollTimer) {
    window.clearTimeout(hotPollTimer);
    hotPollTimer = 0;
  }
}

function scheduleHotStatusPoll() {
  clearHotPollTimer();
  if (!hasHotLaunch()) return;
  hotPollTimer = window.setTimeout(async () => {
    hotPollTimer = 0;
    if (hotPollInFlight) {
      scheduleHotStatusPoll();
      return;
    }
    hotPollInFlight = true;
    try {
      // Re-read shared JSON / local API so scrubs and aborts show without a full LL fan-out.
      await load(0, true);
    } finally {
      hotPollInFlight = false;
      scheduleHotStatusPoll();
    }
  }, HOT_POLL_MS);
}

async function fetchLaunchLibraryJson(url) {
  const response = await fetch(url);
  if (response.status === 429) {
    const header = response.headers.get("Retry-After");
    const retryAfter = Number(header);
    const error = new Error("rate limited");
    error.retryAfter = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : 90;
    error.code = 429;
    throw error;
  }
  if (!response.ok) {
    const error = new Error("launch list failed");
    error.code = response.status;
    throw error;
  }
  return response.json();
}

function packLaunchResults(upcoming, past, pastError) {
  const indexByKey = new Map();
  const list = [];
  for (const [group, payload] of [
    ["upcoming", upcoming],
    ["past", past],
  ]) {
    for (const launch of (payload && payload.results) || []) {
      const key = launch.id || `${launch.name}-${launch.net}`;
      if (indexByKey.has(key)) {
        if (group === "past") list[indexByKey.get(key)].group = "past";
        continue;
      }
      const item = slimLaunch(launch);
      item.group = group;
      indexByKey.set(key, list.length);
      list.push(item);
    }
  }
  return { launches: list, pastError: Boolean(pastError), stale: Boolean(pastError) };
}

async function fetchPreviousLaunches() {
  try {
    return await fetchLaunchLibraryJson(LL_PREVIOUS);
  } catch (firstError) {
    // Previous is often colder/slower than upcoming; one retry recovers most misses.
    await new Promise((resolve) => window.setTimeout(resolve, 600));
    return fetchLaunchLibraryJson(LL_PREVIOUS);
  }
}

async function loadLaunchesDirect() {
  const upcomingResult = await Promise.allSettled([
    fetchLaunchLibraryJson(LL_UPCOMING),
    fetchPreviousLaunches(),
  ]);
  const upcoming = upcomingResult[0];
  let past = upcomingResult[1];
  if (upcoming.status !== "fulfilled") throw upcoming.reason;
  if (past.status !== "fulfilled") {
    try {
      past = { status: "fulfilled", value: await fetchPreviousLaunches() };
    } catch (problem) {
      past = { status: "rejected", reason: problem };
    }
  }
  const pastError = past.status !== "fulfilled";
  const data = packLaunchResults(upcoming.value, pastError ? null : past.value, pastError);
  writeLaunchCache(data);
  return data;
}

async function loadLaunchesProxy() {
  const response = await fetch("/api/launches");
  if (response.ok) return { ok: true, data: await response.json() };

  let retryAfter = 45;
  let body = null;
  try {
    body = await response.json();
    if (body && body.retryAfter) retryAfter = Number(body.retryAfter);
  } catch (problem) {
    retryAfter = 45;
  }
  return { ok: false, status: response.status, retryAfter, body };
}

function sharedPayloadFromJson(data) {
  if (!data || !Array.isArray(data.launches) || !data.launches.length) {
    throw new Error("shared launch list empty");
  }
  const at = Number(data.at) || 0;
  const age = at > 0 ? Date.now() - at : SHARED_FRESH_MS;
  if (age < 0 || age > SHARED_MAX_MS) {
    const error = new Error("shared launch list too old");
    error.code = 410;
    throw error;
  }
  const pastError = Boolean(data.pastError);
  const payload = {
    launches: data.launches,
    pastError,
    // A loaded shared list is the current Pie Inc cache. Age alone is not a busy fallback.
    // The scheduled refresh often lands later than 25 minutes, especially later in the day.
    stale: pastError,
  };
  writeLaunchCache(payload);
  return payload;
}

async function fetchSharedLaunches(url) {
  const response = await fetch(url, { cache: "no-cache" });
  if (response.status === 404 || response.status === 405 || response.status === 501) {
    const error = new Error("shared launch list missing");
    error.code = response.status;
    throw error;
  }
  if (!response.ok) {
    const error = new Error("shared launch list failed");
    error.code = response.status;
    throw error;
  }
  return sharedPayloadFromJson(await response.json());
}

async function loadLaunchesShared() {
  // Hosted builds: prefer the GitHub raw mirror so freshness does not wait on Auto-Publish.
  // Local / published snapshot: same-origin launches.json is the first try when the API is present.
  const urls = proxyMissing
    ? [SHARED_LAUNCHES_URL, "/launches.json"]
    : ["/launches.json", SHARED_LAUNCHES_URL];
  let lastError = null;
  for (const url of urls) {
    try {
      return await fetchSharedLaunches(url);
    } catch (problem) {
      lastError = problem;
    }
  }
  throw lastError || new Error("shared launch list unavailable");
}

function applyLaunchData(data, quiet, options) {
  const opts = options || {};
  pastError = Boolean(data.pastError);
  const wasStale = savedList;
  savedList = Boolean(data.stale);
  const incoming = (data.launches || []).filter((launch) => {
    if (!launch.net) return false;
    if (phaseOf(launch) !== "upcoming") return true;
    return new Date(launch.net).getTime() > Date.now() - 60 * 1000;
  });
  markNetMoves(incoming);
  launches = incoming;
  rememberNets(launches);

  if (!launches.length) {
    loading.hidden = true;
    error.hidden = true;
    settings.hidden = false;
    render();
    return;
  }

  loading.hidden = true;
  error.hidden = true;
  settings.hidden = false;
  buildSettings();
  render();
  if (savedList) {
    if (!opts.skipRefresh) scheduleRefresh(wasStale && quiet);
  } else {
    clearRefreshTimer();
  }
  // Near liftoff / in flight: keep checking the shared cache on a short timer.
  scheduleHotStatusPoll();
}

function scheduleRetry(attempt, retryAfter, message) {
  const pause = Math.max(5, Math.min(retryAfter || 45, 180));
  fail(message);
  window.setTimeout(() => load((attempt || 0) + 1), pause * 1000);
}

function paintCachedLaunches(options) {
  const cached = readLaunchCache();
  if (!cached || !cached.launches.length) return false;
  applyLaunchData(
    {
      launches: cached.launches,
      pastError: cached.pastError,
      stale: cached.stale,
    },
    true,
    options
  );
  return true;
}

async function load(attempt, quiet) {
  if (!quiet && !launches.length) {
    statusLine.textContent = "Getting the launch list";
    const cached = readLaunchCache();
    if (cached && cached.launches.length) {
      applyLaunchData(
        {
          launches: cached.launches,
          pastError: cached.pastError,
          // An older session copy is still the saved list. Do not call it busy
          // until the shared cache reload actually fails.
          stale: Boolean(cached.pastError),
        },
        true,
        { skipRefresh: cached.stale }
      );
      // Fresh complete cache: show immediately and skip a network round-trip.
      // If pastError is set, cache is marked stale and we fall through to refetch.
      // A session copy older than 90 seconds is shown, then the shared file is re-read.
      if (!cached.stale) return;
    }
  }

  let proxy = null;
  if (!proxyMissing) {
    try {
      proxy = await loadLaunchesProxy();
    } catch (problem) {
      proxy = null;
      proxyMissing = true;
    }
    if (proxy && (proxy.status === 404 || proxy.status === 405 || proxy.status === 501)) {
      proxyMissing = true;
    }
  }

  if (proxy && proxy.ok) {
    applyLaunchData({ ...proxy.data, stale: false }, quiet);
    return;
  }

  if (proxy && proxy.status === 503) {
    if (quiet && launches.length) {
      savedList = true;
      render();
      scheduleRefresh(true);
      return;
    }
    if ((attempt || 0) < 2) {
      scheduleRetry(
        attempt,
        proxy.retryAfter,
        "Launch Library asked for a short wait. This page will try again on its own."
      );
      return;
    }
    if (launches.length) {
      savedList = true;
      render();
      return;
    }
    fail("The launch list is unavailable right now. Refresh in a minute.");
    return;
  }

  // Hosted static builds have no Python /api/launches — use the shared JSON cache first.
  if (!sharedMissing) {
    try {
      const shared = await loadLaunchesShared();
      applyLaunchData(shared, quiet);
      return;
    } catch (problem) {
      if (problem && (problem.code === 404 || problem.code === 405 || problem.code === 501)) {
        sharedMissing = true;
      }
      if (quiet && launches.length) {
        savedList = true;
        render();
        scheduleRefresh(true);
        return;
      }
    }
  }

  // Launch Library direct fetch is the last-resort backup only.
  try {
    const data = await loadLaunchesDirect();
    applyLaunchData(data, quiet);
  } catch (problem) {
    if (quiet && launches.length) {
      savedList = true;
      render();
      scheduleRefresh(true);
      return;
    }
    if (problem && problem.code === 429 && (attempt || 0) < 2) {
      if (paintCachedLaunches()) {
        savedList = true;
        render();
        scheduleRefresh(true);
        return;
      }
      scheduleRetry(
        attempt,
        problem.retryAfter || 90,
        "Launch Library asked for a short wait. This page will try again on its own."
      );
      return;
    }
    if (paintCachedLaunches()) {
      savedList = true;
      render();
      return;
    }
    fail("The launch list is unavailable right now. Refresh in a minute.");
  }
}

function scheduleRefresh(continueExisting) {
  if (!continueExisting) refreshAttempt = 0;
  if (refreshTimer) return;
  if (refreshAttempt >= REFRESH_DELAYS_MS.length) {
    // Stop the busy banner so the page does not feel stuck on a saved list.
    if (savedList && launches.length) {
      savedList = false;
      render();
    }
    return;
  }
  const delay = REFRESH_DELAYS_MS[refreshAttempt];
  refreshAttempt += 1;
  refreshTimer = window.setTimeout(async () => {
    refreshTimer = 0;
    await load(0, true);
    if (savedList) scheduleRefresh(true);
  }, delay);
}

const brandName = document.querySelector("#brand-name");
const sliceRockets = document.querySelector("#slice-hit");
const sliceGrades = document.querySelector("#slice-grades-hit");
const sliceConverter = document.querySelector("#slice-converter-hit");
const schoolTabBar = document.querySelector("#school-tabs");
const schoolTabs = schoolTabBar ? Array.from(schoolTabBar.querySelectorAll("[data-school-tab]")) : [];
const schoolTabKey = "pie-school-tab";
let roomStarted = false;

function roomTitle(room) {
  if (room === "rockets") return "Launches";
  if (room === "school") return "School";
  if (room === "converter") return "Converter";
  return "Pie Inc.";
}

function currentHash() {
  return (location.hash || "").replace(/^#/, "");
}

function roomFromHash() {
  const hash = currentHash();
  if (hash === "grades" || hash === "study" || hash === "school") return "school";
  return hash === "rockets" || hash === "converter" ? hash : "home";
}

function savedSchoolTab() {
  try {
    return localStorage.getItem(schoolTabKey) === "study" ? "study" : "grades";
  } catch (error) {
    return "grades";
  }
}

function schoolTabFromHash() {
  const hash = currentHash();
  return hash === "grades" || hash === "study" ? hash : savedSchoolTab();
}

function roomUrl(room) {
  if (room === "home") return `${location.pathname}${location.search}`;
  const target = room === "school" ? (document.documentElement.dataset.schoolTab === "study" ? "study" : "grades") : room;
  return `${location.pathname}${location.search}#${target}`;
}

function setSchoolTab(tab, options) {
  const next = tab === "study" ? "study" : "grades";
  document.documentElement.dataset.schoolTab = next;
  schoolTabs.forEach((button) => {
    const on = button.dataset.schoolTab === next;
    button.setAttribute("aria-pressed", String(on));
    button.setAttribute("aria-selected", String(on));
    button.tabIndex = on ? 0 : -1;
  });
  try {
    localStorage.setItem(schoolTabKey, next);
  } catch (error) {}
  if (options && options.replaceUrl && document.documentElement.dataset.room === "school") {
    history.replaceState({ room: "school" }, "", roomUrl("school"));
  }
  document.dispatchEvent(new CustomEvent("pie:school-tab", { detail: { tab: next } }));
}

function showRoom(room, options) {
  const next = room === "rockets" || room === "school" || room === "converter" ? room : "home";
  const fromHistory = Boolean(options && options.fromHistory);
  if (next === "school") setSchoolTab(fromHistory ? schoolTabFromHash() : savedSchoolTab());
  document.documentElement.dataset.room = next;
  brandName.textContent = roomTitle(next);
  document.title = roomTitle(next);
  if (!fromHistory) {
    const state = { room: next };
    if (next === "home") history.replaceState(state, "", roomUrl("home"));
    else history.pushState(state, "", roomUrl(next));
  }
  if (next === "rockets" && !roomStarted) {
    roomStarted = true;
    loadFavoriteCatalog().catch(() => {});
    load();
  } else if (next === "rockets" && !missionNow.hidden) {
    placeMission(missionNow);
  }
  if (next === "home") {
    showSliceNote("");
    const active = document.activeElement;
    if (active === sliceRockets || active === sliceGrades || active === sliceConverter) active.blur();
    const brand = document.querySelector("#brand");
    if (options && options.restoreFocus && brand) brand.focus();
  } else {
    const brand = document.querySelector("#brand");
    if (brand) brand.focus();
  }
}

const homeNote = document.querySelector("#home-note");
const homeTip = document.querySelector("#home-tip");
const homePieWrap = document.querySelector(".home-pie-wrap");
const homeNoteRest = homeNote.textContent;
const rocketsNote = "Launch times, the rocket, and how the flight is going.";
const schoolNote = "Grades, study cards, and what you need on the final.";
const converterNote = "Change a file in this browser, then download it.";
const tipLabels = { rockets: "Rockets", school: "School", converter: "Converter" };
let sliceHint = "";

function placeHomeTip(clientX, clientY) {
  if (!homeTip || !homePieWrap || !sliceHint) return;
  const box = homePieWrap.getBoundingClientRect();
  homeTip.style.left = `${clientX - box.left}px`;
  homeTip.style.top = `${clientY - box.top}px`;
}

function showSliceNote(kind, point) {
  sliceHint = kind || "";
  if (sliceHint === "rockets") homeNote.textContent = rocketsNote;
  else if (sliceHint === "school") homeNote.textContent = schoolNote;
  else if (sliceHint === "converter") homeNote.textContent = converterNote;
  else homeNote.textContent = homeNoteRest;

  if (!homeTip) return;
  if (!sliceHint) {
    homeTip.classList.remove("is-on");
    homeTip.hidden = true;
    homeTip.removeAttribute("data-kind");
    return;
  }
  homeTip.textContent = tipLabels[sliceHint] || tipLabels.rockets;
  homeTip.dataset.kind = sliceHint;
  homeTip.hidden = false;
  homeTip.classList.add("is-on");
  if (point) placeHomeTip(point.clientX, point.clientY);
}

function bindSlice(el, room, kind) {
  el.addEventListener("pointerenter", (event) => showSliceNote(kind, event));
  el.addEventListener("pointermove", (event) => {
    if (sliceHint !== kind) showSliceNote(kind, event);
    else placeHomeTip(event.clientX, event.clientY);
  });
  el.addEventListener("pointerleave", () => showSliceNote(""));
  el.addEventListener("focus", () => {
    const pie = document.querySelector(".pie-svg");
    const box = (pie || el).getBoundingClientRect();
    const point = kind === "school"
      ? { clientX: box.left + box.width * 0.78, clientY: box.top + box.height * 0.48 }
      : kind === "converter"
        ? { clientX: box.left + box.width * 0.68, clientY: box.top + box.height * 0.78 }
        : { clientX: box.left + box.width * 0.68, clientY: box.top + box.height * 0.22 };
    showSliceNote(kind, point);
  });
  el.addEventListener("blur", () => showSliceNote(""));
  el.addEventListener("click", () => showRoom(room));
  el.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    showRoom(room);
  });
}

bindSlice(sliceRockets, "rockets", "rockets");
bindSlice(sliceGrades, "school", "school");
if (sliceConverter) bindSlice(sliceConverter, "converter", "converter");
document.querySelector("#brand").addEventListener("click", () => {
  if (document.documentElement.dataset.room !== "home") showRoom("home", { restoreFocus: true });
});

schoolTabs.forEach((button) => {
  button.addEventListener("click", () => setSchoolTab(button.dataset.schoolTab, { replaceUrl: true }));
});
if (schoolTabBar) {
  schoolTabBar.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight" && event.key !== "Home" && event.key !== "End") return;
    if (!schoolTabs.length) return;
    event.preventDefault();
    const current = schoolTabs.findIndex((button) => button.dataset.schoolTab === document.documentElement.dataset.schoolTab);
    let index = current < 0 ? 0 : current;
    if (event.key === "Home") index = 0;
    else if (event.key === "End") index = schoolTabs.length - 1;
    else if (event.key === "ArrowLeft") index = (index - 1 + schoolTabs.length) % schoolTabs.length;
    else index = (index + 1) % schoolTabs.length;
    const next = schoolTabs[index];
    setSchoolTab(next.dataset.schoolTab, { replaceUrl: true });
    next.focus();
  });
}
const gradesPanel = document.querySelector("#grades");
if (gradesPanel) {
  gradesPanel.setAttribute("role", "tabpanel");
  gradesPanel.setAttribute("aria-labelledby", "school-tab-grades");
}

window.addEventListener("popstate", () => {
  const room = roomFromHash();
  showRoom(room, { fromHistory: true, restoreFocus: true });
  if (room === "school" && currentHash() === "school") history.replaceState({ room }, "", roomUrl(room));
});

const startRoom = roomFromHash();
roomStarted = true;
showRoom(startRoom, { fromHistory: true });
history.replaceState({ room: startRoom }, "", roomUrl(startRoom));
load();
setInterval(tick, 1000);
