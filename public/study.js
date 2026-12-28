(function () {
  const root = document.querySelector("#study-root");
  const panel = document.querySelector("#study");
  if (!root || !panel) return;

  const STORE_KEY = "pie-study-v1";
  const UNDO_KEY = "pie-study-undo-v1";
  const PREFS_KEY = "pie-study-prefs";
  const FILE_FORMAT = "pie-inc-study";
  const FILE_VERSION = 1;
  const MAX = {
    front: 500,
    back: 2000,
    cards: 2000,
    decks: 200,
    total: 2000000,
    pasteChars: 200000,
    pasteLines: 2000,
    fileBytes: 2 * 1024 * 1024,
    deckFileBytes: 25 * 1024 * 1024,
    name: 80,
    label: 40,
  };
  const ROUND_SIZE = 20;
  const UNDO_MAX = 20;
  const UNDO_CHARS = 600000;
  const LONG_ANSWER = 80;
  const TOAST_MS = 8000;
  const MODE_NAMES = { flip: "Flip", type: "Type the answer", mc: "Multiple choice" };
  const FILTER_NAMES = { missed: "Missed only", starred: "Starred only" };
  const MODE_INFO = {
    flip: "See one side, flip to check yourself, then mark Missed or Got it.",
    type: "Type the other side. Small typos, capitals, and accents are forgiven.",
    mc: "Pick the right answer from four choices taken from this deck.",
  };
  const BLOCKED_MESSAGE = "Study cards saved in this browser could not be read. They stay as they are, and this page will not save over them.";
  const FULL_MESSAGE = "Study cards are full. Remove a deck or some cards first.";
  const QUOTA_MESSAGE = "This browser's storage is full, so that change was not saved. Nothing else was changed.";
  const MEDIA_DB = "pie-study-media";
  const MEDIA_STORE = "images";
  const PICTURE = {
    inputBytes: 15 * 1024 * 1024,
    maxSide: 1600,
    outputBytes: 900 * 1024,
    pendingMs: 24 * 60 * 60 * 1000,
  };
  const MEMORY_MESSAGE = "This browser is not letting Pie Inc save, so decks last only until this tab closes.";
  const DIVIDERS = [
    { id: "tab", label: "Tab" },
    { id: "dash", label: "Dash ( - )" },
    { id: "colon", label: "Colon ( : )" },
    { id: "comma", label: "Comma ( , )" },
  ];
  const SAMPLE_DECK = {
    name: "Cell biology basics",
    label: "Bio 101",
    cards: [
      ["Cell", "The smallest unit of life that can carry out all life processes."],
      ["Nucleus", "Holds the cell's DNA and controls what the cell does."],
      ["Mitochondria", "Break down sugar to make energy for the cell."],
      ["Ribosome", "Builds proteins from amino acids."],
      ["Cell membrane", "A thin layer that controls what goes into and out of the cell."],
      ["Chloroplast", "Found in plant cells. Uses sunlight to make sugar."],
      ["Mitosis", "Cell division that makes two identical cells."],
      ["Photosynthesis", "Plants, algae, and some bacteria use light to turn carbon dioxide and water into sugar and oxygen.\n\nIt happens in the chloroplasts, and the sugar stores energy the plant uses later."],
    ],
  };

  let data = { version: 1, decks: [] };
  let blocked = "";
  let storageOff = false;
  let baseline = new Map();
  let deletedDeckIds = new Set();
  let deletedCardIds = new Set();
  let undoHistory = [];
  let prefs = { shuffle: true, start: "term" };

  let view = { name: "library", deckId: null };
  let session = null;
  let newDeckOpen = false;
  let editCardId = null;
  let paste = { open: false, text: "", divider: "auto", custom: "" };
  let cardFilter = "all";
  let editDeckId = null;
  let deckQuery = "";
  let cardQuery = "";
  let addDraft = { frontImage: null, backImage: null };
  let editDraft = { cardId: null, frontImage: null, backImage: null };
  let pendingRender = false;
  let pendingFocus = "";
  let toastTimer = 0;
  let toastEntryId = "";

  function h(tag, props, ...kids) {
    const node = document.createElement(tag);
    if (props) {
      Object.entries(props).forEach(([key, value]) => {
        if (value == null || value === false) return;
        if (key === "class") node.className = value;
        else if (key === "text") node.textContent = value;
        else if (key.startsWith("on") && typeof value === "function") node.addEventListener(key.slice(2), value);
        else if (key === "value" || key === "checked" || key === "disabled" || key === "hidden") node[key] = value;
        else node.setAttribute(key, value === true ? "" : String(value));
      });
    }
    kids.flat().forEach((kid) => {
      if (kid == null || kid === false) return;
      node.append(typeof kid === "string" ? document.createTextNode(kid) : kid);
    });
    return node;
  }

  function uid() {
    if (window.crypto && typeof crypto.randomUUID === "function") return crypto.randomUUID();
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }

  function isObj(value) {
    return Boolean(value) && typeof value === "object" && !Array.isArray(value);
  }

  function clampLevel(value) {
    const n = Math.round(Number(value));
    return Number.isFinite(n) ? Math.min(5, Math.max(1, n)) : 1;
  }

  function plural(n, one, many) {
    return `${n.toLocaleString()} ${n === 1 ? one : many || `${one}s`}`;
  }

  // Picture bytes live in IndexedDB (pie-study-media); a card side keeps only this reference.
  // hash is the SHA-256 of the stored bytes and lets imports spot repeated picture cards.
  function imageRef(raw) {
    if (!isObj(raw) || typeof raw.id !== "string" || !raw.id) return null;
    const ref = { id: raw.id.slice(0, 80) };
    if (typeof raw.type === "string") ref.type = raw.type.slice(0, 40);
    if (typeof raw.alt === "string") ref.alt = raw.alt.slice(0, 300);
    if (Number.isFinite(raw.width)) ref.width = raw.width;
    if (Number.isFinite(raw.height)) ref.height = raw.height;
    if (typeof raw.hash === "string" && /^[0-9a-f]{64}$/.test(raw.hash)) ref.hash = raw.hash;
    return ref;
  }

  function cardImage(card, side) {
    return card[side === "front" ? "frontImage" : "backImage"] || null;
  }

  function setCardImages(card, frontImage, backImage) {
    if (frontImage) card.frontImage = frontImage;
    else delete card.frontImage;
    if (backImage) card.backImage = backImage;
    else delete card.backImage;
  }

  // Pictures
  class PictureError extends Error {}

  let mediaDbPromise = null;
  function mediaDb() {
    if (!mediaDbPromise) {
      mediaDbPromise = new Promise((resolve, reject) => {
        if (!window.indexedDB) {
          reject(new PictureError("This browser can't keep pictures."));
          return;
        }
        const request = indexedDB.open(MEDIA_DB, 1);
        request.onupgradeneeded = () => {
          if (!request.result.objectStoreNames.contains(MEDIA_STORE)) request.result.createObjectStore(MEDIA_STORE, { keyPath: "id" });
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(new PictureError("This browser can't keep pictures."));
        request.onblocked = () => reject(new PictureError("Close other Pie Inc tabs, then try again."));
      });
      mediaDbPromise.catch(() => {
        mediaDbPromise = null;
      });
    }
    return mediaDbPromise;
  }

  async function mediaRun(mode, work) {
    const db = await mediaDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(MEDIA_STORE, mode);
      const store = tx.objectStore(MEDIA_STORE);
      let result;
      Promise.resolve(work(store, (value) => {
        result = value;
      })).catch(reject);
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(tx.error && tx.error.name === "QuotaExceededError" ? new PictureError("This browser's storage is full, so the picture wasn't saved.") : new PictureError("The picture couldn't be saved."));
      tx.onerror = () => {};
    });
  }

  function mediaGet(id) {
    return mediaRun("readonly", (store, done) => {
      const request = store.get(id);
      request.onsuccess = () => done(request.result || null);
    });
  }

  function mediaPut(record) {
    return mediaRun("readwrite", (store) => {
      store.put(record);
    });
  }

  function mediaDelete(ids) {
    if (!ids.length) return Promise.resolve();
    return mediaRun("readwrite", (store) => {
      ids.forEach((id) => store.delete(id));
    });
  }

  function mediaConfirm(ids) {
    if (!ids.length) return Promise.resolve();
    return mediaRun("readwrite", (store) => {
      ids.forEach((id) => {
        const request = store.get(id);
        request.onsuccess = () => {
          if (request.result && request.result.pending) store.put({ ...request.result, pending: false });
        };
      });
    });
  }

  function mediaList() {
    return mediaRun("readonly", (store, done) => {
      const out = [];
      const request = store.openCursor();
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) {
          done(out);
          return;
        }
        out.push({ id: cursor.value.id, created: cursor.value.created || 0, pending: Boolean(cursor.value.pending) });
        cursor.continue();
      };
    });
  }

  function sniffImageType(bytes) {
    const at = (i, list) => list.every((value, j) => bytes[i + j] === value);
    if (at(0, [0xff, 0xd8, 0xff])) return "image/jpeg";
    if (at(0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
    if (at(0, [0x47, 0x49, 0x46, 0x38]) && (bytes[4] === 0x37 || bytes[4] === 0x39) && bytes[5] === 0x61) return "image/gif";
    if (at(0, [0x52, 0x49, 0x46, 0x46]) && at(8, [0x57, 0x45, 0x42, 0x50])) return "image/webp";
    return "";
  }

  function canvasBlob(canvas, type, quality) {
    return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
  }

  // Drawing onto a canvas and encoding again keeps only the pixels, so camera and
  // location metadata never reach storage or a deck file.
  async function preparePicture(blob) {
    if (!blob || !blob.size) throw new PictureError("That picture is empty.");
    if (blob.size > PICTURE.inputBytes) throw new PictureError("That picture is larger than 15 MB. Pick a smaller one.");
    const type = sniffImageType(new Uint8Array(await blob.slice(0, 16).arrayBuffer()));
    if (!type) throw new PictureError("That file isn't a JPEG, PNG, GIF, or WebP picture.");
    let bitmap;
    try {
      bitmap = await createImageBitmap(new Blob([blob], { type }));
    } catch (error) {
      throw new PictureError("That picture couldn't be opened.");
    }
    let scale = Math.min(1, PICTURE.maxSide / Math.max(bitmap.width, bitmap.height));
    let quality = 0.85;
    let out = null;
    let width = 0;
    let height = 0;
    for (let attempt = 0; attempt < 6; attempt += 1) {
      width = Math.max(1, Math.round(bitmap.width * scale));
      height = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(bitmap, 0, 0, width, height);
      out = await canvasBlob(canvas, "image/webp", quality);
      if (!out || out.type !== "image/webp") {
        ctx.globalCompositeOperation = "destination-over";
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, width, height);
        out = await canvasBlob(canvas, "image/jpeg", quality);
      }
      if (out && out.size <= PICTURE.outputBytes) break;
      if (quality > 0.65) quality -= 0.1;
      else scale *= 0.75;
    }
    if (bitmap.close) bitmap.close();
    if (!out || out.size > PICTURE.outputBytes) throw new PictureError("That picture couldn't be made small enough.");
    return { blob: out, type: out.type, width, height };
  }

  async function hashBlob(blob) {
    if (!window.crypto || !crypto.subtle) return "";
    const digest = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
  }

  const mediaUrls = new Map();
  const mediaLoads = new Map();

  async function storePicture(source, knownHash) {
    const ready = await preparePicture(source);
    const id = `pic-${uid()}`;
    const hash = knownHash && /^[0-9a-f]{64}$/.test(knownHash) ? knownHash : await hashBlob(ready.blob);
    await mediaPut({ id, blob: ready.blob, type: ready.type, width: ready.width, height: ready.height, created: Date.now(), pending: true });
    mediaUrls.set(id, URL.createObjectURL(ready.blob));
    const ref = { id, type: ready.type, width: ready.width, height: ready.height };
    if (hash) ref.hash = hash;
    return ref;
  }

  function loadPicture(id) {
    if (mediaUrls.has(id)) return Promise.resolve(mediaUrls.get(id));
    if (!mediaLoads.has(id)) {
      mediaLoads.set(
        id,
        mediaGet(id)
          .catch(() => null)
          .then((record) => {
            const url = record && record.blob ? URL.createObjectURL(record.blob) : null;
            mediaUrls.set(id, url);
            mediaLoads.delete(id);
            document.querySelectorAll(`img[data-media="${CSS.escape(id)}"]`).forEach((img) => showPicture(img, url));
            return url;
          })
      );
    }
    return mediaLoads.get(id);
  }

  function showPicture(img, url) {
    if (url) {
      img.src = url;
      return;
    }
    img.replaceWith(h("span", { class: "study-pic-missing", text: "Picture not saved in this browser" }));
  }

  function pictureAlt(card, side) {
    const ref = cardImage(card, side);
    if (ref && ref.alt) return ref.alt;
    const text = side === "front" ? card.front : card.back;
    return text ? `Picture: ${text.slice(0, 120)}` : `Picture on the ${side === "front" ? "term" : "definition"} side`;
  }

  function pictureEl(ref, alt, extra) {
    const img = h("img", {
      class: `study-pic${extra ? ` ${extra}` : ""}`,
      "data-media": ref.id,
      alt,
      width: ref.width || null,
      height: ref.height || null,
      decoding: "async",
      draggable: "false",
    });
    if (mediaUrls.has(ref.id)) {
      const url = mediaUrls.get(ref.id);
      if (url) img.src = url;
      else return h("span", { class: "study-pic-missing", text: "Picture not saved in this browser" });
    } else {
      loadPicture(ref.id);
    }
    return img;
  }

  function faceNodes(card, side, textClass, picClass) {
    const ref = cardImage(card, side);
    const text = side === "front" ? card.front : card.back;
    return [ref ? pictureEl(ref, pictureAlt(card, side), picClass) : null, text ? h("div", { class: textClass, text }) : null];
  }

  function cardPictureIds(cards, into) {
    cards.forEach((card) => {
      ["frontImage", "backImage"].forEach((key) => {
        if (card[key] && card[key].id) into.add(card[key].id);
      });
    });
    return into;
  }

  let sweepTimer = 0;
  function scheduleSweep() {
    clearTimeout(sweepTimer);
    sweepTimer = window.setTimeout(sweepPictures, 1500);
  }

  // A picture is removed only when no card in any tab and no Undo entry can still show it.
  async function sweepPictures() {
    if (blocked || storageOff) return;
    const keep = new Set();
    data.decks.forEach((deck) => cardPictureIds(deck.cards, keep));
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw != null) {
        const stored = parseSave(raw);
        if (!stored) return;
        stored.decks.forEach((deck) => cardPictureIds(deck.cards, keep));
      }
      const undoRaw = JSON.parse(localStorage.getItem(UNDO_KEY) || "null");
      const entries = undoHistory.concat(isObj(undoRaw) && Array.isArray(undoRaw.entries) ? undoRaw.entries.map(normalizeUndo).filter(Boolean) : []);
      entries.forEach((entry) => {
        if (entry.kind === "deck") cardPictureIds(entry.deck.cards, keep);
        if (entry.kind === "card") cardPictureIds([entry.card], keep);
      });
    } catch (error) {
      return;
    }
    [addDraft.frontImage, addDraft.backImage, editDraft.frontImage, editDraft.backImage].forEach((ref) => ref && keep.add(ref.id));
    let records;
    try {
      records = await mediaList();
    } catch (error) {
      return;
    }
    const now = Date.now();
    const drop = records.filter((rec) => !keep.has(rec.id) && (!rec.pending || now - rec.created > PICTURE.pendingMs)).map((rec) => rec.id);
    if (!drop.length) return;
    try {
      await mediaDelete(drop);
    } catch (error) {
      return;
    }
    drop.forEach((id) => {
      const url = mediaUrls.get(id);
      if (url) URL.revokeObjectURL(url);
      mediaUrls.delete(id);
    });
  }

  function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  }

  function dataUrlToBlob(text) {
    const match = /^data:(image\/(?:jpeg|png|gif|webp));base64,([A-Za-z0-9+/=\s]+)$/.exec(text);
    if (!match) throw new PictureError("Not a picture.");
    const binary = atob(match[2].replace(/\s+/g, ""));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return new Blob([bytes]);
  }

  function normalizeCard(raw, usedIds) {
    let id = typeof raw.id === "string" && raw.id ? raw.id : uid();
    if (usedIds.has(id)) id = uid();
    usedIds.add(id);
    const card = {
      id,
      front: raw.front == null ? "" : String(raw.front),
      back: raw.back == null ? "" : String(raw.back),
      level: clampLevel(raw.level),
    };
    const frontImage = imageRef(raw.frontImage);
    const backImage = imageRef(raw.backImage);
    if (frontImage) card.frontImage = frontImage;
    if (backImage) card.backImage = backImage;
    if (raw.starred === true) card.starred = true;
    return card;
  }

  function normalizeDeck(raw, usedDeckIds) {
    let id = typeof raw.id === "string" && raw.id ? raw.id : uid();
    if (usedDeckIds.has(id)) id = uid();
    usedDeckIds.add(id);
    const usedIds = new Set();
    return {
      id,
      name: String(raw.name ?? "").trim() || "Untitled deck",
      label: raw.label == null ? "" : String(raw.label),
      created: Number.isFinite(raw.created) ? raw.created : Date.now(),
      cards: (Array.isArray(raw.cards) ? raw.cards : []).filter(isObj).map((card) => normalizeCard(card, usedIds)),
    };
  }

  function parseSave(raw) {
    const parsed = JSON.parse(raw);
    if (!isObj(parsed) || parsed.version !== 1 || !Array.isArray(parsed.decks)) return null;
    const used = new Set();
    return { version: 1, decks: parsed.decks.filter(isObj).map((deck) => normalizeDeck(deck, used)) };
  }

  function readStorage(key) {
    try {
      return localStorage.getItem(key);
    } catch (error) {
      storageOff = true;
      return null;
    }
  }

  function loadData() {
    const raw = readStorage(STORE_KEY);
    if (raw == null) return;
    try {
      const saved = parseSave(raw);
      if (saved) {
        data = saved;
        return;
      }
    } catch (error) {
      // Falls through: an unreadable save is left in place.
    }
    blocked = BLOCKED_MESSAGE;
  }

  function deckMeta(deck) {
    return JSON.stringify([deck.name, deck.label]);
  }

  function snapshot(source) {
    const map = new Map();
    source.decks.forEach((deck) => {
      map.set(deck.id, {
        meta: deckMeta(deck),
        cards: new Map(deck.cards.map((card) => [card.id, JSON.stringify(card)])),
      });
    });
    return map;
  }

  function forgetBaseline(deckId, cardId) {
    const next = new Map(baseline);
    if (cardId == null) {
      next.delete(deckId);
    } else if (next.has(deckId)) {
      const entry = next.get(deckId);
      const cards = new Map(entry.cards);
      cards.delete(cardId);
      next.set(deckId, { meta: entry.meta, cards });
    }
    baseline = next;
  }

  function deckChangedHere(deck, base) {
    if (!base || deckMeta(deck) !== base.meta || deck.cards.length !== base.cards.size) return true;
    return deck.cards.some((card) => base.cards.get(card.id) !== JSON.stringify(card));
  }

  function mergeDeck(local, stored, base) {
    if (base && deckMeta(local) === base.meta) {
      local.name = stored.name;
      local.label = stored.label;
    }
    const storedCards = new Map(stored.cards.map((card) => [card.id, card]));
    const cards = [];
    local.cards.forEach((card) => {
      const other = storedCards.get(card.id);
      const seen = base && base.cards.get(card.id);
      const unchanged = seen != null && seen === JSON.stringify(card);
      if (!other) {
        if (!unchanged) cards.push(card);
        return;
      }
      cards.push(unchanged ? other : card);
    });
    const localIds = new Set(local.cards.map((card) => card.id));
    stored.cards.forEach((card) => {
      if (localIds.has(card.id) || deletedCardIds.has(card.id)) return;
      if (base && base.cards.has(card.id)) return;
      cards.push(card);
    });
    local.cards = cards;
    return local;
  }

  function mergeStored(stored) {
    const storedDecks = new Map(stored.decks.map((deck) => [deck.id, deck]));
    const decks = [];
    data.decks.forEach((deck) => {
      const other = storedDecks.get(deck.id);
      const base = baseline.get(deck.id);
      if (!other) {
        if (base && !deckChangedHere(deck, base)) return;
        decks.push(deck);
        return;
      }
      decks.push(mergeDeck(deck, other, base));
    });
    const localIds = new Set(data.decks.map((deck) => deck.id));
    stored.decks.forEach((deck) => {
      if (localIds.has(deck.id) || deletedDeckIds.has(deck.id) || baseline.has(deck.id)) return;
      decks.push(deck);
    });
    data.decks = decks;
  }

  function isQuotaError(error) {
    return Boolean(error) && (error.name === "QuotaExceededError" || error.name === "NS_ERROR_DOM_QUOTA_REACHED" || error.code === 22 || error.code === 1014);
  }

  function persist() {
    if (blocked) return { ok: false, message: blocked };
    if (storageOff) return { ok: true, memoryOnly: true };
    let raw;
    try {
      raw = localStorage.getItem(STORE_KEY);
    } catch (error) {
      storageOff = true;
      return { ok: true, memoryOnly: true };
    }
    if (raw != null) {
      let stored = null;
      try {
        stored = parseSave(raw);
      } catch (error) {
        stored = null;
      }
      if (!stored) {
        blocked = BLOCKED_MESSAGE;
        return { ok: false, message: blocked };
      }
      mergeStored(stored);
    }
    const next = JSON.stringify(data);
    if (next.length > MAX.total) return { ok: false, message: FULL_MESSAGE };
    if (next !== raw) {
      try {
        localStorage.setItem(STORE_KEY, next);
      } catch (error) {
        if (isQuotaError(error)) return { ok: false, message: QUOTA_MESSAGE };
        storageOff = true;
        return { ok: true, memoryOnly: true };
      }
    }
    baseline = snapshot(data);
    return { ok: true };
  }

  // A mutator returns a string to refuse the change with that message.
  function commit(mutate) {
    if (blocked) {
      setNotice(blocked, true);
      return false;
    }
    const before = JSON.stringify(data);
    const keep = { baseline, decks: new Set(deletedDeckIds), cards: new Set(deletedCardIds) };
    const restore = () => {
      data = JSON.parse(before);
      baseline = keep.baseline;
      deletedDeckIds = keep.decks;
      deletedCardIds = keep.cards;
    };
    let result;
    try {
      result = mutate();
    } catch (error) {
      result = "That change could not be made.";
    }
    if (typeof result === "string" || result === false) {
      restore();
      if (typeof result === "string") setNotice(result, true);
      return false;
    }
    const saved = persist();
    if (!saved.ok) {
      restore();
      setNotice(saved.message, true);
      return false;
    }
    if (saved.memoryOnly) setWarning(MEMORY_MESSAGE);
    scheduleSweep();
    return true;
  }

  function syncFromStorage() {
    if (blocked) return;
    const raw = readStorage(STORE_KEY);
    if (raw == null) return;
    let stored = null;
    try {
      stored = parseSave(raw);
    } catch (error) {
      return;
    }
    if (!stored) return;
    mergeStored(stored);
    baseline = snapshot(stored);
    requestRender();
  }

  function loadPrefs() {
    try {
      const saved = JSON.parse(localStorage.getItem(PREFS_KEY) || "null");
      if (isObj(saved)) {
        prefs.shuffle = saved.shuffle !== false;
        prefs.start = saved.start === "definition" ? "definition" : "term";
      }
    } catch (error) {
      // Defaults stay.
    }
  }

  function savePrefs() {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch (error) {
      // Options still apply for this visit.
    }
  }

  function normalizeUndo(raw) {
    if (!isObj(raw) || typeof raw.message !== "string") return null;
    const id = typeof raw.id === "string" && raw.id ? raw.id : uid();
    const index = Math.max(0, Math.round(Number(raw.index) || 0));
    if (raw.kind === "deck" && isObj(raw.deck)) {
      return { id, kind: "deck", message: raw.message, index, deck: normalizeDeck(raw.deck, new Set()) };
    }
    if (raw.kind === "card" && typeof raw.deckId === "string" && isObj(raw.card)) {
      return { id, kind: "card", message: raw.message, index, deckId: raw.deckId, card: normalizeCard(raw.card, new Set()) };
    }
    if (raw.kind === "progress" && typeof raw.deckId === "string" && isObj(raw.levels)) {
      const levels = {};
      Object.entries(raw.levels).forEach(([cardId, level]) => {
        levels[cardId] = clampLevel(level);
      });
      return { id, kind: "progress", message: raw.message, deckId: raw.deckId, levels };
    }
    return null;
  }

  function loadUndo() {
    const memory = undoHistory.filter((entry) => entry.memoryOnly);
    let stored = [];
    try {
      const saved = JSON.parse(readStorage(UNDO_KEY) || "null");
      if (isObj(saved) && saved.version === 1 && Array.isArray(saved.entries)) {
        stored = saved.entries.map(normalizeUndo).filter(Boolean);
      }
    } catch (error) {
      stored = [];
    }
    const ids = new Set(stored.map((entry) => entry.id));
    undoHistory = stored.concat(memory.filter((entry) => !ids.has(entry.id))).slice(-UNDO_MAX);
  }

  function persistUndo() {
    undoHistory = undoHistory.slice(-UNDO_MAX);
    const keep = [];
    let size = 0;
    for (let i = undoHistory.length - 1; i >= 0; i -= 1) {
      const entry = undoHistory[i];
      const { memoryOnly, ...plain } = entry;
      const length = JSON.stringify(plain).length;
      if (size + length > UNDO_CHARS) {
        entry.memoryOnly = true;
        continue;
      }
      entry.memoryOnly = false;
      size += length;
      keep.unshift(plain);
    }
    scheduleSweep();
    try {
      if (!keep.length) localStorage.removeItem(UNDO_KEY);
      else localStorage.setItem(UNDO_KEY, JSON.stringify({ version: 1, entries: keep }));
    } catch (error) {
      undoHistory.forEach((entry) => {
        entry.memoryOnly = true;
      });
    }
  }

  function rememberUndo(entry) {
    const next = { ...entry, id: uid() };
    undoHistory.push(next);
    persistUndo();
    showToast(next);
  }

  function findDeck(id) {
    return data.decks.find((deck) => deck.id === id) || null;
  }

  function findCard(deckId, cardId) {
    const deck = findDeck(deckId);
    return deck ? deck.cards.find((card) => card.id === cardId) || null : null;
  }

  function applyUndo(entryId) {
    const entry = undoHistory.find((item) => item.id === entryId);
    if (!entry) return;
    const ok = commit(() => {
      if (entry.kind === "deck") {
        if (findDeck(entry.deck.id)) return true;
        if (data.decks.length >= MAX.decks) return `You have ${MAX.decks} decks, the most Study cards holds. Remove one first.`;
        data.decks.splice(Math.min(entry.index, data.decks.length), 0, JSON.parse(JSON.stringify(entry.deck)));
        deletedDeckIds.delete(entry.deck.id);
        forgetBaseline(entry.deck.id);
        return true;
      }
      const deck = findDeck(entry.deckId);
      if (!deck) return "That deck is gone, so this can't be undone.";
      if (entry.kind === "card") {
        if (deck.cards.some((card) => card.id === entry.card.id)) return true;
        if (deck.cards.length >= MAX.cards) return "This deck is full. A deck holds up to 2,000 cards.";
        deck.cards.splice(Math.min(entry.index, deck.cards.length), 0, { ...entry.card });
        deletedCardIds.delete(entry.card.id);
        forgetBaseline(deck.id, entry.card.id);
        return true;
      }
      deck.cards.forEach((card) => {
        if (entry.levels[card.id] != null) card.level = entry.levels[card.id];
      });
      return true;
    });
    if (!ok) return;
    undoHistory = undoHistory.filter((item) => item.id !== entryId);
    persistUndo();
    hideToast();
    setNotice(`Undone: ${entry.message}`);
    render();
  }

  function showToast(entry) {
    toastEntryId = entry.id;
    toastText.textContent = entry.message;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(hideToast, TOAST_MS);
  }

  function hideToast() {
    clearTimeout(toastTimer);
    toast.hidden = true;
    toastEntryId = "";
  }

  const warningEl = h("p", { class: "study-warning", role: "alert", hidden: true });
  const noticeEl = h("p", { class: "study-notice", role: "status", "aria-live": "polite", hidden: true });
  const toastText = h("p", { class: "study-toast-msg" });
  const toast = h(
    "div",
    { class: "study-toast", role: "status", "aria-live": "polite", hidden: true },
    toastText,
    h("button", { class: "details", type: "button", text: "Undo", onclick: () => toastEntryId && applyUndo(toastEntryId) })
  );
  panel.insertBefore(warningEl, root);
  panel.insertBefore(noticeEl, root);
  panel.append(toast);

  function setNotice(message, isError) {
    noticeEl.textContent = message || "";
    noticeEl.hidden = !message;
    noticeEl.classList.toggle("is-error", Boolean(isError));
  }

  function setWarning(message) {
    warningEl.textContent = message || "";
    warningEl.hidden = !message;
  }

  function studyVisible() {
    const html = document.documentElement;
    return html.dataset.room === "school" && html.dataset.schoolTab === "study";
  }

  function isEditing() {
    const active = document.activeElement;
    if (!active || !root.contains(active)) return false;
    return active.tagName === "INPUT" || active.tagName === "TEXTAREA" || active.tagName === "SELECT";
  }

  function requestRender() {
    if (view.name === "session" || isEditing() || editCardId || editDeckId) {
      pendingRender = true;
      return;
    }
    render();
  }

  function counts(deck) {
    let learning = 0;
    let known = 0;
    let missed = 0;
    let starred = 0;
    deck.cards.forEach((card) => {
      if (card.level >= 4) known += 1;
      else learning += 1;
      if (card.level === 1) missed += 1;
      if (card.starred) starred += 1;
    });
    return { learning, known, missed, starred };
  }

  function sideText(card, side) {
    const text = side === "front" ? card.front : card.back;
    if (text) return text;
    return card[side === "front" ? "frontImage" : "backImage"] ? "[Picture]" : "";
  }

  function makeCard(front, back, level, frontImage, backImage, starred) {
    const card = { id: uid(), front, back, level: clampLevel(level) };
    setCardImages(card, frontImage, backImage);
    if (starred) card.starred = true;
    return card;
  }

  function makeDeck(name, label, cards) {
    return { id: uid(), name, label, created: Date.now(), cards };
  }

  function uniqueName(name) {
    const names = new Set(data.decks.map((deck) => deck.name.toLowerCase()));
    if (!names.has(name.toLowerCase())) return name;
    let n = 2;
    while (names.has(`${name} (${n})`.toLowerCase())) n += 1;
    return `${name} (${n})`;
  }

  function openDeck(deckId) {
    if (view.deckId !== deckId) {
      cardQuery = "";
      addDraft = { frontImage: null, backImage: null };
    }
    view = { name: "deck", deckId };
    editCardId = null;
    editDeckId = null;
    paste = { open: false, text: "", divider: "auto", custom: "" };
    cardFilter = "all";
    setNotice("");
    render();
    window.scrollTo({ top: 0 });
  }

  function goLibrary(keepScroll) {
    view = { name: "library", deckId: null };
    session = null;
    editCardId = null;
    editDeckId = null;
    setNotice("");
    render();
    if (!keepScroll) window.scrollTo({ top: 0 });
  }

  function createDeck(name, label) {
    const cleanName = name.trim().slice(0, MAX.name) || "Untitled deck";
    const cleanLabel = label.trim().slice(0, MAX.label);
    let made = null;
    const ok = commit(() => {
      if (data.decks.length >= MAX.decks) return `You have ${MAX.decks} decks, the most Study cards holds. Remove one first.`;
      made = makeDeck(uniqueName(cleanName), cleanLabel, []);
      data.decks.unshift(made);
      return true;
    });
    if (!ok) return;
    newDeckOpen = false;
    pendingFocus = "[data-focus='term']";
    openDeck(made.id);
  }

  function addSampleDeck() {
    let made = null;
    const ok = commit(() => {
      if (data.decks.length >= MAX.decks) return `You have ${MAX.decks} decks, the most Study cards holds. Remove one first.`;
      made = makeDeck(uniqueName(SAMPLE_DECK.name), SAMPLE_DECK.label, SAMPLE_DECK.cards.map(([front, back]) => makeCard(front, back, 1)));
      data.decks.unshift(made);
      return true;
    });
    if (ok) openDeck(made.id);
  }

  function saveDeckDetails(deckId, name, label) {
    const deck = findDeck(deckId);
    if (!deck) return false;
    const cleanName = name.trim().slice(0, MAX.name) || "Untitled deck";
    const cleanLabel = label.trim().slice(0, MAX.label);
    if (deck.name === cleanName && deck.label === cleanLabel) return true;
    return commit(() => {
      const target = findDeck(deckId);
      if (!target) return "That deck is gone.";
      target.name = cleanName;
      target.label = cleanLabel;
      return true;
    });
  }

  function cardProblem(front, back, frontImage, backImage) {
    if ((!front && !frontImage) || (!back && !backImage)) return "Add a term and a definition. A picture can stand in for either one.";
    if (front.length > MAX.front) return "A term can be up to 500 characters.";
    if (back.length > MAX.back) return "A definition can be up to 2,000 characters.";
    return "";
  }

  function confirmPictures(refs) {
    const ids = refs.filter(Boolean).map((ref) => ref.id);
    if (ids.length) mediaConfirm(ids).catch(() => {});
  }

  function addCard(deckId, front, back, frontImage, backImage) {
    const problem = cardProblem(front, back, frontImage, backImage);
    if (problem) {
      setNotice(problem, true);
      return false;
    }
    const ok = commit(() => {
      const deck = findDeck(deckId);
      if (!deck) return "That deck is gone.";
      if (deck.cards.length >= MAX.cards) return "This deck is full. A deck holds up to 2,000 cards.";
      deck.cards.push(makeCard(front, back, 1, frontImage, backImage));
      return true;
    });
    if (ok) {
      setNotice("");
      confirmPictures([frontImage, backImage]);
    }
    return ok;
  }

  function saveCardEdit(deckId, cardId, front, back, frontImage, backImage) {
    const problem = cardProblem(front, back, frontImage, backImage);
    if (problem) {
      setNotice(problem, true);
      return false;
    }
    const ok = commit(() => {
      const card = findCard(deckId, cardId);
      if (!card) return "That card is gone.";
      card.front = front;
      card.back = back;
      setCardImages(card, frontImage, backImage);
      return true;
    });
    if (ok) confirmPictures([frontImage, backImage]);
    return ok;
  }

  function toggleStar(deckId, cardId) {
    let starred = false;
    const ok = commit(() => {
      const card = findCard(deckId, cardId);
      if (!card) return "That card is gone.";
      starred = !card.starred;
      if (starred) card.starred = true;
      else delete card.starred;
      return true;
    });
    if (ok) render();
    return ok ? starred : null;
  }

  function removeCard(deckId, cardId) {
    const deck = findDeck(deckId);
    if (!deck) return;
    const index = deck.cards.findIndex((card) => card.id === cardId);
    if (index < 0) return;
    const card = { ...deck.cards[index] };
    const ok = commit(() => {
      const target = findDeck(deckId);
      target.cards = target.cards.filter((item) => item.id !== cardId);
      deletedCardIds.add(cardId);
      return true;
    });
    if (!ok) return;
    if (editCardId === cardId) editCardId = null;
    rememberUndo({ kind: "card", message: `Removed a card from “${deck.name}”`, deckId, card, index });
    render();
  }

  function removeDeck(deckId) {
    const index = data.decks.findIndex((deck) => deck.id === deckId);
    if (index < 0) return;
    const deck = JSON.parse(JSON.stringify(data.decks[index]));
    const ok = commit(() => {
      data.decks = data.decks.filter((item) => item.id !== deckId);
      deletedDeckIds.add(deckId);
      return true;
    });
    if (!ok) return;
    rememberUndo({ kind: "deck", message: `Removed deck “${deck.name}”`, deck, index });
    goLibrary(view.name === "library");
  }

  function resetProgress(deckId) {
    const deck = findDeck(deckId);
    if (!deck || !deck.cards.some((card) => card.level !== 1)) {
      setNotice("Every card in this deck is already at level 1.");
      return;
    }
    const levels = {};
    deck.cards.forEach((card) => {
      levels[card.id] = card.level;
    });
    const ok = commit(() => {
      findDeck(deckId).cards.forEach((card) => {
        card.level = 1;
      });
      return true;
    });
    if (!ok) return;
    rememberUndo({ kind: "progress", message: `Reset progress on “${deck.name}”`, deckId, levels });
    render();
  }

  function unquote(text) {
    const s = text.trim();
    if (s.length >= 2 && s[0] === '"' && s[s.length - 1] === '"') return s.slice(1, -1).replace(/""/g, '"');
    return s;
  }

  function splitLine(line, divider, custom) {
    if (divider === "custom") {
      const i = custom ? line.indexOf(custom) : -1;
      return i < 0 ? null : [line.slice(0, i), line.slice(i + custom.length)];
    }
    if (divider === "tab") {
      const i = line.indexOf("\t");
      return i < 0 ? null : [line.slice(0, i), line.slice(i + 1)];
    }
    if (divider === "dash") {
      const match = /\s+[-–—]\s+/.exec(line);
      return match ? [line.slice(0, match.index), line.slice(match.index + match[0].length)] : null;
    }
    if (divider === "colon") {
      const i = line.indexOf(":");
      return i < 0 ? null : [line.slice(0, i), line.slice(i + 1)];
    }
    if (divider === "comma") {
      const trimmed = line.trimStart();
      if (trimmed.startsWith('"')) {
        let i = 1;
        let first = "";
        while (i < trimmed.length) {
          if (trimmed[i] === '"') {
            if (trimmed[i + 1] === '"') {
              first += '"';
              i += 2;
              continue;
            }
            break;
          }
          first += trimmed[i];
          i += 1;
        }
        if (i >= trimmed.length) return null;
        const rest = trimmed.slice(i + 1);
        const comma = rest.indexOf(",");
        if (comma < 0 || rest.slice(0, comma).trim()) return null;
        return [first, unquote(rest.slice(comma + 1))];
      }
      const i = line.indexOf(",");
      return i < 0 ? null : [line.slice(0, i), unquote(line.slice(i + 1))];
    }
    return null;
  }

  function guessDivider(lines, hint) {
    let best = "tab";
    let bestCount = 0;
    const tally = {};
    DIVIDERS.forEach(({ id }) => {
      tally[id] = lines.reduce((sum, line) => {
        const parts = splitLine(line, id);
        return sum + (parts && parts[0].trim() && parts[1].trim() ? 1 : 0);
      }, 0);
      if (tally[id] > bestCount) {
        best = id;
        bestCount = tally[id];
      }
    });
    if (hint && tally[hint] > 0 && tally[hint] >= bestCount * 0.8) return hint;
    return best;
  }

  function parseList(text, choice, hint, custom) {
    const result = { rows: [], skipped: [], divider: "tab", error: "" };
    if (choice === "custom" && !custom) {
      result.divider = "custom";
      result.error = "Type the divider your list uses, like | or ->.";
      return result;
    }
    if (text.length > MAX.pasteChars) {
      result.error = "That list is too long. Paste up to 200,000 characters at a time.";
      return result;
    }
    const filled = text
      .replace(/\r\n?/g, "\n")
      .split("\n")
      .map((line, i) => ({ line, n: i + 1 }))
      .filter((entry) => entry.line.trim());
    if (filled.length > MAX.pasteLines) {
      result.error = "That list has more than 2,000 lines. Add it in parts.";
      return result;
    }
    const divider = choice && choice !== "auto" ? choice : guessDivider(filled.map((entry) => entry.line), hint);
    result.divider = divider;
    filled.forEach(({ line, n }) => {
      const parts = splitLine(line, divider, custom);
      if (!parts) {
        result.skipped.push(`Line ${n}: no divider, skipped.`);
        return;
      }
      const front = parts[0].trim();
      const back = parts[1].trim();
      if (!front || !back) {
        result.skipped.push(`Line ${n}: missing a term or definition, skipped.`);
        return;
      }
      if (front.length > MAX.front || back.length > MAX.back) {
        result.skipped.push(`Line ${n}: too long (terms up to 500 characters, definitions up to 2,000), skipped.`);
        return;
      }
      result.rows.push({ front, back, level: null });
    });
    return result;
  }

  function dividerLabel(id, custom) {
    if (id === "custom") return `“${custom}”`;
    const found = DIVIDERS.find((entry) => entry.id === id);
    return found ? found.label : "Tab";
  }

  function dividerPicker(state, onChange, includeGuess) {
    const select = h(
      "select",
      { "aria-label": "Divider between term and definition" },
      includeGuess ? h("option", { value: "auto", text: "Guess for me" }) : null,
      DIVIDERS.map((entry) => h("option", { value: entry.id, text: entry.label })),
      h("option", { value: "custom", text: "Custom…" })
    );
    select.value = state.divider;
    const custom = h("input", {
      class: "study-divider-custom",
      type: "text",
      maxlength: 10,
      value: state.custom,
      placeholder: "| or ->",
      autocomplete: "off",
      autocapitalize: "off",
      spellcheck: "false",
      "aria-label": "Custom divider",
      hidden: state.divider !== "custom",
    });
    select.addEventListener("change", () => {
      state.divider = select.value;
      custom.hidden = state.divider !== "custom";
      onChange();
      if (!custom.hidden) custom.focus();
    });
    custom.addEventListener("input", () => {
      state.custom = custom.value;
      onChange();
    });
    const wrap = h("div", { class: "study-field study-field-inline study-divider" }, h("span", { text: "Divider" }), h("div", { class: "study-divider-controls" }, select, custom));
    return { wrap, select, custom };
  }

  function renderPreview(container, parsed, limit) {
    container.replaceChildren();
    if (parsed.error) {
      container.append(h("p", { class: "study-note is-error", text: parsed.error }));
      return;
    }
    if (!parsed.rows.length && !parsed.skipped.length) return;
    const shown = parsed.rows.slice(0, limit);
    if (shown.length) {
      const table = h(
        "table",
        { class: "study-preview" },
        h("thead", null, h("tr", null, h("th", { scope: "col", text: "Term" }), h("th", { scope: "col", text: "Definition" }))),
        h("tbody", null, shown.map((row) => h("tr", null, h("td", { text: row.front }), h("td", { text: row.back }))))
      );
      container.append(h("div", { class: "study-preview-wrap" }, table));
    }
    if (parsed.rows.length > shown.length) {
      container.append(h("p", { class: "study-note", text: `And ${plural(parsed.rows.length - shown.length, "more card")}.` }));
    }
    if (parsed.skipped.length) {
      const items = parsed.skipped.slice(0, 20).map((line) => h("li", { text: line }));
      if (parsed.skipped.length > 20) items.push(h("li", { text: `And ${plural(parsed.skipped.length - 20, "more line")} skipped.` }));
      container.append(h("ul", { class: "study-skipped" }, items));
    }
  }

  function cardKey(card) {
    const pic = (ref) => (ref ? ref.hash || ref.id : "");
    const text = `${card.front.trim().replace(/\s+/g, " ")}\u0000${card.back.trim().replace(/\s+/g, " ")}`;
    return card.frontImage || card.backImage ? `${text}\u0000${pic(card.frontImage)}\u0000${pic(card.backImage)}` : text;
  }

  function addPasted(deckId, rows) {
    if (!rows.length) return false;
    return commit(() => {
      const deck = findDeck(deckId);
      if (!deck) return "That deck is gone.";
      if (deck.cards.length + rows.length > MAX.cards) {
        return `This deck is full. A deck holds up to 2,000 cards, and this list would make ${(deck.cards.length + rows.length).toLocaleString()}.`;
      }
      rows.forEach((row) => deck.cards.push(makeCard(row.front, row.back, 1)));
      return true;
    });
  }

  function readDeckFile(obj) {
    if (!isObj(obj) || obj.format !== FILE_FORMAT || !Array.isArray(obj.decks)) return null;
    let hasProgress = false;
    let skipped = 0;
    const media = isObj(obj.media) ? obj.media : {};
    const pictureIds = new Set();
    const fileRef = (raw) => {
      if (!isObj(raw) || typeof raw.id !== "string" || !isObj(media[raw.id]) || typeof media[raw.id].data !== "string") return null;
      pictureIds.add(raw.id);
      return { id: raw.id, hash: typeof raw.hash === "string" ? raw.hash : "" };
    };
    const decks = obj.decks.filter(isObj).map((raw) => {
      const cards = [];
      (Array.isArray(raw.cards) ? raw.cards : []).forEach((card) => {
        if (!isObj(card)) {
          skipped += 1;
          return;
        }
        const front = typeof card.front === "string" ? card.front.trim() : "";
        const back = typeof card.back === "string" ? card.back.trim() : "";
        const frontImage = fileRef(card.frontImage);
        const backImage = fileRef(card.backImage);
        if (cardProblem(front, back, frontImage, backImage)) {
          skipped += 1;
          return;
        }
        const level = Number.isInteger(card.level) && card.level >= 1 && card.level <= 5 ? card.level : null;
        const starred = card.starred === true;
        if (level != null || starred) hasProgress = true;
        cards.push({ front, back, level, starred, frontImage, backImage });
      });
      return {
        name: String(raw.name ?? "").trim().slice(0, MAX.name) || "Imported deck",
        label: String(raw.label ?? "").trim().slice(0, MAX.label),
        cards,
      };
    });
    return { decks, hasProgress, skipped, media, pictureIds };
  }

  // Pictures in a deck file are checked and re-encoded like a picked file, then stored
  // under new ids. Cards whose only content on a side was a broken picture are dropped.
  async function importPictures(incoming) {
    const mapped = new Map();
    let failed = 0;
    for (const id of incoming.pictureIds) {
      try {
        const entry = incoming.media[id];
        if (entry.data.length > MAX.deckFileBytes * 1.4) throw new PictureError("Too large.");
        const fileHash = incoming.decks.flatMap((deck) => deck.cards).map((card) => [card.frontImage, card.backImage]).flat().find((ref) => ref && ref.id === id);
        mapped.set(id, await storePicture(dataUrlToBlob(entry.data), fileHash && fileHash.hash));
      } catch (error) {
        failed += 1;
      }
    }
    let dropped = 0;
    const decks = incoming.decks.map((deck) => {
      const cards = [];
      deck.cards.forEach((card) => {
        const frontImage = card.frontImage ? mapped.get(card.frontImage.id) || null : null;
        const backImage = card.backImage ? mapped.get(card.backImage.id) || null : null;
        if (cardProblem(card.front, card.back, frontImage, backImage)) {
          dropped += 1;
          return;
        }
        cards.push({ ...card, frontImage, backImage });
      });
      return { ...deck, cards };
    });
    return { decks, failed, dropped, stored: Array.from(mapped.values()) };
  }

  function addIncoming(incoming, target, keepProgress, extra) {
    let message = "";
    let openId = null;
    const ok = commit(() => {
      const levelOf = (card) => (keepProgress && card.level != null ? card.level : 1);
      const starOf = (card) => keepProgress && card.starred === true;
      if (target === "new") {
        if (data.decks.length + incoming.length > MAX.decks) return `That would make more than ${MAX.decks} decks. Remove some first.`;
        const made = [];
        let dupes = 0;
        for (const deck of incoming) {
          const seen = new Set();
          const cards = [];
          deck.cards.forEach((card) => {
            const key = cardKey(card);
            if (seen.has(key)) {
              dupes += 1;
              return;
            }
            seen.add(key);
            cards.push(makeCard(card.front, card.back, levelOf(card), card.frontImage, card.backImage, starOf(card)));
          });
          if (cards.length > MAX.cards) return `“${deck.name}” has more than 2,000 cards, the most a deck holds.`;
          const next = makeDeck(uniqueName(deck.name), deck.label, cards);
          data.decks.unshift(next);
          made.push(next);
        }
        const total = made.reduce((sum, deck) => sum + deck.cards.length, 0);
        message = made.length === 1
          ? `Added “${made[0].name}” with ${plural(total, "card")}.`
          : `Added ${plural(made.length, "deck")} with ${plural(total, "card")}.`;
        if (dupes) message += ` Skipped ${plural(dupes, "repeated card")}.`;
        openId = made.length === 1 ? made[0].id : null;
        return true;
      }
      const deck = findDeck(target);
      if (!deck) return "That deck is gone.";
      const seen = new Set(deck.cards.map((card) => cardKey(card)));
      const toAdd = [];
      let dupes = 0;
      incoming.forEach((source) => {
        source.cards.forEach((card) => {
          const key = cardKey(card);
          if (seen.has(key)) {
            dupes += 1;
            return;
          }
          seen.add(key);
          toAdd.push(makeCard(card.front, card.back, levelOf(card), card.frontImage, card.backImage, starOf(card)));
        });
      });
      if (deck.cards.length + toAdd.length > MAX.cards) return "This deck is full. A deck holds up to 2,000 cards.";
      deck.cards.push(...toAdd);
      message = `Added ${plural(toAdd.length, "card")} to “${deck.name}”.`;
      if (dupes) message += ` Skipped ${plural(dupes, "card")} already there.`;
      openId = deck.id;
      return true;
    });
    if (!ok) return false;
    if (openId) openDeck(openId);
    else goLibrary();
    setNotice(extra ? `${message} ${extra}` : message);
    return true;
  }

  function localDate() {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  }

  function slug(text) {
    return text
      .normalize("NFD")
      .replace(/\p{M}+/gu, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "deck";
  }

  function downloadText(name, text, type) {
    const blob = new Blob([text], { type });
    const url = URL.createObjectURL(blob);
    const link = h("a", { href: url, download: name, class: "visually-hidden" });
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  function deckPictureCount(decks) {
    return decks.reduce((sum, deck) => sum + cardPictureIds(deck.cards, new Set()).size, 0);
  }

  // Pictures travel inside the file as data URLs in a media map keyed by picture id.
  // Without pictures, a side that is only a picture is written as "[Picture]".
  async function deckFile(decks, withProgress, withPictures) {
    const media = {};
    if (withPictures) {
      for (const id of decks.reduce((set, deck) => cardPictureIds(deck.cards, set), new Set())) {
        const record = await mediaGet(id).catch(() => null);
        if (record && record.blob) media[id] = { type: record.type, width: record.width, height: record.height, data: await blobToDataUrl(record.blob) };
      }
    }
    const file = {
      format: FILE_FORMAT,
      version: FILE_VERSION,
      exported: new Date().toISOString(),
      decks: decks.map((deck) => ({
        name: deck.name,
        label: deck.label,
        cards: deck.cards.map((card) => {
          const out = { front: card.front, back: card.back };
          if (withProgress) {
            out.level = card.level;
            if (card.starred) out.starred = true;
          }
          ["front", "back"].forEach((side) => {
            const ref = cardImage(card, side);
            if (ref && media[ref.id]) {
              out[`${side}Image`] = ref.hash ? { id: ref.id, hash: ref.hash } : { id: ref.id };
            } else if (ref && !out[side]) {
              out[side] = "[Picture]";
            }
          });
          return out;
        }),
      })),
    };
    if (Object.keys(media).length) file.media = media;
    return file;
  }

  function flatten(text) {
    return text.replace(/[\t\r\n]+/g, " ").trim();
  }

  // Dialogs
  function dialogShell(id, title) {
    const heading = h("h2", { id: `${id}-title`, text: title });
    const body = h("div", { class: "study-dialog-body" });
    const dialog = h(
      "dialog",
      { class: "study-dialog", id, "aria-labelledby": `${id}-title` },
      h("div", { class: "study-dialog-top" }, heading, h("button", { class: "close", type: "button", text: "Close", onclick: () => dialog.close() })),
      body
    );
    panel.append(dialog);
    return { dialog, heading, body };
  }

  let removeDialog = null;
  function confirmRemoveDeck(deckId) {
    const deck = findDeck(deckId);
    if (!deck) return;
    if (!removeDialog) removeDialog = dialogShell("study-remove-deck", "Remove this deck?");
    const { dialog, body } = removeDialog;
    body.replaceChildren(
      h(
        "p",
        { class: "study-hint" },
        "This removes ",
        h("strong", { text: deck.name }),
        ` and its ${plural(deck.cards.length, "card")}. You can still undo after you confirm, including after the short notice goes away.`
      ),
      h(
        "div",
        { class: "study-actions" },
        h("button", {
          class: "study-danger",
          type: "button",
          text: "Remove deck",
          onclick: () => {
            dialog.close();
            removeDeck(deckId);
          },
        }),
        h("button", { class: "details", type: "button", text: "Cancel", onclick: () => dialog.close() })
      )
    );
    dialog.showModal();
  }

  let downloadDialog = null;
  function openDownload(deckId) {
    const deck = deckId ? findDeck(deckId) : null;
    if (deckId && !deck) return;
    if (!data.decks.length) return;
    if (!downloadDialog) downloadDialog = dialogShell("study-download", "Download");
    const { dialog, heading, body } = downloadDialog;
    heading.textContent = deck ? "Download deck" : "Download decks";
    let format = "json";
    const progress = h("input", { type: "checkbox", checked: true });
    const progressRow = h("label", { class: "study-check" }, progress, h("span", { text: "Include learning levels and stars" }));
    const pictures = h("input", { type: "checkbox", checked: true });
    const picturesText = h("span");
    const picturesRow = h("label", { class: "study-check", hidden: true }, pictures, picturesText);
    const syncPictures = (decks) => {
      const n = deckPictureCount(decks);
      picturesText.textContent = `Include ${plural(n, "picture")} (makes the file bigger)`;
      picturesRow.hidden = !n || format !== "json";
    };
    const jsonNote = "A .json file with the cards and class label, for another device or a friend. Add it back with Add from file.";
    const textNote = "One card per line with a tab between term and definition. Works for pasting into Quizlet or Anki. Line breaks become spaces.";
    const note = h("p", { class: "study-hint" });
    const downloadButton = h("button", { class: "watch", type: "button", text: "Download" });
    const parts = [];
    let picks = [];

    if (deck) {
      note.textContent = jsonNote;
      const formatButtons = [];
      parts.push(
        h(
          "div",
          { class: "study-seg", role: "group", "aria-label": "File type" },
          [
            ["json", "Pie Inc deck file"],
            ["txt", "Plain text"],
          ].map(([id, label]) => {
            const button = h("button", {
              class: "segment",
              type: "button",
              "aria-pressed": String(id === format),
              text: label,
              onclick: () => {
                format = id;
                formatButtons.forEach((other) => other.setAttribute("aria-pressed", String(other === button)));
                progressRow.hidden = format !== "json";
                note.textContent = format === "json" ? jsonNote : textNote;
                syncPictures([deck]);
              },
            });
            formatButtons.push(button);
            return button;
          })
        )
      );
    } else {
      picks = data.decks.map((item) => ({
        id: item.id,
        box: h("input", { type: "checkbox", checked: true, value: item.id }),
      }));
      const sync = () => {
        const count = picks.filter((pick) => pick.box.checked).length;
        note.textContent = count === data.decks.length
          ? `All ${plural(count, "deck")} in one Pie Inc .json file. Add it back with Add from file.`
          : `${plural(count, "deck")} of ${data.decks.length.toLocaleString()} in one Pie Inc .json file.`;
        downloadButton.disabled = !count;
        syncPictures(data.decks.filter((item, i) => picks[i].box.checked));
      };
      picks.forEach((pick) => pick.box.addEventListener("change", sync));
      const setAll = (on) => {
        picks.forEach((pick) => {
          pick.box.checked = on;
        });
        sync();
      };
      parts.push(
        h(
          "div",
          { class: "study-actions" },
          h("button", { class: "details study-small", type: "button", text: "Select all", onclick: () => setAll(true) }),
          h("button", { class: "details study-small", type: "button", text: "Clear", onclick: () => setAll(false) })
        ),
        h(
          "fieldset",
          { class: "study-pick-list" },
          h("legend", { class: "visually-hidden", text: "Decks to download" }),
          data.decks.map((item, i) =>
            h(
              "label",
              { class: "study-check study-pick" },
              picks[i].box,
              h(
                "span",
                null,
                item.name,
                h("small", { text: `${item.label ? `${item.label} · ` : ""}${plural(item.cards.length, "card")}` })
              )
            )
          )
        )
      );
      sync();
    }

    if (deck) syncPictures([deck]);
    downloadButton.addEventListener("click", async () => {
      const date = localDate();
      if (deck && format === "txt") {
        const text = deck.cards.map((card) => `${flatten(sideText(card, "front"))}\t${flatten(sideText(card, "back"))}`).join("\n");
        downloadText(`pie-study-${slug(deck.label || deck.name)}-${date}.txt`, `${text}\n`, "text/plain;charset=utf-8");
      } else {
        const chosen = new Set(picks.filter((pick) => pick.box.checked).map((pick) => pick.id));
        const decks = deck ? [deck] : data.decks.filter((item) => chosen.has(item.id));
        if (!decks.length) return;
        let name = `pie-study-${decks.length}-decks-${date}.json`;
        if (decks.length === 1) name = `pie-study-${slug(decks[0].label || decks[0].name)}-${date}.json`;
        else if (decks.length === data.decks.length) name = `pie-study-all-decks-${date}.json`;
        downloadButton.disabled = true;
        downloadButton.textContent = "Preparing…";
        try {
          const file = await deckFile(decks, progress.checked, !picturesRow.hidden && pictures.checked);
          downloadText(name, JSON.stringify(file, null, 2), "application/json");
        } finally {
          downloadButton.disabled = false;
          downloadButton.textContent = "Download";
        }
      }
      dialog.close();
    });

    body.replaceChildren(
      ...parts,
      note,
      progressRow,
      picturesRow,
      h("div", { class: "study-actions" }, downloadButton, h("button", { class: "details", type: "button", text: "Cancel", onclick: () => dialog.close() }))
    );
    dialog.showModal();
  }

  // Printing
  const PRINT_PER_PAGE = { sides: 8, fold: 4 };
  let printCleanup = null;

  function printTextClass(text, withPicture) {
    const length = text.length + (withPicture ? 30 : 0);
    if (length <= 40) return "is-short";
    if (length <= 120) return "is-mid";
    if (length <= 260) return "is-long";
    return "is-xlong";
  }

  async function printFace(card, side, options) {
    const ref = options.pictures ? cardImage(card, side) : null;
    const text = options.pictures ? (side === "front" ? card.front : card.back) : sideText(card, side);
    const face = h(
      "div",
      { class: `study-print-card${ref && !text ? " is-picture-only" : ""}` },
      h("span", { class: "study-print-side", text: side === "front" ? "Term" : "Definition" }),
      side === "front" && options.stars && card.starred ? h("span", { class: "study-print-star", text: "\u2605 Starred" }) : null
    );
    if (ref) {
      const url = await loadPicture(ref.id);
      if (url) {
        const img = h("img", { class: "study-print-pic", src: url, alt: pictureAlt(card, side), width: ref.width || null, height: ref.height || null });
        face.append(img);
        await img.decode().catch(() => {});
      } else {
        face.append(h("span", { class: "study-print-missing", text: "Picture not saved in this browser" }));
      }
    }
    if (text) face.append(h("div", { class: `study-print-text ${printTextClass(text, Boolean(ref))}`, text }));
    return face;
  }

  // Two-sided sheets put each page of backs in mirrored columns, so a long-edge flip
  // lines every back up behind its front.
  async function buildPrintSheet(deck, cards, options) {
    const sheet = h("div", { class: "study-print", "aria-hidden": "true" });
    const perPage = PRINT_PER_PAGE[options.layout];
    const pages = Math.max(1, Math.ceil(cards.length / perPage));
    const title = deck.label ? `${deck.name} · ${deck.label}` : deck.name;
    const blank = () => h("div", { class: "study-print-card is-blank" });
    for (let p = 0; p < pages; p += 1) {
      const chunk = cards.slice(p * perPage, (p + 1) * perPage);
      const count = pages > 1 ? `, sheet ${p + 1} of ${pages}` : "";
      if (options.layout === "fold") {
        const grid = h("div", { class: "study-print-grid is-fold" });
        for (const card of chunk) {
          grid.append(h("div", { class: "study-print-strip" }, await printFace(card, "front", options), await printFace(card, "back", options)));
        }
        sheet.append(h("section", { class: "study-print-page" }, h("p", { class: "study-print-caption", text: `${title}${count}. Cut out each strip, then fold along the dotted line.` }), grid));
        continue;
      }
      const fronts = h("div", { class: "study-print-grid" });
      const backs = h("div", { class: "study-print-grid" });
      for (let i = 0; i < perPage; i += 2) {
        const left = chunk[i];
        const right = chunk[i + 1];
        if (!left) break;
        fronts.append(await printFace(left, "front", options), right ? await printFace(right, "front", options) : blank());
        backs.append(right ? await printFace(right, "back", options) : blank(), await printFace(left, "back", options));
      }
      sheet.append(
        h("section", { class: "study-print-page" }, h("p", { class: "study-print-caption", text: `${title}: fronts${count}. Cut along the dashed lines.` }), fronts),
        h("section", { class: "study-print-page" }, h("p", { class: "study-print-caption", text: `${title}: backs${count}. Print on the back of the fronts page, flipping on the long edge.` }), backs)
      );
    }
    return sheet;
  }

  function endPrint() {
    if (printCleanup) printCleanup();
  }

  async function printDeck(deck, cards, options) {
    endPrint();
    const sheet = await buildPrintSheet(deck, cards, options);
    const html = document.documentElement;
    const theme = html.dataset.theme;
    const media = window.matchMedia("print");
    const onMedia = (event) => {
      if (!event.matches) endPrint();
    };
    printCleanup = () => {
      printCleanup = null;
      window.removeEventListener("afterprint", endPrint);
      media.removeEventListener("change", onMedia);
      sheet.remove();
      html.classList.remove("study-printing");
      if (html.dataset.theme === "light" && theme !== "light") html.dataset.theme = theme;
    };
    document.body.append(sheet);
    html.classList.add("study-printing");
    html.dataset.theme = "light";
    window.addEventListener("afterprint", endPrint);
    media.addEventListener("change", onMedia);
    window.print();
  }

  let printDialog = null;
  function openPrint(deckId) {
    const deck = findDeck(deckId);
    if (!deck || !deck.cards.length) return;
    if (!printDialog) printDialog = dialogShell("study-print-dialog", "Print cards");
    const { dialog, body } = printDialog;
    const starredCount = deck.cards.filter((card) => card.starred).length;
    const pictureCount = deckPictureCount([deck]);
    const options = { layout: "sides", which: "all", pictures: true, stars: true };
    const seg = (label, items, current, onPick) => {
      const buttons = [];
      return h(
        "div",
        { class: "study-option" },
        h("span", { class: "study-option-label", text: label }),
        h(
          "div",
          { class: "study-seg", role: "group", "aria-label": label },
          items.map(([value, text, disabled]) => {
            const button = h("button", {
              class: "segment",
              type: "button",
              "aria-pressed": String(value === current),
              disabled: Boolean(disabled),
              text,
              onclick: () => {
                buttons.forEach((other) => other.setAttribute("aria-pressed", String(other === button)));
                onPick(value);
              },
            });
            buttons.push(button);
            return button;
          })
        )
      );
    };
    const layoutNote = h("p", { class: "study-hint" });
    const summary = h("p", { class: "study-note" });
    const picturesBox = h("input", { type: "checkbox", checked: true });
    const starsBox = h("input", { type: "checkbox", checked: true });
    const starsRow = h("label", { class: "study-check", hidden: !starredCount }, starsBox, h("span", { text: "Mark starred cards with ★" }));
    const printButton = h("button", { class: "watch", type: "button", text: "Print" });
    const chosen = () => deck.cards.filter((card) => options.which === "all" || card.starred);
    const sync = () => {
      layoutNote.textContent = options.layout === "fold"
        ? "Term and definition side by side, 4 cards to a page. Cut out each strip and fold it in half. Works on any printer."
        : "Fronts on one page and backs on the next, 8 cards to a page. Print double-sided, flipping on the long edge, so each back lands behind its front.";
      const n = chosen().length;
      const pages = Math.ceil(n / PRINT_PER_PAGE[options.layout]) * (options.layout === "fold" ? 1 : 2);
      summary.textContent = `${plural(n, "card")} on ${plural(pages, "page")}.`;
      starsRow.hidden = !starredCount || options.which === "starred";
    };
    printButton.addEventListener("click", async () => {
      const cards = chosen();
      if (!cards.length) return;
      options.pictures = !pictureCount || picturesBox.checked;
      options.stars = starsBox.checked && options.which === "all";
      printButton.disabled = true;
      printButton.textContent = pictureCount && options.pictures ? "Getting pictures ready…" : "Preparing…";
      try {
        const current = findDeck(deck.id);
        if (!current) return;
        dialog.close();
        await printDeck(current, cards.map((card) => current.cards.find((item) => item.id === card.id)).filter(Boolean), options);
      } finally {
        printButton.disabled = false;
        printButton.textContent = "Print";
      }
    });
    const picturesRow = h("label", { class: "study-check", hidden: !pictureCount }, picturesBox, h("span", { text: `Include ${plural(pictureCount, "picture")}` }));
    body.replaceChildren(
      seg("Layout", [["sides", "Two-sided"], ["fold", "Fold in half"]], options.layout, (value) => {
        options.layout = value;
        sync();
      }),
      layoutNote,
      seg("Cards", [["all", `All (${deck.cards.length.toLocaleString()})`], ["starred", `Starred only (${starredCount.toLocaleString()})`, !starredCount]], options.which, (value) => {
        options.which = value;
        sync();
      }),
      starsRow,
      picturesRow,
      h("p", { class: "study-hint", hidden: !pictureCount, text: "Pictures print straight from this browser. Nothing is uploaded." }),
      summary,
      h("div", { class: "study-actions" }, printButton, h("button", { class: "details", type: "button", text: "Cancel", onclick: () => dialog.close() }))
    );
    sync();
    dialog.showModal();
  }

  let importDialog = null;
  function openImport(targetDeckId) {
    if (!importDialog) importDialog = dialogShell("study-import", "Add from file");
    const { dialog, body } = importDialog;
    let incoming = null;
    let textSource = null;
    const dividerState = { divider: "auto", custom: "" };
    const fileInput = h("input", { type: "file", accept: ".json,.txt,.csv,.tsv,application/json,text/plain,text/csv,text/tab-separated-values" });
    const status = h("p", { class: "study-note", role: "status" });
    const guessNote = h("p", { class: "study-note" });
    const picker = dividerPicker(dividerState, () => {
      if (textSource) refreshText();
    }, true);
    const dividerRow = h("div", { class: "study-divider-row", hidden: true }, picker.wrap, guessNote);
    const preview = h("div", { class: "study-preview-area" });
    const targetNew = h("input", { type: "radio", name: "study-import-target", value: "new", checked: true });
    const targetDeck = h("input", { type: "radio", name: "study-import-target", value: "deck" });
    const deckSelect = h(
      "select",
      { "aria-label": "Deck to add to" },
      data.decks.map((deck) => h("option", { value: deck.id, text: deck.name }))
    );
    if (targetDeckId && findDeck(targetDeckId)) {
      deckSelect.value = targetDeckId;
      targetDeck.checked = true;
      targetNew.checked = false;
    }
    deckSelect.addEventListener("change", () => {
      targetDeck.checked = true;
    });
    const keepProgress = h("input", { type: "checkbox" });
    const progressRow = h("label", { class: "study-check", hidden: true }, keepProgress, h("span", { text: "Keep progress and stars from file" }));
    const targetBox = h(
      "fieldset",
      { class: "study-targets", hidden: true },
      h("legend", { class: "visually-hidden", text: "Where to add" }),
      h("label", { class: "study-check" }, targetNew, h("span", { text: "Add as new deck" })),
      data.decks.length
        ? h("label", { class: "study-check" }, targetDeck, h("span", { text: "Add to deck" }), deckSelect)
        : null,
      progressRow
    );
    const addButton = h("button", { class: "watch", type: "button", text: "Add cards", disabled: true });

    const refreshText = () => {
      const parsed = parseList(textSource.text, dividerState.divider, textSource.hint, dividerState.custom);
      guessNote.textContent = parsed.error ? "" : dividerState.divider === "auto" ? `Divider: ${dividerLabel(parsed.divider)} (guessed)` : "";
      incoming = parsed.error ? null : { decks: [{ name: textSource.name, label: "", cards: parsed.rows }], hasProgress: false };
      renderPreview(preview, parsed, 8);
      const count = parsed.rows.length;
      status.textContent = parsed.error ? "" : `${plural(count, "card")} found in ${textSource.fileName}.`;
      addButton.disabled = !count;
      targetBox.hidden = !count;
      progressRow.hidden = true;
    };

    fileInput.addEventListener("change", async () => {
      incoming = null;
      textSource = null;
      dividerState.divider = "auto";
      dividerState.custom = "";
      picker.select.value = "auto";
      picker.custom.value = "";
      picker.custom.hidden = true;
      preview.replaceChildren();
      addButton.disabled = true;
      targetBox.hidden = true;
      dividerRow.hidden = true;
      status.classList.remove("is-error");
      const file = fileInput.files && fileInput.files[0];
      if (!file) {
        status.textContent = "";
        return;
      }
      if (file.size > MAX.deckFileBytes) {
        status.textContent = "That file is larger than 25 MB, the most Study cards reads.";
        status.classList.add("is-error");
        return;
      }
      let text = "";
      try {
        text = await file.text();
      } catch (error) {
        status.textContent = "That file could not be read.";
        status.classList.add("is-error");
        return;
      }
      const lower = file.name.toLowerCase();
      const looksJson = lower.endsWith(".json") || /^\s*\{/.test(text);
      if (!looksJson && file.size > MAX.fileBytes) {
        status.textContent = "That list is larger than 2 MB, the most Study cards reads from a list file.";
        status.classList.add("is-error");
        return;
      }
      if (looksJson) {
        let parsed = null;
        try {
          parsed = readDeckFile(JSON.parse(text));
        } catch (error) {
          parsed = null;
        }
        if (!parsed) {
          status.textContent = "That is not a Pie Inc deck file.";
          status.classList.add("is-error");
          return;
        }
        incoming = parsed;
        const total = parsed.decks.reduce((sum, deck) => sum + deck.cards.length, 0);
        const pics = parsed.pictureIds.size;
        status.textContent = `${plural(parsed.decks.length, "deck")} with ${plural(total, "card")}${pics ? ` and ${plural(pics, "picture")}` : ""}${parsed.skipped ? `. ${plural(parsed.skipped, "card")} without a term and definition will be skipped` : ""}.`;
        const list = h(
          "ul",
          { class: "study-file-decks" },
          parsed.decks.slice(0, 10).map((deck) => h("li", { text: `${deck.name}${deck.label ? ` (${deck.label})` : ""}: ${plural(deck.cards.length, "card")}` }))
        );
        if (parsed.decks.length > 10) list.append(h("li", { text: `And ${plural(parsed.decks.length - 10, "more deck")}.` }));
        preview.append(list);
        const first = parsed.decks.find((deck) => deck.cards.length);
        if (first) {
          const area = h("div");
          const rows = first.cards.map((card) => ({ front: card.front || (card.frontImage ? "[Picture]" : ""), back: card.back || (card.backImage ? "[Picture]" : "") }));
          renderPreview(area, { rows, skipped: [] }, 5);
          preview.append(area);
        }
        targetNew.nextElementSibling.textContent = parsed.decks.length > 1 ? "Add as new decks" : "Add as new deck";
        progressRow.hidden = !parsed.hasProgress;
        keepProgress.checked = false;
        addButton.disabled = !total;
        targetBox.hidden = !total;
        return;
      }
      const hint = lower.endsWith(".csv") ? "comma" : lower.endsWith(".tsv") ? "tab" : "";
      textSource = {
        text,
        hint,
        fileName: file.name,
        name: file.name.replace(/\.[^.]+$/, "").trim().slice(0, MAX.name) || "Imported deck",
      };
      targetNew.nextElementSibling.textContent = "Add as new deck";
      dividerRow.hidden = false;
      refreshText();
    });

    addButton.addEventListener("click", async () => {
      if (!incoming || addButton.disabled) return;
      const target = targetDeck.checked ? deckSelect.value : "new";
      if (!incoming.pictureIds || !incoming.pictureIds.size) {
        if (addIncoming(incoming.decks, target, keepProgress.checked)) dialog.close();
        return;
      }
      const source = incoming;
      addButton.disabled = true;
      status.classList.remove("is-error");
      status.textContent = `Getting ${plural(source.pictureIds.size, "picture")} ready…`;
      const result = await importPictures(source);
      const notes = [];
      if (result.failed) notes.push(`${plural(result.failed, "picture")} couldn't be read and ${result.failed === 1 ? "was" : "were"} left out.`);
      if (result.dropped) notes.push(`${plural(result.dropped, "card")} needed ${result.dropped === 1 ? "that picture" : "those pictures"} and ${result.dropped === 1 ? "was" : "were"} skipped.`);
      const added = addIncoming(result.decks, target, keepProgress.checked, notes.join(" "));
      const used = new Set();
      data.decks.forEach((deck) => cardPictureIds(deck.cards, used));
      const keep = result.stored.filter((ref) => used.has(ref.id));
      const unused = result.stored.filter((ref) => !used.has(ref.id)).map((ref) => ref.id);
      confirmPictures(keep);
      mediaDelete(unused).catch(() => {});
      if (added) dialog.close();
      else {
        addButton.disabled = false;
        status.textContent = "";
      }
    });

    body.replaceChildren(
      h("p", { class: "study-hint", text: "Pick a Pie Inc deck file (up to 25 MB, pictures included), or a .txt, .csv, or .tsv list with one card per line (up to 2 MB). The file stays in this browser. Cards are only added, never replaced." }),
      h("label", { class: "study-field" }, h("span", { text: "File" }), fileInput),
      status,
      dividerRow,
      preview,
      targetBox,
      h("div", { class: "study-actions" }, addButton, h("button", { class: "details", type: "button", text: "Cancel", onclick: () => dialog.close() }))
    );
    dialog.showModal();
  }

  // Views
  function undoButton() {
    const last = undoHistory[undoHistory.length - 1];
    return h("button", {
      class: "details",
      type: "button",
      text: "Undo",
      disabled: !last,
      "aria-label": last ? `Undo: ${last.message}` : "Nothing to undo",
      title: last ? last.message : null,
      onclick: () => last && applyUndo(last.id),
    });
  }

  function foldSearch(text) {
    return String(text).normalize("NFD").replace(/\p{M}+/gu, "").toLowerCase().trim();
  }

  function searchBox(id, label, value, onInput) {
    const input = h("input", {
      id,
      class: "study-search",
      type: "search",
      value,
      maxlength: 100,
      autocomplete: "off",
      spellcheck: "false",
      placeholder: label,
      "aria-label": label,
    });
    input.addEventListener("input", () => onInput(input.value));
    input.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && input.value) {
        event.preventDefault();
        event.stopPropagation();
        input.value = "";
        onInput("");
      }
    });
    return h("div", { class: "study-search-row" }, input);
  }

  function deckEditForm(deck, afterSave) {
    const name = h("input", { id: "study-edit-name", type: "text", maxlength: MAX.name, autocomplete: "off", value: deck.name, placeholder: "e.g. Planets" });
    const label = h("input", { type: "text", maxlength: MAX.label, autocomplete: "off", value: deck.label, placeholder: "e.g. Astronomy 101" });
    const cancel = () => {
      editDeckId = null;
      pendingFocus = `[data-edit-deck="${CSS.escape(deck.id)}"]`;
      render();
    };
    return h(
      "form",
      {
        class: "study-deck-edit",
        "aria-label": `Edit details for ${deck.name}`,
        onsubmit: (event) => {
          event.preventDefault();
          if (!saveDeckDetails(deck.id, name.value, label.value)) return;
          editDeckId = null;
          pendingFocus = `[data-edit-deck="${CSS.escape(deck.id)}"]`;
          if (afterSave) afterSave();
          render();
        },
        onkeydown: (event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            cancel();
          }
        },
      },
      h(
        "div",
        { class: "study-row" },
        h("label", { class: "study-field" }, h("span", { text: "Deck name" }), name),
        h("label", { class: "study-field" }, h("span", { text: "Class (optional)" }), label)
      ),
      h(
        "div",
        { class: "study-actions" },
        h("button", { class: "watch", type: "submit", text: "Save" }),
        h("button", { class: "details", type: "button", text: "Cancel", onclick: cancel })
      )
    );
  }

  function renderLibrary() {
    const head = h(
      "div",
      { class: "study-head" },
      h("div", null, h("p", { class: "eyebrow", text: "Study cards" }), h("h1", { text: "Study your cards." })),
      h(
        "div",
        { class: "study-head-actions" },
        h("button", {
          class: "details",
          type: "button",
          text: "New deck",
          onclick: () => {
            newDeckOpen = true;
            pendingFocus = "#study-new-name";
            render();
          },
        }),
        h("button", { class: "details", type: "button", text: "Add from file", onclick: () => openImport(null) }),
        data.decks.length ? h("button", { class: "details", type: "button", text: "Download all", onclick: () => openDownload(null) }) : null,
        undoButton()
      )
    );
    const lead = h("p", {
      class: "study-lead",
      text: "Make a deck, add cards or paste a list, then flip or quiz yourself. Cards you miss come back more often. Decks stay in this browser.",
    });
    const wrap = h("div", { class: "study-view" }, head, lead);

    if (newDeckOpen) {
      const name = h("input", { id: "study-new-name", type: "text", maxlength: MAX.name, autocomplete: "off", placeholder: "e.g. Planets" });
      const label = h("input", { type: "text", maxlength: MAX.label, autocomplete: "off", placeholder: "e.g. Astronomy 101" });
      const form = h(
        "form",
        {
          class: "study-panel study-new-deck",
          onsubmit: (event) => {
            event.preventDefault();
            createDeck(name.value, label.value);
          },
        },
        h("h2", { text: "New deck" }),
        h(
          "div",
          { class: "study-row" },
          h("label", { class: "study-field" }, h("span", { text: "Deck name" }), name),
          h("label", { class: "study-field" }, h("span", { text: "Class (optional)" }), label)
        ),
        h(
          "div",
          { class: "study-actions" },
          h("button", { class: "watch", type: "submit", text: "Create deck" }),
          h("button", {
            class: "details",
            type: "button",
            text: "Cancel",
            onclick: () => {
              newDeckOpen = false;
              render();
            },
          })
        )
      );
      wrap.append(form);
    }

    if (!data.decks.length) {
      wrap.append(
        h(
          "section",
          { class: "study-empty" },
          h("h2", { text: "No decks yet" }),
          h("p", { text: "Make a deck and add cards, paste a list, or add a deck file. Nothing is saved until you do." }),
          h(
            "div",
            { class: "study-actions" },
            newDeckOpen
              ? null
              : h("button", {
                  class: "watch",
                  type: "button",
                  text: "New deck",
                  onclick: () => {
                    newDeckOpen = true;
                    pendingFocus = "#study-new-name";
                    render();
                  },
                }),
            h("button", { class: "details", type: "button", text: "Try a sample deck", onclick: addSampleDeck })
          )
        )
      );
      return wrap;
    }

    const title = h("h2", { class: "study-section-title" });
    const noMatch = h("p", { class: "study-note", text: "No decks match that search." });
    const rows = data.decks.map((deck) => {
      const c = counts(deck);
      const item = h("li", { class: "study-deck-item" });
      if (deck.id === editDeckId) {
        item.classList.add("is-editing");
        item.append(deckEditForm(deck));
      } else {
        item.append(
          h(
            "button",
            { class: "study-deck-row", type: "button", onclick: () => openDeck(deck.id) },
            h("span", { class: "study-deck-name", text: deck.name }),
            deck.label ? h("span", { class: "study-label", text: deck.label }) : null,
            h("span", {
              class: "study-deck-meta",
              text: deck.cards.length ? `${plural(deck.cards.length, "card")} · ${c.learning.toLocaleString()} learning · ${c.known.toLocaleString()} know it` : "No cards yet",
            })
          ),
          h(
            "div",
            { class: "study-deck-tools" },
            h("button", {
              class: "study-link",
              type: "button",
              text: "Edit",
              "data-edit-deck": deck.id,
              "aria-label": `Edit details for ${deck.name}`,
              onclick: () => {
                editDeckId = deck.id;
                pendingFocus = "#study-edit-name";
                render();
              },
            }),
            h("button", {
              class: "study-link study-link-remove",
              type: "button",
              text: "Delete",
              "aria-label": `Delete deck ${deck.name}`,
              onclick: () => confirmRemoveDeck(deck.id),
            })
          )
        );
      }
      return { item, deck, text: foldSearch(`${deck.name}\n${deck.label}`) };
    });
    const list = h("ul", { class: "study-deck-list" }, rows.map((row) => row.item));
    const applyFilter = () => {
      const q = foldSearch(deckQuery);
      let shown = 0;
      rows.forEach((row) => {
        const match = !q || row.deck.id === editDeckId || row.text.includes(q);
        row.item.hidden = !match;
        if (match) shown += 1;
      });
      title.textContent = q ? `Decks (${shown.toLocaleString()} of ${data.decks.length.toLocaleString()})` : `Decks (${data.decks.length.toLocaleString()})`;
      noMatch.hidden = shown > 0;
    };
    applyFilter();
    wrap.append(
      h(
        "section",
        { class: "study-decks", "aria-label": "Decks" },
        title,
        searchBox("study-deck-search", "Search decks by name or class", deckQuery, (value) => {
          deckQuery = value;
          applyFilter();
        }),
        noMatch,
        list
      )
    );
    return wrap;
  }

  function segmentGroup(label, options, current, onPick) {
    return h(
      "div",
      { class: "study-option" },
      h("span", { class: "study-option-label", text: label }),
      h(
        "div",
        { class: "study-seg", role: "group", "aria-label": label },
        options.map(([value, text, disabled]) =>
          h("button", {
            class: "segment",
            type: "button",
            "aria-pressed": String(value === current),
            disabled: Boolean(disabled),
            text,
            onclick: () => onPick(value),
          })
        )
      )
    );
  }

  function renderDeck() {
    const deck = findDeck(view.deckId);
    const c = counts(deck);
    const wrap = h("div", { class: "study-view" });

    wrap.append(
      h(
        "div",
        { class: "study-deck-top" },
        h("button", { class: "study-back", type: "button", text: "← All decks", onclick: goLibrary }),
        h("div", { class: "study-head-actions" }, undoButton())
      )
    );

    const editing = editDeckId === deck.id;
    wrap.append(
      h(
        "div",
        { class: "study-deck-head" },
        h("p", { class: "eyebrow", text: "Deck" }),
        editing
          ? deckEditForm(deck)
          : h(
              "div",
              { class: "study-deck-name-row" },
              h("h1", { class: "study-deck-title", text: deck.name }),
              deck.label ? h("span", { class: "study-label", text: deck.label }) : null,
              h("button", {
                class: "study-link",
                type: "button",
                text: "Edit details",
                "data-edit-deck": deck.id,
                "aria-label": "Edit deck name and class",
                onclick: () => {
                  editDeckId = deck.id;
                  pendingFocus = "#study-edit-name";
                  render();
                },
              })
            ),
        h(
          "p",
          { class: "study-deck-counts" },
          h("span", null, h("strong", { text: deck.cards.length.toLocaleString() }), " cards"),
          h("span", null, h("strong", { text: c.learning.toLocaleString() }), " learning"),
          h("span", null, h("strong", { text: c.known.toLocaleString() }), " know it")
        )
      )
    );

    const pool = cardFilter === "missed" ? c.missed : cardFilter === "starred" ? c.starred : deck.cards.length;
    const idleText = `Point at a mode to see how it works, then click to start. Rounds have up to ${ROUND_SIZE} cards.`;
    const modeDesc = h("p", { class: "study-mode-desc", "aria-hidden": "true", text: idleText });
    const modeButtons = [];
    const describe = (button) => {
      modeDesc.textContent = button ? button.dataset.desc : idleText;
      modeDesc.classList.toggle("is-off", Boolean(button && button.getAttribute("aria-disabled") === "true"));
    };
    const startButton = (mode) => {
      let blocker = "";
      if (!deck.cards.length) blocker = "Add a card first.";
      else if (!pool) blocker = cardFilter === "starred" ? "No starred cards yet." : "No missed cards right now.";
      else if (mode === "mc" && deck.cards.length < 4) blocker = `Needs at least 4 cards. This deck has ${plural(deck.cards.length, "card")}.`;
      const desc = blocker ? `${MODE_INFO[mode]} ${blocker}` : MODE_INFO[mode];
      const descId = `study-mode-desc-${mode}`;
      const button = h(
        "button",
        {
          class: "study-mode",
          type: "button",
          "data-mode": mode,
          "data-desc": desc,
          "aria-label": MODE_NAMES[mode],
          "aria-describedby": descId,
          "aria-disabled": blocker ? "true" : null,
          onclick: () => {
            if (blocker) {
              describe(button);
              return;
            }
            startRound(deck.id, mode, { filter: cardFilter });
          },
          onmouseenter: () => describe(button),
          onmouseleave: () => describe(modeButtons.find((other) => other === document.activeElement && other.matches(":focus-visible")) || null),
          onfocus: () => describe(button),
          onblur: () => describe(null),
        },
        h("span", { class: "study-mode-name", text: MODE_NAMES[mode] }),
        h("span", { class: "study-mode-sub", id: descId, text: desc })
      );
      modeButtons.push(button);
      return button;
    };
    const studyNotes = [];
    if (!deck.cards.length) studyNotes.push("Add a card to start studying.");
    else if (cardFilter === "missed" && !c.missed) studyNotes.push("No missed cards right now. Missed cards are the ones at level 1.");
    else if (cardFilter === "starred" && !c.starred) studyNotes.push("No starred cards yet. Star a card in the list below or during a round.");
    wrap.append(
      h(
        "section",
        { class: "study-panel", "aria-labelledby": "study-go-title" },
        h("h2", { id: "study-go-title", text: "Study" }),
        h(
          "div",
          { class: "study-options" },
          segmentGroup(
            "Cards",
            [
              ["all", "All"],
              ["missed", `Missed only (${c.missed.toLocaleString()})`],
              ["starred", `Starred only (${c.starred.toLocaleString()})`],
            ],
            cardFilter,
            (value) => {
              cardFilter = value;
              render();
            }
          ),
          segmentGroup(
            "Start with",
            [
              ["term", "Term"],
              ["definition", "Definition"],
            ],
            prefs.start,
            (value) => {
              prefs.start = value;
              savePrefs();
              render();
            }
          ),
          segmentGroup(
            "Order",
            [
              ["shuffle", "Shuffle"],
              ["deck", "Deck order"],
            ],
            prefs.shuffle ? "shuffle" : "deck",
            (value) => {
              prefs.shuffle = value === "shuffle";
              savePrefs();
              render();
            }
          )
        ),
        h("div", { class: "study-modes", role: "group", "aria-label": "Start a round" }, startButton("flip"), startButton("type"), startButton("mc")),
        modeDesc,
        studyNotes.map((text) => h("p", { class: "study-note", text }))
      )
    );

    wrap.append(renderAddCards(deck));
    wrap.append(renderCardList(deck));

    wrap.append(
      h(
        "section",
        { class: "study-panel study-deck-actions", "aria-label": "Deck actions" },
        h(
          "div",
          { class: "study-actions" },
          h("button", { class: "details", type: "button", text: "Download deck", disabled: !deck.cards.length, onclick: () => openDownload(deck.id) }),
          h("button", { class: "details", type: "button", text: "Print cards", disabled: !deck.cards.length, onclick: () => openPrint(deck.id) }),
          h("button", { class: "details", type: "button", text: "Add from file", onclick: () => openImport(deck.id) }),
          h("button", { class: "details", type: "button", text: "Reset progress", disabled: !deck.cards.length, onclick: () => resetProgress(deck.id) }),
          h("button", { class: "study-danger", type: "button", text: "Remove deck", onclick: () => confirmRemoveDeck(deck.id) })
        )
      )
    );
    return wrap;
  }

  function pictureControl(side, ref, onChange) {
    const label = side === "front" ? "term" : "definition";
    const wrap = h("div", { class: "study-pic-control", "data-pic-side": side });
    const input = h("input", {
      type: "file",
      accept: "image/jpeg,image/png,image/gif,image/webp",
      class: "visually-hidden",
      tabindex: "-1",
      "aria-hidden": "true",
    });
    const status = h("p", { class: "study-note", role: "status" });
    let current = ref;
    const draw = () => {
      const main = current
        ? h(
            "div",
            { class: "study-pic-preview" },
            pictureEl(current, `Picture for the ${label}`, "is-thumb"),
            h("button", {
              class: "study-link study-link-remove",
              type: "button",
              text: "Remove picture",
              "aria-label": `Remove the picture from the ${label}`,
              onclick: () => {
                current = null;
                onChange(null);
                draw();
              },
            })
          )
        : h("button", { class: "details study-small study-pic-add", type: "button", text: "Add picture", "aria-label": `Add a picture to the ${label}`, onclick: () => input.click() });
      wrap.replaceChildren(main, input, status);
    };
    input.addEventListener("change", async () => {
      const file = input.files && input.files[0];
      input.value = "";
      if (!file) return;
      status.classList.remove("is-error");
      status.textContent = "Getting the picture ready…";
      try {
        current = await storePicture(file);
        onChange(current);
        status.textContent = "";
        draw();
      } catch (error) {
        status.textContent = error instanceof PictureError ? error.message : "That picture couldn't be added.";
        status.classList.add("is-error");
      }
    });
    draw();
    return wrap;
  }

  function starButton(deck, card, inRound) {
    const on = Boolean(card.starred);
    const what = sideText(card, "front").slice(0, 40);
    return h(
      "button",
      {
        class: inRound ? `details study-star${on ? " is-on" : ""}` : `study-link study-star${on ? " is-on" : ""}`,
        type: "button",
        "data-star": card.id,
        "aria-pressed": on ? "true" : "false",
        "aria-label": inRound ? "Star this card" : `Star card ${what}`,
        title: on ? "Starred. Click to unstar." : "Star this card",
        onclick: () => {
          pendingFocus = inRound ? ".study-session-head .study-star" : `[data-star="${card.id}"]`;
          toggleStar(deck.id, card.id);
        },
      },
      h("span", { class: "study-star-icon", "aria-hidden": "true", text: on ? "\u2605" : "\u2606" }),
      inRound ? h("span", { text: on ? "Starred" : "Star" }) : null
    );
  }

  function renderAddCards(deck) {
    const front = h("textarea", { "data-focus": "term", rows: 3, maxlength: MAX.front, placeholder: "e.g. Jupiter", autocapitalize: "sentences" });
    const back = h("textarea", { rows: 3, maxlength: MAX.back, placeholder: "e.g. The largest planet in our solar system", autocapitalize: "sentences" });
    const submit = () => {
      if (addCard(deck.id, front.value.trim(), back.value.trim(), addDraft.frontImage, addDraft.backImage)) {
        addDraft = { frontImage: null, backImage: null };
        pendingFocus = "[data-focus='term']";
        render();
      }
    };
    front.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
        event.preventDefault();
        back.focus();
      }
    });
    back.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
        event.preventDefault();
        submit();
      }
    });

    const section = h(
      "section",
      { class: "study-panel", "aria-labelledby": "study-add-title" },
      h(
        "div",
        { class: "study-panel-head" },
        h("h2", { id: "study-add-title", text: "Add cards" }),
        h("button", {
          class: "details",
          type: "button",
          text: paste.open ? "Close paste" : "Paste a list",
          "aria-expanded": String(paste.open),
          onclick: () => {
            paste.open = !paste.open;
            pendingFocus = paste.open ? "#study-paste-text" : "";
            render();
          },
        })
      ),
      h(
        "div",
        { class: "study-row" },
        h(
          "div",
          { class: "study-side" },
          h("label", { class: "study-field" }, h("span", { text: "Term" }), front),
          pictureControl("front", addDraft.frontImage, (ref) => {
            addDraft.frontImage = ref;
          })
        ),
        h(
          "div",
          { class: "study-side" },
          h("label", { class: "study-field" }, h("span", { text: "Definition" }), back),
          pictureControl("back", addDraft.backImage, (ref) => {
            addDraft.backImage = ref;
          })
        )
      ),
      h("div", { class: "study-actions" }, h("button", { class: "watch", type: "button", text: "Add card", onclick: submit })),
      h("p", { class: "study-hint", text: "Enter in Definition adds the card. Shift+Enter starts a new line. Pictures stay in this browser and are shrunk to save space." })
    );
    if (paste.open) section.append(renderPaste(deck));
    return section;
  }

  function renderPaste(deck) {
    const area = h("textarea", {
      id: "study-paste-text",
      rows: 7,
      value: paste.text,
      placeholder: "Capital of Japan - Tokyo\nLargest Ocean - Pacific Ocean",
      spellcheck: "false",
    });
    const guess = h("p", { class: "study-note" });
    const preview = h("div", { class: "study-preview-area" });
    const add = h("button", { class: "watch", type: "button", text: "Add cards", disabled: true });
    let parsed = null;
    const update = () => {
      parsed = paste.text.trim() ? parseList(paste.text, paste.divider, "", paste.custom) : null;
      if (!parsed) {
        preview.replaceChildren();
        guess.textContent = "";
        add.disabled = true;
        add.textContent = "Add cards";
        return;
      }
      guess.textContent = parsed.error ? "" : paste.divider === "auto" ? `Divider: ${dividerLabel(parsed.divider)} (guessed)` : `Divider: ${dividerLabel(parsed.divider, paste.custom)}`;
      renderPreview(preview, parsed, 50);
      const n = parsed.error ? 0 : parsed.rows.length;
      add.disabled = !n;
      add.textContent = n ? `Add ${plural(n, "card")}` : "Add cards";
    };
    area.addEventListener("input", () => {
      paste.text = area.value;
      update();
    });
    const picker = dividerPicker(paste, update, true);
    add.addEventListener("click", () => {
      if (!parsed || parsed.error || !parsed.rows.length) return;
      const n = parsed.rows.length;
      if (addPasted(deck.id, parsed.rows)) {
        paste = { open: false, text: "", divider: "auto", custom: "" };
        setNotice(`Added ${plural(n, "card")}.`);
        render();
      }
    });
    update();
    return h(
      "div",
      { class: "study-paste" },
      h("p", { class: "study-hint", text: "One card per line, like “Capital of Japan - Tokyo”. A Quizlet export (tab between term and definition) pastes straight in. Pick Custom to use your own divider, like | or ->. Lines without the divider are skipped." }),
      h("label", { class: "study-field" }, h("span", { text: "List" }), area),
      picker.wrap,
      guess,
      preview,
      h(
        "div",
        { class: "study-actions" },
        add,
        h("button", {
          class: "details",
          type: "button",
          text: "Cancel",
          onclick: () => {
            paste = { open: false, text: "", divider: "auto", custom: "" };
            render();
          },
        })
      )
    );
  }

  function renderCardList(deck) {
    const section = h(
      "section",
      { class: "study-cards", "aria-labelledby": "study-cards-title" },
      h("h2", { class: "study-section-title", id: "study-cards-title", text: `Cards (${deck.cards.length.toLocaleString()})` })
    );
    if (!deck.cards.length) {
      section.append(h("p", { class: "study-note", text: "No cards yet. Add one above or paste a list." }));
      return section;
    }
    const list = h("ol", { class: "study-card-list" });
    const rows = [];
    deck.cards.forEach((card) => {
      rows.push({ card, text: foldSearch(`${card.front}\n${card.back}`) });
      if (card.id === editCardId) {
        if (editDraft.cardId !== card.id) editDraft = { cardId: card.id, frontImage: card.frontImage || null, backImage: card.backImage || null };
        const front = h("textarea", { rows: 2, maxlength: MAX.front, value: card.front, "aria-label": "Term", "data-focus": "edit" });
        const back = h("textarea", { rows: 3, maxlength: MAX.back, value: card.back, "aria-label": "Definition" });
        const save = () => {
          if (saveCardEdit(deck.id, card.id, front.value.trim(), back.value.trim(), editDraft.frontImage, editDraft.backImage)) {
            editCardId = null;
            editDraft = { cardId: null, frontImage: null, backImage: null };
            setNotice("");
            render();
          }
        };
        const cancel = () => {
          editCardId = null;
          editDraft = { cardId: null, frontImage: null, backImage: null };
          scheduleSweep();
          render();
        };
        [front, back].forEach((field) =>
          field.addEventListener("keydown", (event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              cancel();
            }
          })
        );
        list.append(
          h(
            "li",
            { class: "study-card-row is-editing" },
            h(
              "div",
              { class: "study-row" },
              h(
                "div",
                { class: "study-side" },
                front,
                pictureControl("front", editDraft.frontImage, (ref) => {
                  editDraft.frontImage = ref;
                })
              ),
              h(
                "div",
                { class: "study-side" },
                back,
                pictureControl("back", editDraft.backImage, (ref) => {
                  editDraft.backImage = ref;
                })
              )
            ),
            h(
              "div",
              { class: "study-actions" },
              h("button", { class: "watch", type: "button", text: "Save", onclick: save }),
              h("button", { class: "details", type: "button", text: "Cancel", onclick: cancel })
            )
          )
        );
        return;
      }
      list.append(
        h(
          "li",
          { class: "study-card-row" },
          h("div", { class: "study-card-front" }, faceNodes(card, "front", "study-card-line", "is-thumb")),
          h("div", { class: "study-card-back" }, faceNodes(card, "back", "study-card-line", "is-thumb")),
          h(
            "div",
            { class: "study-card-tools" },
            starButton(deck, card, false),
            h("span", { class: `study-level${card.level >= 4 ? " is-known" : ""}`, text: `Level ${card.level}` }),
            h("button", {
              class: "study-link",
              type: "button",
              text: "Edit",
              onclick: () => {
                editDraft = { cardId: null, frontImage: null, backImage: null };
                editCardId = card.id;
                pendingFocus = "[data-focus='edit']";
                render();
              },
            }),
            h("button", { class: "study-link study-link-remove", type: "button", text: "Remove", "aria-label": `Remove card ${sideText(card, "front").slice(0, 40)}`, onclick: () => removeCard(deck.id, card.id) })
          )
        )
      );
    });
    const title = section.querySelector("#study-cards-title");
    const noMatch = h("p", { class: "study-note", text: "No cards match that search." });
    const applyFilter = () => {
      const q = foldSearch(cardQuery);
      let shown = 0;
      rows.forEach((row, i) => {
        const match = !q || row.card.id === editCardId || row.text.includes(q);
        list.children[i].hidden = !match;
        if (match) shown += 1;
      });
      title.textContent = q
        ? `Cards (${shown.toLocaleString()} of ${deck.cards.length.toLocaleString()})`
        : `Cards (${deck.cards.length.toLocaleString()})`;
      noMatch.hidden = shown > 0;
    };
    applyFilter();
    section.append(
      searchBox("study-card-search", "Search cards by term or definition", cardQuery, (value) => {
        cardQuery = value;
        applyFilter();
      }),
      noMatch,
      list
    );
    return section;
  }

  // Study rounds
  function shuffled(list) {
    const out = list.slice();
    for (let i = out.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  function weightedPick(pool, size, mix, order) {
    const keyed = pool.map((card) => ({ card, key: Math.pow(Math.random(), 1 / (6 - card.level)) }));
    keyed.sort((a, b) => b.key - a.key);
    const chosen = keyed.slice(0, size).map((entry) => entry.card);
    if (!mix) {
      const index = new Map(order.map((card, i) => [card.id, i]));
      chosen.sort((a, b) => index.get(a.id) - index.get(b.id));
    }
    return chosen;
  }

  function startRound(deckId, mode, options) {
    const deck = findDeck(deckId);
    if (!deck) return;
    if (mode === "mc" && deck.cards.length < 4) {
      setNotice("Multiple choice needs at least 4 cards.", true);
      return;
    }
    let picks;
    if (options.ids) {
      const ids = new Set(options.ids);
      const pool = deck.cards.filter((card) => ids.has(card.id));
      picks = prefs.shuffle ? shuffled(pool) : pool;
    } else {
      const pool = deck.cards.filter((card) => (options.filter === "missed" ? card.level === 1 : options.filter === "starred" ? card.starred : true));
      picks = weightedPick(pool, ROUND_SIZE, prefs.shuffle, deck.cards);
    }
    if (!picks.length) {
      setNotice("No cards to study in this round.");
      return;
    }
    session = {
      deckId,
      mode,
      start: prefs.start,
      filter: options.ids ? "all" : options.filter || "all",
      queue: picks.map((card) => card.id),
      pos: 0,
      results: new Map(),
      revealed: false,
      check: null,
      typed: "",
      choices: null,
    };
    view = { name: "session", deckId };
    setNotice("");
    render();
    window.scrollTo({ top: 0 });
  }

  function currentCard() {
    if (!session) return null;
    const deck = findDeck(session.deckId);
    while (deck && session.pos < session.queue.length) {
      const card = deck.cards.find((item) => item.id === session.queue[session.pos]);
      if (card) return card;
      session.queue.splice(session.pos, 1);
    }
    return null;
  }

  function moveTo(pos) {
    if (!session) return;
    session.pos = Math.max(0, pos);
    session.revealed = false;
    session.check = null;
    session.typed = "";
    session.choices = null;
    if (session.pos >= session.queue.length) view = { name: "summary", deckId: session.deckId };
    render();
  }

  function answer(right) {
    const card = currentCard();
    if (!card) {
      finishRound();
      return;
    }
    const id = card.id;
    commit(() => {
      const target = findCard(session.deckId, id);
      if (!target) return true;
      target.level = right ? Math.min(5, target.level + 1) : 1;
      return true;
    });
    const result = session.results.get(id);
    if (!result) session.results.set(id, { right, missed: !right });
    else if (!right) result.missed = true;
    if (!right) {
      const gap = 3 + Math.floor(Math.random() * 3);
      session.queue.splice(Math.min(session.queue.length, session.pos + 1 + gap), 0, id);
    }
    moveTo(session.pos + 1);
  }

  function finishRound() {
    if (!session) return;
    view = { name: "summary", deckId: session.deckId };
    render();
  }

  function foldAnswer(text) {
    return String(text)
      .normalize("NFD")
      .replace(/\p{M}+/gu, "")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, "");
  }

  function withinOneEdit(a, b) {
    if (Math.abs(a.length - b.length) > 1) return false;
    let i = 0;
    while (i < a.length && i < b.length && a[i] === b[i]) i += 1;
    if (a.length === b.length) {
      if (a.slice(i + 1) === b.slice(i + 1)) return true;
      return a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2);
    }
    const [short, long] = a.length < b.length ? [a, b] : [b, a];
    return short.slice(i) === long.slice(i + 1);
  }

  function closeEnough(typed, expected) {
    const a = foldAnswer(typed);
    const b = foldAnswer(expected);
    if (!b) return typed.trim().toLowerCase() === expected.trim().toLowerCase();
    if (!a) return false;
    if (a === b) return true;
    return b.length >= 5 && withinOneEdit(a, b);
  }

  function sides(card) {
    const termFirst = session.start === "term";
    return {
      prompt: sideText(card, termFirst ? "front" : "back"),
      answer: sideText(card, termFirst ? "back" : "front"),
      promptSide: termFirst ? "front" : "back",
      answerSide: termFirst ? "back" : "front",
      promptLabel: termFirst ? "Term" : "Definition",
      answerLabel: termFirst ? "Definition" : "Term",
    };
  }

  function buildChoices(card) {
    const deck = findDeck(session.deckId);
    const termFirst = session.start === "term";
    const side = termFirst ? "back" : "front";
    const choiceOf = (item) => {
      const image = cardImage(item, side);
      const text = side === "front" ? item.front : item.back;
      return { text, image, alt: pictureAlt(item, side), key: `${foldAnswer(text) || text}\u0000${image ? image.hash || image.id : ""}` };
    };
    const correct = choiceOf(card);
    const seen = new Set([correct.key]);
    const others = [];
    shuffled(deck.cards).forEach((other) => {
      if (others.length >= 3 || other.id === card.id) return;
      const choice = choiceOf(other);
      if ((!choice.text && !choice.image) || seen.has(choice.key)) return;
      seen.add(choice.key);
      others.push(choice);
    });
    return {
      pos: session.pos,
      list: shuffled([{ ...correct, right: true }].concat(others.map((choice) => ({ ...choice, right: false })))),
      picked: -1,
    };
  }

  let swipeStart = null;
  let swallowClick = false;

  function typeAnswerText(card) {
    return sides(card).answerSide === "front" ? card.front : card.back;
  }

  function isLongAnswer(text) {
    return !text || text.length > LONG_ANSWER || text.includes("\n");
  }

  const KEY_NAMES = { "→": "Right arrow", "←": "Left arrow" };

  // Parts alternate between plain text and [key] arrays, e.g. [["Space"], " flips"].
  function keyHint(...parts) {
    return h(
      "p",
      { class: "study-hint study-keys" },
      parts.map((part) =>
        Array.isArray(part)
          ? h("kbd", { class: "study-kbd", title: KEY_NAMES[part[0]] || null }, part[0], KEY_NAMES[part[0]] ? h("span", { class: "visually-hidden", text: ` (${KEY_NAMES[part[0]]})` }) : null)
          : part
      )
    );
  }

  function checkTyped() {
    const card = currentCard();
    if (!card) return;
    session.check = session.typed.trim() && closeEnough(session.typed, typeAnswerText(card)) ? "right" : "wrong";
    pendingFocus = ".study-next";
    render();
  }

  function revealTypeAnswer() {
    session.revealed = true;
    pendingFocus = ".study-got";
    render();
  }

  function flip() {
    if (!session || session.mode !== "flip") return;
    session.revealed = !session.revealed;
    pendingFocus = ".study-card";
    render();
  }

  function renderSession() {
    const card = currentCard();
    if (!card) {
      view = { name: "summary", deckId: session.deckId };
      return renderSummary();
    }
    const deck = findDeck(session.deckId);
    const s = sides(card);
    const wrap = h("div", { class: "study-view study-session" });
    wrap.append(
      h(
        "div",
        { class: "study-session-head" },
        h(
          "div",
          null,
          h("p", { class: "eyebrow", text: `${MODE_NAMES[session.mode]}${FILTER_NAMES[session.filter] ? ` · ${FILTER_NAMES[session.filter]}` : ""}` }),
          h("h2", { class: "study-session-title", text: deck.name })
        ),
        h("p", { class: "study-progress", text: `Card ${session.pos + 1} of ${session.queue.length}` }),
        h("div", { class: "study-session-actions" }, starButton(deck, card, true), h("button", { class: "details", type: "button", text: "End round", onclick: finishRound }))
      )
    );
    const bar = h("div", { class: "study-bar" });

    if (session.mode === "flip") {
      const face = session.revealed ? s.answer : s.prompt;
      const cardEl = h(
        "div",
        {
          class: `study-card is-flip${session.revealed ? " is-back" : ""}`,
          role: "button",
          tabindex: "0",
          "aria-label": session.revealed ? `${s.answerLabel}: ${face}. Press to flip back.` : `${s.promptLabel}: ${face}. Press to flip.`,
        },
        h("p", { class: "study-card-side", text: session.revealed ? s.answerLabel : s.promptLabel }),
        faceNodes(card, session.revealed ? s.answerSide : s.promptSide, "study-card-text", "is-card")
      );
      cardEl.addEventListener("click", () => {
        if (swallowClick) {
          swallowClick = false;
          return;
        }
        flip();
      });
      cardEl.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          flip();
        }
      });
      cardEl.addEventListener("pointerdown", (event) => {
        swipeStart = { x: event.clientX, y: event.clientY };
      });
      cardEl.addEventListener("pointerup", (event) => {
        if (!swipeStart) return;
        const dx = event.clientX - swipeStart.x;
        const dy = event.clientY - swipeStart.y;
        swipeStart = null;
        if (Math.abs(dx) > 60 && Math.abs(dy) < 50) {
          swallowClick = true;
          window.setTimeout(() => {
            swallowClick = false;
          }, 80);
          moveTo(session.pos + (dx < 0 ? 1 : -1));
        }
      });
      cardEl.addEventListener("pointercancel", () => {
        swipeStart = null;
      });
      wrap.append(cardEl);
      wrap.append(keyHint(["Space"], " flips, then ", ["→"], " Got it or ", ["←"], " Missed. ", ["S"], " stars."));
      if (session.revealed) {
        bar.append(
          h("button", { class: "study-missed", type: "button", text: "Missed", onclick: () => answer(false) }),
          h("button", { class: "study-got", type: "button", text: "Got it", onclick: () => answer(true) })
        );
      } else {
        bar.append(h("button", { class: "watch study-bar-main", type: "button", text: "Flip", onclick: flip }));
      }
      if (!pendingFocus) pendingFocus = ".study-card";
    } else if (session.mode === "type") {
      const answerText = typeAnswerText(card);
      const long = isLongAnswer(answerText);
      const cardEl = h(
        "div",
        { class: "study-card" },
        h("p", { class: "study-card-side", text: s.promptLabel }),
        faceNodes(card, s.promptSide, "study-card-text", "is-card")
      );
      if (long && session.revealed) {
        cardEl.append(h("p", { class: "study-card-side study-card-answer-label", text: s.answerLabel }), ...faceNodes(card, s.answerSide, "study-card-text study-card-answer", "is-card"));
      }
      wrap.append(cardEl);
      if (long) {
        wrap.append(h("p", { class: "study-hint", text: answerText ? "Long answer: say it to yourself, then check." : "The answer is a picture: picture it, then check." }));
        if (session.revealed) {
          bar.append(
            h("button", { class: "study-missed", type: "button", text: "Missed", onclick: () => answer(false) }),
            h("button", { class: "study-got", type: "button", text: "Got it", onclick: () => answer(true) })
          );
          pendingFocus = pendingFocus || ".study-got";
          wrap.append(keyHint(["→"], " Got it or ", ["←"], " Missed. ", ["S"], " stars."));
        } else {
          wrap.append(keyHint(["Space"], " shows the answer, then ", ["→"], " Got it or ", ["←"], " Missed. ", ["S"], " stars."));
          bar.append(
            h("button", {
              class: "watch study-bar-main",
              type: "button",
              text: "Show answer",
              onclick: revealTypeAnswer,
            })
          );
          pendingFocus = pendingFocus || ".study-bar-main";
        }
      } else if (!session.check) {
        const input = h("input", {
          class: "study-type-input",
          type: "text",
          value: session.typed,
          autocomplete: "off",
          autocapitalize: "off",
          autocorrect: "off",
          spellcheck: "false",
          enterkeyhint: "done",
          maxlength: MAX.back,
          placeholder: `Type the ${s.answerLabel.toLowerCase()}`,
          "aria-label": `Type the ${s.answerLabel.toLowerCase()}`,
        });
        const check = () => {
          session.typed = input.value;
          checkTyped();
        };
        input.addEventListener("input", () => {
          session.typed = input.value;
        });
        input.addEventListener("keydown", (event) => {
          if (event.key === "Enter" && !event.isComposing) {
            event.preventDefault();
            check();
          }
        });
        input.addEventListener("focus", () => {
          window.setTimeout(placeBar, 250);
        });
        bar.classList.add("has-input");
        bar.append(input, h("button", { class: "watch", type: "button", text: "Check", onclick: check }));
        pendingFocus = pendingFocus || ".study-type-input";
        wrap.append(keyHint(["Enter"], " checks your answer."));
      } else {
        const right = session.check === "right";
        const exact = session.typed.trim() === answerText.trim();
        const answerPic = cardImage(card, s.answerSide);
        wrap.append(
          h(
            "div",
            { class: `study-feedback ${right ? "is-right" : "is-wrong"}`, role: "status" },
            h("p", { class: "study-feedback-head", text: right ? "Right." : session.typed.trim() ? "Not quite." : "Here's the answer." }),
            !right || !exact ? h("p", { class: "study-feedback-line" }, h("span", { text: "Answer: " }), h("strong", { text: answerText })) : null,
            answerPic ? pictureEl(answerPic, pictureAlt(card, s.answerSide), "is-thumb") : null,
            !right && session.typed.trim() ? h("p", { class: "study-feedback-line" }, h("span", { text: "You typed: " }), h("span", { text: session.typed })) : null
          )
        );
        wrap.append(keyHint(["Enter"], " goes to the next card. ", ["S"], " stars."));
        if (!right) bar.append(h("button", { class: "study-got", type: "button", text: "I was right", onclick: () => answer(true) }));
        bar.append(h("button", { class: "watch study-next", type: "button", text: "Next", onclick: () => answer(right) }));
      }
    } else {
      if (!session.choices || session.choices.pos !== session.pos) session.choices = buildChoices(card);
      const choices = session.choices;
      wrap.append(
        h(
          "div",
          { class: "study-card" },
          h("p", { class: "study-card-side", text: s.promptLabel }),
          faceNodes(card, s.promptSide, "study-card-text", "is-card")
        )
      );
      const picked = choices.picked;
      wrap.append(
        h(
          "div",
          { class: "study-choices", role: "group", "aria-label": `Pick the ${s.answerLabel.toLowerCase()}` },
          choices.list.map((choice, i) => {
            let state = "";
            if (picked >= 0 && choice.right) state = " is-right";
            else if (picked === i) state = " is-wrong";
            return h(
              "button",
              {
                class: `study-choice${state}`,
                type: "button",
                disabled: picked >= 0,
                onclick: () => pickChoice(i),
              },
              h("span", { class: "study-choice-key", text: String(i + 1) }),
              h(
                "span",
                { class: "study-choice-text" },
                choice.image ? pictureEl(choice.image, choice.alt, "is-choice") : null,
                choice.text ? h("span", { text: choice.text }) : null
              )
            );
          })
        )
      );
      if (picked >= 0) {
        const right = choices.list[picked].right;
        wrap.append(h("p", { class: `study-feedback-head ${right ? "is-right" : "is-wrong"}`, role: "status", text: right ? "Right." : "Not quite. The right answer is marked." }));
        bar.append(h("button", { class: "watch study-next", type: "button", text: "Next", onclick: () => answer(right) }));
        pendingFocus = pendingFocus || ".study-next";
      } else {
      }
      wrap.append(picked >= 0 ? keyHint(["Enter"], " goes to the next card. ", ["S"], " stars.") : keyHint(["1"], " to ", ["4"], " picks an answer. ", ["S"], " stars."));
    }
    if (bar.childNodes.length) wrap.append(bar);
    return wrap;
  }

  function pickChoice(index) {
    if (!session || !session.choices || session.choices.picked >= 0) return;
    session.choices.picked = index;
    pendingFocus = ".study-next";
    render();
  }

  function renderSummary() {
    const deck = findDeck(session.deckId);
    if (!deck) {
      session = null;
      view = { name: "library", deckId: null };
      return renderLibrary();
    }
    const results = Array.from(session.results.entries());
    const right = results.filter(([, result]) => result.right).length;
    const missedIds = results.filter(([, result]) => result.missed).map(([id]) => id);
    const missedCards = missedIds.map((id) => deck.cards.find((card) => card.id === id)).filter(Boolean);
    const mode = session.mode;
    const wrap = h(
      "div",
      { class: "study-view study-summary" },
      h("p", { class: "eyebrow", text: `${MODE_NAMES[mode]} · ${deck.name}` }),
      h("h2", { class: "study-summary-title", text: results.length ? `${right} of ${results.length} right` : "No cards marked this round" })
    );
    if (missedCards.length) {
      wrap.append(
        h("h3", { class: "study-section-title", text: `Missed (${missedCards.length})` }),
        h(
          "ul",
          { class: "study-missed-list" },
          missedCards.map((card) => h("li", null, h("strong", null, faceNodes(card, "front", "study-card-line", "is-thumb")), h("span", null, faceNodes(card, "back", "study-card-line", "is-thumb"))))
        )
      );
    } else if (results.length) {
      wrap.append(h("p", { class: "study-note", text: "No misses this round." }));
    }
    const canMc = mode !== "mc" || deck.cards.length >= 4;
    wrap.append(
      h(
        "div",
        { class: "study-actions" },
        missedCards.length && canMc
          ? h("button", { class: "watch", type: "button", text: "Study missed cards", onclick: () => startRound(deck.id, mode, { ids: missedCards.map((card) => card.id) }) })
          : null,
        canMc ? h("button", { class: missedCards.length ? "details" : "watch", type: "button", text: "New round", onclick: () => startRound(deck.id, mode, { filter: session.filter }) }) : null,
        h(
          "button",
          {
            class: "details",
            type: "button",
            text: "Back to deck",
            onclick: () => {
              session = null;
              openDeck(deck.id);
            },
          }
        )
      )
    );
    pendingFocus = pendingFocus || ".study-summary .study-actions button";
    return wrap;
  }

  function placeBar() {
    const bar = root.querySelector(".study-bar");
    if (!bar) return;
    const vv = window.visualViewport;
    if (!vv || !window.matchMedia("(max-width: 760px)").matches) {
      bar.style.removeProperty("bottom");
      return;
    }
    const covered = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
    if (covered > 1) bar.style.bottom = `${Math.round(covered)}px`;
    else bar.style.removeProperty("bottom");
  }

  function focusPending() {
    if (!pendingFocus) return;
    const target = root.querySelector(pendingFocus);
    pendingFocus = "";
    if (target && studyVisible()) target.focus({ preventScroll: view.name === "session" });
  }

  function render() {
    pendingRender = false;
    let node;
    if (view.name === "session" && session) node = renderSession();
    else if (view.name === "summary" && session) node = renderSummary();
    else if (view.name === "deck" && findDeck(view.deckId)) node = renderDeck();
    else {
      view = { name: "library", deckId: null };
      session = null;
      node = renderLibrary();
    }
    panel.classList.toggle("has-session", view.name === "session");
    root.replaceChildren(node);
    focusPending();
    placeBar();
    if (view.name === "session" && studyVisible() && window.matchMedia("(max-width: 760px)").matches) {
      const reveal = root.querySelectorAll(".study-choices, .study-feedback, .study-session > .study-feedback-head");
      if (reveal.length) reveal[reveal.length - 1].scrollIntoView({ block: "nearest" });
    }
  }

  function isTypingTarget(el) {
    return Boolean(el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable));
  }

  // Round shortcuts. Typing fields and open dialogs always win, and Space or Enter on a
  // focused button keeps its normal click.
  document.addEventListener("keydown", (event) => {
    if (!session || view.name !== "session" || !studyVisible()) return;
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return;
    if (document.querySelector("dialog[open]")) return;
    const target = event.target;
    if (isTypingTarget(target) || isTypingTarget(document.activeElement)) return;
    const card = currentCard();
    if (!card) return;
    const key = event.key;
    const onButton = Boolean(target && target.closest && target.closest("button, a[href], summary"));
    const run = (action) => {
      event.preventDefault();
      if (!event.repeat) action();
    };
    if (key === "s" || key === "S") {
      run(() => {
        pendingFocus = document.activeElement && document.activeElement.matches(".study-card") ? ".study-card" : "";
        toggleStar(session.deckId, card.id);
      });
      return;
    }
    const mark = (right) => {
      pendingFocus = session.mode === "flip" ? ".study-card" : "";
      answer(right);
    };
    if (session.mode === "flip") {
      if (key === " " && !onButton) run(flip);
      else if ((key === "ArrowRight" || key === "2") && session.revealed) run(() => mark(true));
      else if ((key === "ArrowLeft" || key === "1") && session.revealed) run(() => mark(false));
      else if (key === "ArrowRight" || key === "ArrowLeft") event.preventDefault();
    } else if (session.mode === "type") {
      if (isLongAnswer(typeAnswerText(card))) {
        if (!session.revealed && (key === " " || key === "Enter") && !onButton) run(revealTypeAnswer);
        else if (session.revealed && (key === "ArrowRight" || key === "2")) run(() => mark(true));
        else if (session.revealed && (key === "ArrowLeft" || key === "1")) run(() => mark(false));
      } else if (key === "Enter" && !onButton) {
        if (session.check) run(() => answer(session.check === "right"));
        else if (session.typed.trim()) run(checkTyped);
        else {
          const input = root.querySelector(".study-type-input");
          if (input) run(() => input.focus());
        }
      }
    } else if (session.mode === "mc") {
      const choices = session.choices;
      if (!choices) return;
      if (/^[1-4]$/.test(key) && choices.picked < 0) {
        const index = Number(key) - 1;
        if (index < choices.list.length) run(() => pickChoice(index));
      } else if (key === "Enter" && choices.picked >= 0 && !onButton) {
        run(() => answer(choices.list[choices.picked].right));
      }
    }
  });

  window.addEventListener("storage", (event) => {
    if (event.key === STORE_KEY || event.key === null) syncFromStorage();
    if (event.key === UNDO_KEY || event.key === null) {
      loadUndo();
      requestRender();
    }
    if (event.key === PREFS_KEY) {
      loadPrefs();
      requestRender();
    }
  });

  root.addEventListener("focusout", () => {
    window.setTimeout(() => {
      if (pendingRender && !isEditing() && !editCardId && !editDeckId && view.name !== "session") render();
    }, 0);
  });

  document.addEventListener("pie:school-tab", (event) => {
    if (event.detail && event.detail.tab === "study") {
      if (pendingRender) render();
      else placeBar();
    }
  });

  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", placeBar);
    window.visualViewport.addEventListener("scroll", placeBar);
  }

  loadData();
  loadUndo();
  loadPrefs();
  baseline = snapshot(data);
  if (blocked) setWarning(blocked);
  if (storageOff) setWarning(MEMORY_MESSAGE);
  render();
})();
