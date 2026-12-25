(() => {
  const MAX_BYTES = 40 * 1024 * 1024;
  const MAX_VIDEO_BYTES = 200 * 1024 * 1024;
  const MAX_TEXT_CHARS = 200000;
  const MAX_CANVAS = 8192;
  const MERGE_MAX = 12;
  const MAX_PDF_PAGES = 30;
  const VIDEO_KINDS = ["mp4", "webm", "mkv", "avi", "mov", "3gp", "3g2", "m4v", "mts"];
  const MAX_ARCHIVE_ENTRIES = 2000;
  const MAX_ARCHIVE_UNCOMPRESSED = 80 * 1024 * 1024;
  const MAX_ARCHIVE_PATH = 180;
  const ARCHIVE_KINDS = ["zip", "cbz", "tar", "targz"];
  const RASTER_KINDS = ["jpeg", "png", "webp", "gif", "bmp", "ico", "avif", "heic", "tiff", "qoi", "tga", "cur", "icns", "ppm", "pgm", "pbm", "psd", "dds", "jxl", "raw"];
  const AUDIO_KINDS = ["wav", "mp3", "ogg", "flac", "m4a", "aac", "opus", "aiff", "m4b", "m4r", "caf", "alac", "amr"];
  const TEXTISH_KINDS = ["txt", "md", "html", "csv", "json", "xml", "rtf", "tsv", "yaml", "toml", "ndjson", "srt", "vtt", "gpx", "kml", "ics", "vcf", "eml", "mbox", "fb2"];

  const fileInput = document.querySelector("#converter-file");
  const fileList = document.querySelector("#converter-file-list");
  const fileNote = document.querySelector("#converter-file-note");
  const innerWrap = document.querySelector("#converter-inner-wrap");
  const innerSelect = document.querySelector("#converter-inner");
  const innerLabel = document.querySelector("#converter-inner-label");
  const archiveBackWrap = document.querySelector("#converter-archive-back-wrap");
  const archiveBackBtn = document.querySelector("#converter-archive-back");
  const targetsEl = document.querySelector("#converter-targets");
  const warnEl = document.querySelector("#converter-warn");
  const goWrap = document.querySelector("#converter-go-wrap");
  const goBtn = document.querySelector("#converter-go");
  const clearBtn = document.querySelector("#converter-clear");
  const statusEl = document.querySelector("#converter-status");
  const mergeInput = document.querySelector("#converter-merge");
  const mergeList = document.querySelector("#converter-merge-list");
  const mergeBtn = document.querySelector("#converter-merge-go");
  const mergeNote = document.querySelector("#converter-merge-note");
  const mergeLabel = document.querySelector("#converter-merge-label");
  const textArea = document.querySelector("#converter-text");
  const textPdfBtn = document.querySelector("#converter-text-pdf");
  const pdfTextInput = document.querySelector("#converter-pdf-text");
  const pdfTextList = document.querySelector("#converter-pdf-text-list");
  const extractBtn = document.querySelector("#converter-pdf-extract");
  const textOut = document.querySelector("#converter-text-out");
  const textDownload = document.querySelector("#converter-text-download");
  const textNote = document.querySelector("#converter-text-note");

  let current = null;
  let selectedTargets = [];
  let converting = false;
  let convertLoadGen = 0;
  let mergeFiles = [];
  let pdfTextFile = null;
  let extractedText = "";
  const webpOk = (() => {
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 1;
      canvas.height = 1;
      return canvas.toDataURL("image/webp").startsWith("data:image/webp");
    } catch (error) {
      return false;
    }
  })();

  const TYPE_LABEL = {
    jpeg: "JPEG",
    png: "PNG",
    webp: "WebP",
    gif: "GIF",
    bmp: "BMP",
    ico: "ICO",
    svg: "SVG",
    pdf: "PDF",
    txt: "plain text",
    html: "HTML",
    md: "Markdown",
    csv: "CSV",
    json: "JSON",
    xml: "XML",
    rtf: "RTF",
    docx: "Word (DOCX)",
    xlsx: "Excel (XLSX)",
    pptx: "PowerPoint (PPTX)",
    odt: "OpenDocument text",
    dxf: "DXF",
    stl: "STL",
    obj: "OBJ",
    wav: "WAV",
    mp3: "MP3",
    ogg: "Ogg audio",
    flac: "FLAC",
    m4a: "M4A",
    mp4: "MP4",
    webm: "WebM",
    mkv: "Matroska",
    avi: "AVI",
    avif: "AVIF",
    heic: "HEIC",
    tiff: "TIFF",
    zip: "ZIP",
    cbz: "comic ZIP",
    tar: "TAR",
    targz: "TAR.GZ",
    gz: "GZip",
    xls: "Excel (XLS)",
    doc: "Word (DOC)",
    ppt: "PowerPoint (PPT)",
    ods: "OpenDocument spreadsheet",
    odp: "OpenDocument presentation",
    opus: "Opus",
    "3gp": "3GP",
    "3g2": "3G2",
    mov: "MOV",
    aac: "AAC",
    m4v: "M4V",
    m4b: "M4B",
    m4r: "M4R",
    rar: "RAR",
    "7z": "7z",
    raw: "camera RAW",
    psd: "PSD",
    aiff: "AIFF",
    epub: "EPUB",
    jxl: "JPEG XL",
    iwork: "Apple iWork",
    yaml: "YAML",
    toml: "TOML",
    tsv: "TSV",
    srt: "SRT",
    vtt: "WebVTT",
    xlsm: "Excel (XLSM)",
    docm: "Word (DOCM)",
    pptm: "PowerPoint (PPTM)",
    mts: "MPEG-TS",
    eml: "email",
    mbox: "mailbox",
    qoi: "QOI",
    tga: "TGA",
    icns: "ICNS",
    cur: "CUR",
    "3mf": "3MF",
    ply: "PLY",
    gltf: "glTF",
    glb: "GLB",
    dds: "DDS",
    fb2: "FB2",
    gpx: "GPX",
    kml: "KML",
    ics: "calendar",
    vcf: "contacts",
    ndjson: "NDJSON",
    ppm: "PPM",
    pgm: "PGM",
    pbm: "PBM",
    sqlite: "SQLite",
    amr: "AMR",
    caf: "CAF",
    alac: "ALAC",
  };

  function setStatus(el, message, isError) {
    if (!el) return;
    el.textContent = message || "";
    el.classList.toggle("is-error", Boolean(isError && message));
  }

  function clearTextNote() {
    setStatus(textNote, "");
  }

  function sameFile(a, b) {
    return a && b && a.name === b.name && a.size === b.size && a.lastModified === b.lastModified;
  }

  function renderFileList(listEl, files, onRemove) {
    if (!listEl) return;
    listEl.replaceChildren();
    files.forEach((file, index) => {
      const row = document.createElement("li");
      row.className = "converter-file-row";
      const name = document.createElement("span");
      name.className = "converter-file-name";
      name.textContent = file.name;
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "converter-file-remove";
      remove.textContent = "Remove";
      remove.setAttribute("aria-label", `Remove ${file.name}`);
      remove.addEventListener("click", () => onRemove(index));
      row.append(name, remove);
      listEl.appendChild(row);
    });
    listEl.hidden = !files.length;
  }

  function baseName(name) {
    const trimmed = String(name || "file").replace(/[/\\]/g, "");
    const cut = trimmed.replace(/\.[^.]+$/, "");
    return cut || "file";
  }

  function escapeHtml(value) {
    return String(value || "").replace(/&/g, "&amp;").replace(/</g, "&lt;");
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.rel = "noopener";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function bytesStart(buf, sig) {
    if (buf.length < sig.length) return false;
    for (let i = 0; i < sig.length; i += 1) {
      if (buf[i] !== sig[i]) return false;
    }
    return true;
  }

  function ascii(buf, start, len) {
    let out = "";
    const end = Math.min(buf.length, start + len);
    for (let i = start; i < end; i += 1) out += String.fromCharCode(buf[i]);
    return out;
  }

  function looksText(buf) {
    const n = Math.min(buf.length, 4096);
    if (!n) return true;
    let odd = 0;
    for (let i = 0; i < n; i += 1) {
      const c = buf[i];
      if (c === 0) return false;
      if (c < 9 || (c > 13 && c < 32)) odd += 1;
    }
    return odd / n < 0.05;
  }

  function decodeText(buf) {
    if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
      return new TextDecoder("utf-8").decode(buf.subarray(3));
    }
    if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) {
      return new TextDecoder("utf-16le").decode(buf.subarray(2));
    }
    if (buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff) {
      return new TextDecoder("utf-16be").decode(buf.subarray(2));
    }
    return new TextDecoder("utf-8", { fatal: false }).decode(buf);
  }

  function crc32(data) {
    let crc = 0xffffffff;
    for (let i = 0; i < data.length; i += 1) {
      crc ^= data[i];
      for (let j = 0; j < 8; j += 1) {
        crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
      }
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function u16(view, offset) {
    return view.getUint16(offset, true);
  }
  function u32(view, offset) {
    return view.getUint32(offset, true);
  }

  async function readLimitedStream(stream, maxOut) {
    const reader = stream.getReader();
    const chunks = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > maxOut) {
        try { reader.cancel(); } catch (error) { /* ignore */ }
        throw new Error("This archive unpacks to more than the page allows.");
      }
      chunks.push(value);
    }
    const out = new Uint8Array(total);
    let offset = 0;
    chunks.forEach((chunk) => {
      out.set(chunk, offset);
      offset += chunk.length;
    });
    return out;
  }

  async function inflateRaw(data, maxOut) {
    if (typeof DecompressionStream !== "function") {
      throw new Error("This browser cannot unpack compressed Office files.");
    }
    const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return readLimitedStream(stream, maxOut || MAX_ARCHIVE_UNCOMPRESSED);
  }

  async function gunzip(data, maxOut) {
    if (typeof DecompressionStream !== "function") {
      throw new Error("This browser cannot unpack gzip files.");
    }
    const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("gzip"));
    return readLimitedStream(stream, maxOut || MAX_BYTES);
  }

  function safeArchivePath(name) {
    const clean = String(name || "").replace(/\\/g, "/");
    if (!clean || clean.startsWith("/") || clean.includes("\0") || clean.length > MAX_ARCHIVE_PATH) return "";
    if (clean.split("/").some((part) => part === ".." || part === ".")) return "";
    return clean;
  }

  function isExecutableName(name) {
    return /\.(exe|dll|bat|cmd|msi|scr|com|js|vbs|ps1|sh|apk|dmg)$/i.test(name);
  }

  function isArchiveName(name) {
    return /\.(zip|rar|7z|tar|gz|tgz|cbz|cbr)$/i.test(name);
  }

  async function readZip(buf) {
    const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    let eocd = -1;
    for (let i = buf.length - 22; i >= 0 && i >= buf.length - 22 - 65535; i -= 1) {
      if (u32(view, i) === 0x06054b50) {
        eocd = i;
        break;
      }
    }
    if (eocd < 0) throw new Error("This archive could not be read.");
    const count = u16(view, eocd + 10);
    if (count > MAX_ARCHIVE_ENTRIES) throw new Error("This archive has too many files.");
    let offset = u32(view, eocd + 16);
    const files = {};
    let total = 0;
    for (let n = 0; n < count; n += 1) {
      if (u32(view, offset) !== 0x02014b50) throw new Error("This archive could not be read.");
      const flags = u16(view, offset + 8);
      const method = u16(view, offset + 10);
      const compSize = u32(view, offset + 20);
      const rawSize = u32(view, offset + 24);
      const nameLen = u16(view, offset + 28);
      const extraLen = u16(view, offset + 30);
      const commentLen = u16(view, offset + 32);
      const localOff = u32(view, offset + 42);
      const rawName = new TextDecoder("utf-8").decode(buf.subarray(offset + 46, offset + 46 + nameLen));
      offset += 46 + nameLen + extraLen + commentLen;
      if (flags & 1) throw new Error("This archive is encrypted, so it cannot be opened.");
      if (compSize === 0xffffffff || rawSize === 0xffffffff || localOff === 0xffffffff) {
        throw new Error("This ZIP64 archive is not supported.");
      }
      if (rawName.endsWith("/")) continue;
      const name = safeArchivePath(rawName);
      if (!name) throw new Error("This archive has an unsafe file path.");
      if (u32(view, localOff) !== 0x04034b50) throw new Error("This archive could not be read.");
      const localNameLen = u16(view, localOff + 26);
      const localExtra = u16(view, localOff + 28);
      const dataStart = localOff + 30 + localNameLen + localExtra;
      const packed = buf.subarray(dataStart, dataStart + compSize);
      let data;
      if (method === 0) data = packed;
      else if (method === 8) data = await inflateRaw(packed, Math.min(MAX_BYTES, MAX_ARCHIVE_UNCOMPRESSED - total));
      else throw new Error("This archive uses a compression this page cannot read.");
      if (data.length > MAX_BYTES) throw new Error("A file inside this archive is larger than 40 MB.");
      if (rawSize && data.length !== rawSize && method === 0) {
        /* stored size mismatch is ignored when the local data is shorter */
      }
      if (compSize && data.length > 1000000 && data.length > compSize * 100) {
        throw new Error("This archive looks like a ZIP bomb, so it was refused.");
      }
      total += data.length;
      if (total > MAX_ARCHIVE_UNCOMPRESSED) throw new Error("This archive unpacks to more than the page allows.");
      files[name] = data;
    }
    return files;
  }

  function zipStore(entries) {
    const encoder = new TextEncoder();
    const chunks = [];
    const centrals = [];
    let offset = 0;
    entries.forEach((entry) => {
      const name = encoder.encode(entry.name);
      const data = entry.data;
      const crc = crc32(data);
      const local = new Uint8Array(30 + name.length);
      const lv = new DataView(local.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(8, 0, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, data.length, true);
      lv.setUint32(22, data.length, true);
      lv.setUint16(26, name.length, true);
      local.set(name, 30);
      chunks.push(local, data);
      const central = new Uint8Array(46 + name.length);
      const cv = new DataView(central.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, data.length, true);
      cv.setUint32(24, data.length, true);
      cv.setUint16(28, name.length, true);
      cv.setUint32(42, offset, true);
      central.set(name, 46);
      centrals.push(central);
      offset += local.length + data.length;
    });
    const centralSize = centrals.reduce((sum, part) => sum + part.length, 0);
    const end = new Uint8Array(22);
    const ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    return new Blob([...chunks, ...centrals, end], { type: "application/zip" });
  }

  function detectZipKind(files) {
    const names = Object.keys(files);
    const hasMacro = names.some((name) => /vbaProject\.bin$/i.test(name));
    const mime = files["mimetype"] ? new TextDecoder().decode(files["mimetype"]).trim() : "";
    if (files["META-INF/encryption.xml"] || mime.includes("encrypted")) {
      return { kind: "epub", blocked: "This ebook is encrypted or protected by DRM, so it cannot be converted." };
    }
    if (files["word/document.xml"]) return { kind: hasMacro ? "docm" : "docx", hasMacro };
    if (files["xl/workbook.xml"]) return { kind: hasMacro ? "xlsm" : "xlsx", hasMacro };
    if (names.some((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))) return { kind: hasMacro ? "pptm" : "pptx", hasMacro };
    if (files["content.xml"] && mime.includes("opendocument.text")) return { kind: "odt", hasMacro };
    if (files["content.xml"] && mime.includes("opendocument.spreadsheet")) return { kind: "ods", hasMacro };
    if (files["content.xml"] && mime.includes("opendocument.presentation")) return { kind: "odp", hasMacro };
    if (mime.includes("epub") || files["META-INF/container.xml"]) return { kind: "epub", hasMacro };
    if (names.some((name) => /(^|\/)3d\/3dmodel\.model$/i.test(name)) || mime.includes("3mf")) return { kind: "3mf", hasMacro };
    if (files["Index/Document.iwa"] || files["Index/CalculationEngine.iwa"] || names.some((name) => /^Index\/.+\.iwa$/i.test(name))) {
      return { kind: "iwork", hasMacro };
    }
    const images = names.filter((name) => /\.(jpe?g|png|gif|webp|bmp)$/i.test(name));
    if (images.length && images.length === names.filter((name) => !name.endsWith("/")).length) return { kind: "cbz", hasMacro, files };
    return { kind: "zip", hasMacro, files };
  }

  function ftypBrand(buf) {
    return buf.length > 12 && ascii(buf, 4, 4) === "ftyp" ? ascii(buf, 8, 4) : "";
  }

  function isAacAdts(buf) {
    return buf.length > 2 && buf[0] === 0xff && (buf[1] & 0xf6) === 0xf0;
  }

  function isMp3Frame(buf) {
    return buf.length > 2 && buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0 && ((buf[1] >> 1) & 3) !== 0;
  }

  function looksTs(buf) {
    if (buf.length < 188 * 3 || buf[0] !== 0x47) return false;
    return buf[188] === 0x47 && buf[376] === 0x47;
  }

  function looksTga(buf) {
    if (buf.length < 18) return false;
    const type = buf[2];
    const depth = buf[16];
    return [1, 2, 3, 9, 10, 11].includes(type) && [8, 16, 24, 32].includes(depth) && buf[1] <= 1;
  }

  async function detectType(buf, filename) {
    const lowerName = String(filename || "").toLowerCase();
    if (bytesStart(buf, [0xff, 0xd8, 0xff])) return { kind: "jpeg" };
    if (bytesStart(buf, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return { kind: "png" };
    if (ascii(buf, 0, 4) === "RIFF" && ascii(buf, 8, 4) === "WEBP") return { kind: "webp" };
    if (ascii(buf, 0, 6) === "GIF87a" || ascii(buf, 0, 6) === "GIF89a") return { kind: "gif" };
    if (ascii(buf, 0, 2) === "BM") return { kind: "bmp" };
    if (bytesStart(buf, [0x00, 0x00, 0x02, 0x00])) return { kind: "cur" };
    if (bytesStart(buf, [0x00, 0x00, 0x01, 0x00])) return { kind: "ico" };
    if (ascii(buf, 0, 4) === "qoif") return { kind: "qoi" };
    if (ascii(buf, 0, 4) === "icns") return { kind: "icns" };
    if (ascii(buf, 0, 4) === "8BPS") return { kind: "psd" };
    if (ascii(buf, 0, 4) === "DDS ") return { kind: "dds" };
    if (ascii(buf, 0, 4) === "II*\0" || ascii(buf, 0, 4) === "MM\0*") {
      if (ascii(buf, 8, 2) === "CR" || lowerName.endsWith(".cr2")) return { kind: "raw" };
      return { kind: "tiff" };
    }
    if (bytesStart(buf, [0xff, 0x0a]) || (buf.length > 12 && ascii(buf, 4, 8) === "JXL \r\n\x87\n")) return { kind: "jxl" };
    if (/^P[1-6]/.test(ascii(buf, 0, 2)) && (buf[2] === 10 || buf[2] === 13 || buf[2] === 32 || buf[2] === 35)) {
      const kind = { 1: "pbm", 4: "pbm", 2: "pgm", 5: "pgm", 3: "ppm", 6: "ppm" }[buf[1] - 48];
      if (kind) return { kind };
    }
    if (ascii(buf, 0, 5) === "%PDF-") return { kind: "pdf" };
    if (ascii(buf, 0, 4) === "RIFF" && ascii(buf, 8, 4) === "WAVE") return { kind: "wav" };
    if (ascii(buf, 0, 4) === "RIFF" && ascii(buf, 8, 4) === "AVI ") return { kind: "avi" };
    if (ascii(buf, 0, 4) === "FORM" && (ascii(buf, 8, 4) === "AIFF" || ascii(buf, 8, 4) === "AIFC")) return { kind: "aiff" };
    if (ascii(buf, 0, 4) === "fLaC") return { kind: "flac" };
    if (ascii(buf, 0, 4) === "caff") return { kind: "caf" };
    if (ascii(buf, 0, 5) === "#!AMR") return { kind: "amr" };
    if (ascii(buf, 0, 4) === "OggS") {
      const head = ascii(buf, 0, Math.min(buf.length, 64));
      return { kind: head.includes("OpusHead") ? "opus" : "ogg" };
    }
    if (ascii(buf, 0, 3) === "ID3" || isMp3Frame(buf)) return { kind: "mp3" };
    if (isAacAdts(buf)) return { kind: "aac" };
    if (bytesStart(buf, [0x1a, 0x45, 0xdf, 0xa3])) {
      const head = ascii(buf, 0, Math.min(buf.length, 64)).toLowerCase();
      return { kind: head.includes("webm") ? "webm" : "mkv" };
    }
    if (looksTs(buf)) return { kind: "mts" };
    const brand = ftypBrand(buf);
    if (brand) {
      if (/^(heic|heix|hevc|hevx|heim|heis|mif1|msf1)/i.test(brand)) return { kind: "heic" };
      if (/^(avif|avis)/i.test(brand)) return { kind: "avif" };
      if (/^qt/i.test(brand)) return { kind: "mov" };
      if (/^3g2/i.test(brand)) return { kind: "3g2" };
      if (/^3gp/i.test(brand) || /^3ge/i.test(brand)) return { kind: "3gp" };
      if (brand === "M4V " || brand === "M4VH" || brand === "M4VP") return { kind: "m4v" };
      if (brand === "M4B ") return { kind: "m4b" };
      if (brand === "M4R " || lowerName.endsWith(".m4r")) return { kind: "m4r" };
      if (brand === "M4A ") return { kind: lowerName.endsWith(".alac") ? "alac" : "m4a" };
      if (/^crx/i.test(brand) || brand === "crx ") return { kind: "raw" };
      return { kind: "mp4" };
    }
    if (ascii(buf, 0, 4) === "glTF") return { kind: "glb" };
    if (ascii(buf, 0, 16) === "SQLite format 3\u0000") return { kind: "sqlite" };
    if (bytesStart(buf, [0x52, 0x61, 0x72, 0x21, 0x1a, 0x07])) return { kind: "rar", blocked: "This page can identify a RAR archive, but it cannot extract one." };
    if (bytesStart(buf, [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c])) return { kind: "7z", blocked: "This page can identify a 7z archive, but it cannot extract one." };
    if (bytesStart(buf, [0x1f, 0x8b])) {
      const inner = await gunzip(buf, MAX_BYTES);
      if (window.PieFormats && window.PieFormats.looksTar(inner)) return { kind: "targz", inner };
      const nested = await detectType(inner, lowerName.replace(/\.gz$/, ""));
      return { kind: "gz", inner, innerKind: nested.kind, innerText: nested.text, innerFiles: nested.files };
    }
    if (window.PieFormats && window.PieFormats.looksTar(buf)) return { kind: "tar" };
    if (bytesStart(buf, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) {
      try {
        const cfb = window.PieFormats.readCfb(buf);
        if (cfb.stream("EncryptedPackage")) throw new Error("This Office file is encrypted, so it cannot be converted.");
        if (cfb.stream("WordDocument")) return { kind: "doc" };
        if (cfb.stream("Workbook") || cfb.stream("Book")) return { kind: "xls" };
        if (cfb.stream("PowerPoint Document")) return { kind: "ppt" };
      } catch (error) {
        if (/encrypted/i.test(error.message)) throw error;
      }
      return { kind: "unknown" };
    }
    if (bytesStart(buf, [0x50, 0x4b, 0x03, 0x04]) || bytesStart(buf, [0x50, 0x4b, 0x05, 0x06])) {
      const files = await readZip(buf);
      const detected = detectZipKind(files);
      detected.files = files;
      return detected;
    }
    if (/^(II|MM)/.test(ascii(buf, 0, 2)) === false && (lowerName.match(/\.(cr2|cr3|nef|arw|dng|orf|raf|rw2)$/) || ascii(buf, 0, 4) === "FUJI" || ascii(buf, 0, 4) === "IIRO" || ascii(buf, 0, 4) === "MMOR")) {
      return { kind: "raw" };
    }
    if (buf.length >= 84) {
      const triangles = new DataView(buf.buffer, buf.byteOffset, buf.byteLength).getUint32(80, true);
      if (84 + triangles * 50 === buf.length) return { kind: "stl" };
    }
    if (looksTga(buf) && (lowerName.endsWith(".tga") || lowerName.endsWith(".icb") || buf[1] === 0)) {
      if (lowerName.endsWith(".tga") || (buf[2] >= 2 && buf[12])) return { kind: "tga" };
    }
    if (!looksText(buf)) return { kind: "unknown" };
    const text = decodeText(buf).replace(/^\uFEFF/, "");
    const trimmed = text.trimStart();
    if (trimmed.startsWith("{\\rtf")) return { kind: "rtf" };
    if (/^(<\?xml|<svg[\s>])/i.test(trimmed) && /<svg[\s>]/i.test(trimmed)) return { kind: "svg" };
    if (/^solid\s/i.test(trimmed) && /facet\s+normal/i.test(trimmed)) return { kind: "stl" };
    if (/^ply\b/i.test(trimmed)) return { kind: "ply", text };
    if (/^\s*0\s*[\r\n]+\s*SECTION/i.test(trimmed) || lowerName.endsWith(".dxf")) {
      if (/SECTION/i.test(trimmed) && /ENDSEC/i.test(trimmed)) return { kind: "dxf" };
    }
    if ((/^\s*(v|vn|vt|f|o|g)\s/m.test(trimmed) && /^\s*f\s+\d/m.test(trimmed)) || lowerName.endsWith(".obj")) {
      if (/^\s*f\s+\d/m.test(trimmed)) return { kind: "obj" };
    }
    if (/^WEBVTT\b/.test(trimmed)) return { kind: "vtt", text };
    if (/^\d+\s*\n\d{2}:\d{2}:\d{2},\d{3}\s+-->/.test(trimmed) || lowerName.endsWith(".srt")) return { kind: "srt", text };
    if (/^BEGIN:VCALENDAR/i.test(trimmed)) return { kind: "ics", text };
    if (/^BEGIN:VCARD/i.test(trimmed)) return { kind: "vcf", text };
    if (/^From /m.test(trimmed) && /^From:/im.test(trimmed) && lowerName.endsWith(".mbox")) return { kind: "mbox", text };
    if (/^(From|Return-Path|Received|MIME-Version):/im.test(trimmed) && /\n\n/.test(text)) return { kind: "eml", text };
    if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (parsed && parsed.asset && parsed.meshes) return { kind: "gltf", text };
        return { kind: "json", text };
      } catch (error) {
        if (trimmed.includes("\n{") || lowerName.endsWith(".ndjson") || lowerName.endsWith(".jsonl")) {
          try {
            window.PieFormats.parseNdjson(trimmed);
            return { kind: "ndjson", text };
          } catch (inner) {
            /* keep looking */
          }
        }
      }
    }
    if (/^<!DOCTYPE html/i.test(trimmed) || /^<html[\s>]/i.test(trimmed)) return { kind: "html", text };
    if (/<FictionBook[\s>]/i.test(trimmed) || lowerName.endsWith(".fb2")) return { kind: "fb2", text };
    if (/<gpx[\s>]/i.test(trimmed)) return { kind: "gpx", text };
    if (/<kml[\s>]/i.test(trimmed)) return { kind: "kml", text };
    if (trimmed.startsWith("<?xml") || (trimmed.startsWith("<") && /<\/[A-Za-z]/.test(trimmed))) return { kind: "xml", text };
    if (lowerName.endsWith(".tsv") || (trimmed.includes("\t") && trimmed.includes("\n") && !trimmed.includes(",") && !trimmed.includes("<"))) {
      return { kind: "tsv", text };
    }
    if (lowerName.endsWith(".toml") || (/^[A-Za-z0-9_.-]+\s*=\s*.+/m.test(trimmed) && !trimmed.includes("{") && lowerName.endsWith(".toml"))) {
      return { kind: "toml", text };
    }
    if (lowerName.endsWith(".yaml") || lowerName.endsWith(".yml") || (/^[A-Za-z0-9_-]+:\s+\S/m.test(trimmed) && !trimmed.includes("{") && (lowerName.endsWith(".yaml") || lowerName.endsWith(".yml")))) {
      return { kind: "yaml", text };
    }
    if (lowerName.endsWith(".csv") || (trimmed.includes(",") && trimmed.includes("\n") && !trimmed.includes("<"))) {
      return { kind: "csv", text };
    }
    if (lowerName.endsWith(".md") || lowerName.endsWith(".markdown")) return { kind: "md", text };
    if (lowerName.endsWith(".html") || lowerName.endsWith(".htm")) return { kind: "html", text };
    if (lowerName.endsWith(".json")) return { kind: "json", text };
    if (lowerName.endsWith(".xml")) return { kind: "xml", text };
    if (lowerName.endsWith(".svg")) return { kind: "svg", text };
    return { kind: "txt", text };
  }

  function xmlText(xml) {
    return String(xml || "")
      .replace(/<w:tab\b[^/]*\/>/g, "\t")
      .replace(/<w:br\b[^/]*\/>/g, "\n")
      .replace(/<\/w:p>/g, "\n")
      .replace(/<\/a:p>/g, "\n")
      .replace(/<text:line-break\b[^/]*\/>/g, "\n")
      .replace(/<\/text:p>/g, "\n")
      .replace(/<[^>]+>/g, "")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  function stripRtf(text) {
    return String(text || "")
      .replace(/\\'[0-9a-fA-F]{2}/g, " ")
      .replace(/\\[a-z]+-?\d* ?/gi, "")
      .replace(/[{}]/g, "")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  function stripHtml(text) {
    const doc = new DOMParser().parseFromString(String(text || ""), "text/html");
    doc.querySelectorAll("script,style,noscript,iframe,object,embed").forEach((node) => node.remove());
    return (doc.body && doc.body.textContent ? doc.body.textContent : "").replace(/\n{3,}/g, "\n\n").trim();
  }

  function csvRows(text) {
    const rows = [];
    let row = [];
    let cell = "";
    let quoted = false;
    const src = String(text || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    for (let i = 0; i < src.length; i += 1) {
      const ch = src[i];
      if (quoted) {
        if (ch === '"' && src[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else if (ch === '"') quoted = false;
        else cell += ch;
      } else if (ch === '"') quoted = true;
      else if (ch === ",") {
        row.push(cell);
        cell = "";
      } else if (ch === "\n") {
        row.push(cell);
        rows.push(row);
        row = [];
        cell = "";
      } else cell += ch;
    }
    if (cell || row.length) {
      row.push(cell);
      rows.push(row);
    }
    return rows.filter((item) => item.some((value) => value !== ""));
  }

  function rowsToCsv(rows) {
    return rows
      .map((row) =>
        row
          .map((value) => {
            const text = String(value ?? "");
            return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
          })
          .join(",")
      )
      .join("\n");
  }

  function sanitizeSvg(text) {
    const doc = new DOMParser().parseFromString(String(text || ""), "image/svg+xml");
    if (doc.querySelector("parsererror")) throw new Error("This SVG could not be read.");
    doc.querySelectorAll("script, foreignObject, iframe, object, embed, style, set, animate, animateTransform, animateMotion, animateColor, discard, handler").forEach((node) => node.remove());
    doc.querySelectorAll("*").forEach((node) => {
      [...node.attributes].forEach((attr) => {
        const name = attr.name.toLowerCase();
        const value = String(attr.value || "");
        if (
          name.startsWith("on")
          || name === "style" && /javascript:|expression\s*\(|url\s*\(\s*['"]?\s*javascript:/i.test(value)
          || /javascript:/i.test(value)
          || (name === "href" || name === "xlink:href") && /^\s*javascript:/i.test(value)
        ) {
          node.removeAttribute(attr.name);
        }
      });
    });
    const svg = doc.documentElement;
    if (!svg || svg.nodeName.toLowerCase() !== "svg") throw new Error("This SVG could not be read.");
    if (!svg.getAttribute("xmlns")) svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    return new XMLSerializer().serializeToString(svg);
  }

  function canvasToBlob(canvas, type, quality) {
    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error("This browser could not write that image type."));
      }, type, quality);
    });
  }

  function fitCanvas(width, height) {
    let w = Math.max(1, Math.round(width));
    let h = Math.max(1, Math.round(height));
    if (w > MAX_CANVAS || h > MAX_CANVAS) {
      const scale = Math.min(MAX_CANVAS / w, MAX_CANVAS / h);
      w = Math.max(1, Math.round(w * scale));
      h = Math.max(1, Math.round(h * scale));
    }
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    return canvas;
  }

  async function bitmapFromBlob(blob) {
    if (typeof createImageBitmap === "function") {
      try {
        return await createImageBitmap(blob, { imageOrientation: "from-image" });
      } catch (error) {
        /* fall through */
      }
    }
    const url = URL.createObjectURL(blob);
    try {
      const image = await new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error("This image could not be decoded."));
        img.src = url;
      });
      return image;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function rasterizeSvg(text) {
    const clean = sanitizeSvg(text);
    const blob = new Blob([clean], { type: "image/svg+xml" });
    const image = await bitmapFromBlob(blob);
    const width = image.width || image.naturalWidth || 1024;
    const height = image.height || image.naturalHeight || 1024;
    const canvas = fitCanvas(width, height);
    const ctx = canvas.getContext("2d");
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    if (image.close) image.close();
    return canvas;
  }

  function encodeBmp(canvas) {
    const ctx = canvas.getContext("2d");
    const { width, height } = canvas;
    const pixels = ctx.getImageData(0, 0, width, height).data;
    const rowSize = Math.ceil((width * 3) / 4) * 4;
    const pixelSize = rowSize * height;
    const buf = new ArrayBuffer(54 + pixelSize);
    const view = new DataView(buf);
    const out = new Uint8Array(buf);
    out[0] = 0x42;
    out[1] = 0x4d;
    view.setUint32(2, 54 + pixelSize, true);
    view.setUint32(10, 54, true);
    view.setUint32(14, 40, true);
    view.setInt32(18, width, true);
    view.setInt32(22, height, true);
    view.setUint16(26, 1, true);
    view.setUint16(28, 24, true);
    view.setUint32(34, pixelSize, true);
    let p = 54;
    for (let y = height - 1; y >= 0; y -= 1) {
      for (let x = 0; x < width; x += 1) {
        const i = (y * width + x) * 4;
        out[p] = pixels[i + 2];
        out[p + 1] = pixels[i + 1];
        out[p + 2] = pixels[i];
        p += 3;
      }
      p += rowSize - width * 3;
    }
    return new Blob([buf], { type: "image/bmp" });
  }

  async function encodeIco(canvas) {
    const png = new Uint8Array(await (await canvasToBlob(canvas, "image/png")).arrayBuffer());
    const buf = new ArrayBuffer(22 + png.length);
    const view = new DataView(buf);
    const out = new Uint8Array(buf);
    view.setUint16(2, 1, true);
    view.setUint16(4, 1, true);
    out[6] = canvas.width >= 256 ? 0 : canvas.width;
    out[7] = canvas.height >= 256 ? 0 : canvas.height;
    view.setUint16(10, 1, true);
    view.setUint16(12, 32, true);
    view.setUint32(14, png.length, true);
    view.setUint32(18, 22, true);
    out.set(png, 22);
    return new Blob([buf], { type: "image/x-icon" });
  }

  function encodeGif(canvas) {
    const ctx = canvas.getContext("2d");
    const { width, height } = canvas;
    const pixels = ctx.getImageData(0, 0, width, height).data;
    const palette = [];
    const index = new Uint8Array(width * height);
    const seen = new Map();
    for (let i = 0, p = 0; i < pixels.length; i += 4, p += 1) {
      const key = (pixels[i] << 16) | (pixels[i + 1] << 8) | pixels[i + 2];
      let found = seen.get(key);
      if (found === undefined) {
        if (palette.length < 256) {
          found = palette.length;
          palette.push(pixels[i], pixels[i + 1], pixels[i + 2]);
          seen.set(key, found);
        } else {
          found = 0;
          let best = 1e9;
          for (let c = 0; c < 256; c += 1) {
            const dr = pixels[i] - palette[c * 3];
            const dg = pixels[i + 1] - palette[c * 3 + 1];
            const db = pixels[i + 2] - palette[c * 3 + 2];
            const dist = dr * dr + dg * dg + db * db;
            if (dist < best) {
              best = dist;
              found = c;
            }
          }
        }
      }
      index[p] = found;
    }
    while (palette.length < 256 * 3) palette.push(0);
    const minCode = 8;
    const clear = 1 << minCode;
    const end = clear + 1;
    let codeSize = minCode + 1;
    let nextCode = end + 1;
    const dict = new Map();
    const bytes = [];
    let buf = 0;
    let bits = 0;
    function write(code) {
      buf |= code << bits;
      bits += codeSize;
      while (bits >= 8) {
        bytes.push(buf & 255);
        buf >>= 8;
        bits -= 8;
      }
    }
    function resetDict() {
      dict.clear();
      codeSize = minCode + 1;
      nextCode = end + 1;
    }
    write(clear);
    resetDict();
    let prefix = index[0];
    for (let i = 1; i < index.length; i += 1) {
      const k = index[i];
      const key = (prefix << 8) | k;
      if (dict.has(key)) {
        prefix = dict.get(key);
      } else {
        write(prefix);
        if (nextCode < 4096) {
          dict.set(key, nextCode);
          nextCode += 1;
          if (nextCode === 1 << codeSize && codeSize < 12) codeSize += 1;
        } else {
          write(clear);
          resetDict();
        }
        prefix = k;
      }
    }
    write(prefix);
    write(end);
    if (bits) bytes.push(buf & 255);
    const out = [];
    function pushStr(str) {
      for (let i = 0; i < str.length; i += 1) out.push(str.charCodeAt(i));
    }
    function push16(n) {
      out.push(n & 255, (n >> 8) & 255);
    }
    pushStr("GIF89a");
    push16(width);
    push16(height);
    out.push(0xf7, 0, 0);
    for (let i = 0; i < palette.length; i += 1) out.push(palette[i]);
    out.push(0x2c);
    push16(0);
    push16(0);
    push16(width);
    push16(height);
    out.push(0, minCode);
    for (let i = 0; i < bytes.length; ) {
      const size = Math.min(255, bytes.length - i);
      out.push(size);
      for (let j = 0; j < size; j += 1) out.push(bytes[i + j]);
      i += size;
    }
    out.push(0, 0x3b);
    return new Blob([new Uint8Array(out)], { type: "image/gif" });
  }

  function wrapPdfText(text, font, size, maxWidth) {
    const lines = [];
    String(text || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n").forEach((raw) => {
      const words = raw.split(/\s+/);
      let line = "";
      words.forEach((word) => {
        const next = line ? `${line} ${word}` : word;
        if (font.widthOfTextAtSize(next, size) <= maxWidth) line = next;
        else {
          if (line) lines.push(line);
          line = word;
        }
      });
      lines.push(line);
    });
    return lines;
  }

  function plainPdfTextError(error) {
    const message = String((error && error.message) || "");
    if (/WinAnsi|cannot encode/i.test(message)) {
      return new Error("This page cannot put some characters into a PDF.");
    }
    return error instanceof Error ? error : new Error("The PDF could not be made.");
  }

  async function textToPdf(text) {
    if (!window.PDFLib) throw new Error("The PDF writer did not load.");
    try {
      const { PDFDocument, StandardFonts, rgb } = window.PDFLib;
      const doc = await PDFDocument.create();
      const font = await doc.embedFont(StandardFonts.TimesRoman);
      const size = 12;
      const margin = 54;
      const pageWidth = 612;
      const pageHeight = 792;
      const maxWidth = pageWidth - margin * 2;
      const lines = wrapPdfText(text, font, size, maxWidth);
      let page = doc.addPage([pageWidth, pageHeight]);
      let y = pageHeight - margin;
      lines.forEach((line) => {
        if (y < margin) {
          page = doc.addPage([pageWidth, pageHeight]);
          y = pageHeight - margin;
        }
        page.drawText(line || " ", { x: margin, y, size, font, color: rgb(0.07, 0.08, 0.09) });
        y -= 16;
      });
      const bytes = await doc.save();
      return new Blob([bytes], { type: "application/pdf" });
    } catch (error) {
      throw plainPdfTextError(error);
    }
  }

  async function canvasToPdf(canvas) {
    if (!window.PDFLib) throw new Error("The PDF writer did not load.");
    const png = await canvasToBlob(canvas, "image/png");
    const { PDFDocument } = window.PDFLib;
    const doc = await PDFDocument.create();
    const image = await doc.embedPng(await png.arrayBuffer());
    const page = doc.addPage([image.width, image.height]);
    page.drawImage(image, { x: 0, y: 0, width: image.width, height: image.height });
    const bytes = await doc.save();
    return new Blob([bytes], { type: "application/pdf" });
  }

  async function imagesToPdf(canvases) {
    if (!window.PDFLib) throw new Error("The PDF writer did not load.");
    const { PDFDocument } = window.PDFLib;
    const doc = await PDFDocument.create();
    for (let i = 0; i < canvases.length; i += 1) {
      const png = await canvasToBlob(canvases[i], "image/png");
      const image = await doc.embedPng(await png.arrayBuffer());
      const page = doc.addPage([image.width, image.height]);
      page.drawImage(image, { x: 0, y: 0, width: image.width, height: image.height });
    }
    const bytes = await doc.save();
    return new Blob([bytes], { type: "application/pdf" });
  }

  function ensurePdfJs() {
    if (!window.pdfjsLib) throw new Error("The PDF reader did not load.");
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = "pdf.worker.min.js";
    return window.pdfjsLib;
  }

  async function loadPdf(buf) {
    const pdfjsLib = ensurePdfJs();
    const task = pdfjsLib.getDocument({
      data: buf.slice(0),
      isEvalSupported: false,
      disableAutoFetch: true,
      disableStream: true,
      useSystemFonts: true,
    });
    return task.promise;
  }

  async function pdfToText(buf) {
    const pdf = await loadPdf(buf);
    const parts = [];
    for (let i = 1; i <= pdf.numPages; i += 1) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      const line = content.items.map((item) => item.str || "").join(" ").replace(/\s+/g, " ").trim();
      parts.push(line);
    }
    return parts.join("\n\n").trim();
  }

  async function pdfToCanvases(buf) {
    const pdf = await loadPdf(buf);
    const canvases = [];
    const limit = Math.min(pdf.numPages, MAX_PDF_PAGES);
    for (let i = 1; i <= limit; i += 1) {
      const page = await pdf.getPage(i);
      const viewport = page.getViewport({ scale: 2 });
      const canvas = fitCanvas(viewport.width, viewport.height);
      const scale = canvas.width / viewport.width;
      const scaled = page.getViewport({ scale: 2 * scale });
      canvas.width = Math.max(1, Math.round(scaled.width));
      canvas.height = Math.max(1, Math.round(scaled.height));
      await page.render({ canvasContext: canvas.getContext("2d"), viewport: scaled }).promise;
      canvases.push(canvas);
    }
    return { canvases, pageCount: pdf.numPages };
  }

  async function mergePdfs(buffers) {
    if (!window.PDFLib) throw new Error("The PDF writer did not load.");
    const { PDFDocument } = window.PDFLib;
    const out = await PDFDocument.create();
    for (let i = 0; i < buffers.length; i += 1) {
      const src = await PDFDocument.load(buffers[i], { ignoreEncryption: false, updateMetadata: false });
      stripPdfScripts(src);
      const pages = await out.copyPages(src, src.getPageIndices());
      pages.forEach((page) => out.addPage(page));
    }
    const bytes = await out.save();
    return new Blob([bytes], { type: "application/pdf" });
  }

  function stripPdfScripts(doc) {
    try {
      const catalog = doc.catalog;
      if (!catalog || !window.PDFLib) return;
      const { PDFName } = window.PDFLib;
      ["OpenAction", "AA", "JavaScript"].forEach((key) => {
        try {
          catalog.delete(PDFName.of(key));
        } catch (error) {
          /* ignore */
        }
      });
    } catch (error) {
      /* ignore */
    }
  }

  function encodeWav(audio) {
    const channels = audio.numberOfChannels;
    const rate = audio.sampleRate;
    const length = audio.length;
    const bytes = length * channels * 2;
    const buf = new ArrayBuffer(44 + bytes);
    const view = new DataView(buf);
    function writeStr(offset, str) {
      for (let i = 0; i < str.length; i += 1) view.setUint8(offset + i, str.charCodeAt(i));
    }
    writeStr(0, "RIFF");
    view.setUint32(4, 36 + bytes, true);
    writeStr(8, "WAVE");
    writeStr(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, channels, true);
    view.setUint32(24, rate, true);
    view.setUint32(28, rate * channels * 2, true);
    view.setUint16(32, channels * 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, "data");
    view.setUint32(40, bytes, true);
    let offset = 44;
    const mixed = [];
    for (let c = 0; c < channels; c += 1) mixed.push(audio.getChannelData(c));
    for (let i = 0; i < length; i += 1) {
      for (let c = 0; c < channels; c += 1) {
        const sample = Math.max(-1, Math.min(1, mixed[c][i]));
        view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
        offset += 2;
      }
    }
    return new Blob([buf], { type: "audio/wav" });
  }

  async function decodeAudio(buf) {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    try {
      return await ctx.decodeAudioData(buf.slice(0));
    } finally {
      ctx.close();
    }
  }

  function loadMedia(file, kind) {
    return new Promise((resolve, reject) => {
      const el = document.createElement(kind);
      const url = URL.createObjectURL(file);
      el.preload = "auto";
      el.muted = true;
      el.playsInline = true;
      el.onloadeddata = () => resolve({ el, url });
      el.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("This media file could not be decoded in the browser."));
      };
      el.src = url;
    });
  }

  async function videoFrame(file) {
    const { el, url } = await loadMedia(file, "video");
    try {
      if (el.readyState < 2) {
        await new Promise((resolve, reject) => {
          el.onloadeddata = resolve;
          el.onerror = () => reject(new Error("This video could not be decoded."));
        });
      }
      el.currentTime = Math.min(0.1, (el.duration || 1) / 4);
      await new Promise((resolve) => {
        el.onseeked = resolve;
        setTimeout(resolve, 400);
      });
      const canvas = fitCanvas(el.videoWidth || 640, el.videoHeight || 360);
      canvas.getContext("2d").drawImage(el, 0, 0, canvas.width, canvas.height);
      return canvas;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function videoToWebm(file) {
    if (typeof MediaRecorder !== "function") throw new Error("This browser cannot write WebM video.");
    const { el, url } = await loadMedia(file, "video");
    try {
      await el.play();
      const stream = el.captureStream ? el.captureStream() : el.mozCaptureStream && el.mozCaptureStream();
      if (!stream) throw new Error("This browser cannot recapture that video.");
      const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
        ? "video/webm;codecs=vp9"
        : MediaRecorder.isTypeSupported("video/webm")
          ? "video/webm"
          : "";
      if (!mime) throw new Error("This browser cannot write WebM video.");
      const chunks = [];
      const recorder = new MediaRecorder(stream, { mimeType: mime });
      const done = new Promise((resolve, reject) => {
        recorder.ondataavailable = (event) => {
          if (event.data && event.data.size) chunks.push(event.data);
        };
        recorder.onerror = () => reject(new Error("WebM recording failed."));
        recorder.onstop = () => resolve();
      });
      recorder.start();
      await new Promise((resolve) => {
        el.onended = resolve;
        setTimeout(resolve, Math.min(20000, ((el.duration || 8) + 1) * 1000));
      });
      recorder.stop();
      el.pause();
      await done;
      return new Blob(chunks, { type: "video/webm" });
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  function parseStl(buf) {
    if (buf.length >= 84) {
      const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
      const count = view.getUint32(80, true);
      if (84 + count * 50 === buf.length) {
        const triangles = [];
        let offset = 84;
        for (let i = 0; i < count; i += 1) {
          offset += 12;
          const tri = [];
          for (let v = 0; v < 3; v += 1) {
            tri.push([view.getFloat32(offset, true), view.getFloat32(offset + 4, true), view.getFloat32(offset + 8, true)]);
            offset += 12;
          }
          offset += 2;
          triangles.push(tri);
        }
        return triangles;
      }
    }
    const text = decodeText(buf);
    const triangles = [];
    const verts = [];
    text.split(/\n/).forEach((line) => {
      const match = line.trim().match(/^vertex\s+([^\s]+)\s+([^\s]+)\s+([^\s]+)/i);
      if (match) verts.push([Number(match[1]), Number(match[2]), Number(match[3])]);
      if (verts.length === 3) {
        triangles.push(verts.splice(0, 3));
      }
    });
    if (!triangles.length) throw new Error("This STL file has no triangles.");
    return triangles;
  }

  function stlFromTriangles(triangles) {
    const lines = ["solid pie"];
    triangles.forEach((tri) => {
      lines.push("  facet normal 0 0 0", "    outer loop");
      tri.forEach((v) => lines.push(`      vertex ${v[0]} ${v[1]} ${v[2]}`));
      lines.push("    endloop", "  endfacet");
    });
    lines.push("endsolid pie");
    return new Blob([lines.join("\n")], { type: "model/stl" });
  }

  function parseObj(text) {
    const vertices = [];
    const faces = [];
    String(text || "").split(/\n/).forEach((line) => {
      const parts = line.trim().split(/\s+/);
      if (parts[0] === "v" && parts.length >= 4) vertices.push([Number(parts[1]), Number(parts[2]), Number(parts[3])]);
      if (parts[0] === "f" && parts.length >= 4) {
        const idx = parts.slice(1).map((part) => Number(part.split("/")[0]) - 1);
        for (let i = 1; i < idx.length - 1; i += 1) faces.push([idx[0], idx[i], idx[i + 1]]);
      }
    });
    const triangles = faces
      .map((face) => face.map((i) => vertices[i]))
      .filter((tri) => tri.every((v) => v && v.every((n) => Number.isFinite(n))));
    if (!triangles.length) throw new Error("This OBJ file has no faces.");
    return { vertices, triangles };
  }

  function objFromTriangles(triangles) {
    const lines = ["# Pie Inc."];
    let index = 1;
    triangles.forEach((tri) => {
      tri.forEach((v) => lines.push(`v ${v[0]} ${v[1]} ${v[2]}`));
      lines.push(`f ${index} ${index + 1} ${index + 2}`);
      index += 3;
    });
    return new Blob([lines.join("\n")], { type: "text/plain" });
  }

  function parseDxf(text) {
    const lines = String(text || "").replace(/\r\n/g, "\n").split("\n");
    const pairs = [];
    for (let i = 0; i + 1 < lines.length; i += 2) {
      pairs.push([lines[i].trim(), lines[i + 1].trim()]);
    }
    const shapes = [];
    let i = 0;
    while (i < pairs.length) {
      const [code, value] = pairs[i];
      if (code === "0" && value === "LINE") {
        const ent = { type: "LINE" };
        i += 1;
        while (i < pairs.length && pairs[i][0] !== "0") {
          if (pairs[i][0] === "10") ent.x1 = Number(pairs[i][1]);
          if (pairs[i][0] === "20") ent.y1 = Number(pairs[i][1]);
          if (pairs[i][0] === "11") ent.x2 = Number(pairs[i][1]);
          if (pairs[i][0] === "21") ent.y2 = Number(pairs[i][1]);
          i += 1;
        }
        shapes.push(ent);
        continue;
      }
      if (code === "0" && value === "CIRCLE") {
        const ent = { type: "CIRCLE" };
        i += 1;
        while (i < pairs.length && pairs[i][0] !== "0") {
          if (pairs[i][0] === "10") ent.x = Number(pairs[i][1]);
          if (pairs[i][0] === "20") ent.y = Number(pairs[i][1]);
          if (pairs[i][0] === "40") ent.r = Number(pairs[i][1]);
          i += 1;
        }
        shapes.push(ent);
        continue;
      }
      if (code === "0" && (value === "LWPOLYLINE" || value === "POLYLINE")) {
        const pts = [];
        i += 1;
        let x = null;
        while (i < pairs.length && pairs[i][0] !== "0") {
          if (pairs[i][0] === "10") x = Number(pairs[i][1]);
          if (pairs[i][0] === "20" && x !== null) {
            pts.push([x, Number(pairs[i][1])]);
            x = null;
          }
          i += 1;
        }
        if (pts.length) shapes.push({ type: "POLY", pts });
        continue;
      }
      i += 1;
    }
    if (!shapes.length) throw new Error("This DXF has no lines, circles, or polylines this page can draw.");
    return shapes;
  }

  function dxfBounds(shapes) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    function see(x, y) {
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
    shapes.forEach((shape) => {
      if (shape.type === "LINE") {
        see(shape.x1, shape.y1);
        see(shape.x2, shape.y2);
      } else if (shape.type === "CIRCLE") {
        see(shape.x - shape.r, shape.y - shape.r);
        see(shape.x + shape.r, shape.y + shape.r);
      } else shape.pts.forEach((pt) => see(pt[0], pt[1]));
    });
    if (!Number.isFinite(minX)) return { minX: 0, minY: 0, maxX: 100, maxY: 100 };
    return { minX, minY, maxX, maxY };
  }

  function dxfToSvg(shapes) {
    const box = dxfBounds(shapes);
    const pad = 8;
    const width = Math.max(1, box.maxX - box.minX);
    const height = Math.max(1, box.maxY - box.minY);
    const parts = [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box.minX - pad} ${-(box.maxY + pad)} ${width + pad * 2} ${height + pad * 2}" fill="none" stroke="#121417" stroke-width="${Math.max(width, height) / 400}">`,
    ];
    shapes.forEach((shape) => {
      if (shape.type === "LINE") {
        parts.push(`<line x1="${shape.x1}" y1="${-shape.y1}" x2="${shape.x2}" y2="${-shape.y2}"/>`);
      } else if (shape.type === "CIRCLE") {
        parts.push(`<circle cx="${shape.x}" cy="${-shape.y}" r="${shape.r}"/>`);
      } else {
        const d = shape.pts.map((pt, idx) => `${idx ? "L" : "M"} ${pt[0]} ${-pt[1]}`).join(" ");
        parts.push(`<path d="${d}"/>`);
      }
    });
    parts.push("</svg>");
    return parts.join("");
  }

  function dxfToCanvas(shapes) {
    const box = dxfBounds(shapes);
    const width = Math.max(1, box.maxX - box.minX);
    const height = Math.max(1, box.maxY - box.minY);
    const scale = Math.min(1200 / width, 1200 / height, 8);
    const canvas = fitCanvas(width * scale + 24, height * scale + 24);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--card").trim() || "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue("--ink").trim() || "#121417";
    ctx.lineWidth = 1.5;
    ctx.save();
    ctx.translate(12, canvas.height - 12);
    ctx.scale(scale, -scale);
    ctx.translate(-box.minX, -box.minY);
    shapes.forEach((shape) => {
      ctx.beginPath();
      if (shape.type === "LINE") {
        ctx.moveTo(shape.x1, shape.y1);
        ctx.lineTo(shape.x2, shape.y2);
      } else if (shape.type === "CIRCLE") {
        ctx.arc(shape.x, shape.y, shape.r, 0, Math.PI * 2);
      } else {
        shape.pts.forEach((pt, idx) => (idx ? ctx.lineTo(pt[0], pt[1]) : ctx.moveTo(pt[0], pt[1])));
      }
      ctx.stroke();
    });
    ctx.restore();
    return canvas;
  }

  async function officeText(kind, buf, readyFiles) {
    const files = readyFiles || await readZip(buf);
    if (kind === "docx" || kind === "docm") return xmlText(new TextDecoder("utf-8").decode(files["word/document.xml"] || new Uint8Array()));
    if (kind === "odt") return xmlText(new TextDecoder("utf-8").decode(files["content.xml"] || new Uint8Array()));
    if (kind === "odp") return window.PieFormats.odpText(new TextDecoder("utf-8").decode(files["content.xml"] || new Uint8Array()));
    if (kind === "ods") {
      const rows = window.PieFormats.odsRows(new TextDecoder("utf-8").decode(files["content.xml"] || new Uint8Array()));
      return { text: rows.map((row) => row.join("\t")).join("\n"), rows };
    }
    if (kind === "pptx" || kind === "pptm") {
      const slides = Object.keys(files)
        .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
      return slides.map((name, idx) => `Slide ${idx + 1}\n${xmlText(new TextDecoder("utf-8").decode(files[name]))}`).join("\n\n");
    }
    if (kind === "xlsx" || kind === "xlsm") {
      const shared = [];
      if (files["xl/sharedStrings.xml"]) {
        const xml = new TextDecoder("utf-8").decode(files["xl/sharedStrings.xml"]);
        xml.replace(/<si\b[^>]*>([\s\S]*?)<\/si>/g, (_, inner) => {
          shared.push(xmlText(inner));
          return "";
        });
      }
      const sheets = Object.keys(files)
        .filter((name) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(name))
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
      const rows = [];
      const maxSheetRows = 20000;
      const maxSheetCols = 256;
      function colFromRef(ref) {
        const match = String(ref || "").toUpperCase().match(/^([A-Z]+)/);
        if (!match) return -1;
        let n = 0;
        for (let i = 0; i < match[1].length; i += 1) n = n * 26 + (match[1].charCodeAt(i) - 64);
        return n - 1;
      }
      function cellValue(attrs, inner) {
        const typeMatch = String(attrs || "").match(/\bt="([^"]*)"/);
        const type = typeMatch ? typeMatch[1] : "";
        if (type === "inlineStr") return xmlText(inner);
        const valueMatch = String(inner || "").match(/<v\b[^>]*>([\s\S]*?)<\/v>/);
        let value = valueMatch ? valueMatch[1] : xmlText(inner);
        if (type === "s") {
          const idx = Number(value);
          value = shared[idx] != null ? shared[idx] : "";
        }
        return value;
      }
      function readSheetCells(fragment) {
        const cells = [];
        let autoCol = 0;
        String(fragment || "").replace(/<(?:\w+:)?c\b([^>]*)\/>|<(?:\w+:)?c\b([^>]*)>([\s\S]*?)<\/(?:\w+:)?c>/g, (_, emptyAttrs, attrs, inner) => {
          const attr = emptyAttrs || attrs || "";
          const refMatch = attr.match(/\br="([^"]+)"/);
          const col = refMatch ? colFromRef(refMatch[1]) : autoCol;
          autoCol = (col >= 0 ? col : autoCol) + 1;
          if (col < 0 || col >= maxSheetCols) return "";
          cells[col] = emptyAttrs != null && inner == null ? "" : cellValue(attr, inner || "");
          return "";
        });
        if (!cells.length) return [];
        const row = [];
        for (let i = 0; i < cells.length; i += 1) row.push(cells[i] == null ? "" : cells[i]);
        return row;
      }
      sheets.forEach((name) => {
        const xml = new TextDecoder("utf-8").decode(files[name]);
        let sheetRows = 0;
        if (/<(?:\w+:)?row\b/.test(xml)) {
          xml.replace(/<(?:\w+:)?row\b([^>]*)\/>|<(?:\w+:)?row\b([^>]*)>([\s\S]*?)<\/(?:\w+:)?row>/g, (_, emptyAttrs, attrs, inner) => {
            if (sheetRows >= maxSheetRows) return "";
            const row = readSheetCells(inner || "");
            if (row.some((value) => value !== "")) {
              rows.push(row);
              sheetRows += 1;
            }
            return "";
          });
        } else {
          const grid = [];
          xml.replace(/<(?:\w+:)?c\b([^>]*)\/>|<(?:\w+:)?c\b([^>]*)>([\s\S]*?)<\/(?:\w+:)?c>/g, (_, emptyAttrs, attrs, inner) => {
            const attr = emptyAttrs || attrs || "";
            const refMatch = attr.match(/\br="([^"]+)"/);
            const ref = refMatch ? refMatch[1] : "";
            const col = colFromRef(ref);
            const rowNum = Number((String(ref).match(/(\d+)$/) || [])[1] || 0);
            if (col < 0 || col >= maxSheetCols || rowNum < 1 || rowNum > maxSheetRows) return "";
            if (!grid[rowNum]) grid[rowNum] = [];
            grid[rowNum][col] = emptyAttrs != null && inner == null ? "" : cellValue(attr, inner || "");
            return "";
          });
          grid.forEach((row) => {
            if (!row) return;
            const filled = [];
            for (let i = 0; i < row.length; i += 1) filled.push(row[i] == null ? "" : row[i]);
            if (filled.some((value) => value !== "")) rows.push(filled);
          });
        }
      });
      return { text: rows.map((row) => row.join("\t")).join("\n"), rows };
    }
    throw new Error("This Office file could not be read.");
  }

  function target(id, note) {
    return { id, label: TYPE_LABEL[id] || id.toUpperCase(), note: note || "" };
  }

  function pdfImageNote(base) {
    if (current && current.pageCount > MAX_PDF_PAGES) {
      return `${base} Image export includes only the first ${MAX_PDF_PAGES} pages.`;
    }
    return base;
  }

  function isArchiveKind(kind) {
    return ARCHIVE_KINDS.includes(kind) || kind === "gz" || kind === "cbz";
  }

  function archiveJobNote(name, label, extra) {
    return `${name} is ${label}. Convert or list this archive, or choose a file inside to convert one item.${extra || ""}`;
  }

  function fileKindNote(fileName, info, extra) {
    const label = TYPE_LABEL[info.kind] || info.kind;
    if (isArchiveKind(info.kind)) return archiveJobNote(fileName, label, extra);
    return `${fileName} is ${label}. Only types this file can become are listed.${extra || ""}`;
  }

  async function rememberPdfPages(info) {
    if (!info || info.kind !== "pdf") return "";
    try {
      const pdf = await loadPdf(info.buf);
      info.pageCount = pdf.numPages;
      if (pdf.numPages > MAX_PDF_PAGES) {
        return ` This PDF has ${pdf.numPages} pages. Image export includes only the first ${MAX_PDF_PAGES} pages.`;
      }
    } catch (error) {
      info.pageCount = 0;
    }
    return "";
  }

  function setArchiveBack(visible) {
    if (archiveBackWrap) archiveBackWrap.hidden = !visible;
  }

  function syncMergeButton() {
    if (!mergeBtn) return;
    mergeBtn.disabled = mergeFiles.length < 2;
    if (mergeLabel) mergeLabel.textContent = mergeFiles.length ? "Add more PDFs" : "PDFs";
  }

  function imageTargets(kind, extraNote) {
    const imageNote = extraNote || "Re-encoding can change compression and drops camera metadata.";
    const list = [target("png"), target("jpeg", "JPEG has no transparency and uses lossy compression."), target("bmp"), target("gif", "GIF uses a limited color palette."), target("ico", "ICO stores a small icon-sized image."), target("pdf", "The image is placed on a PDF page at pixel size.")];
    if (webpOk) list.splice(2, 0, target("webp", imageNote));
    return list.filter((item) => item.id !== kind || kind === "jpeg" || kind === "png");
  }

  function archiveTargets() {
    return [
      target("txt", "The archive listing is written as text. Executables are left out."),
      target("json", "The archive listing is written as JSON."),
      target("zip", "Files are extracted into a new ZIP. Nested archives are not opened past one level."),
    ];
  }

  function targetsFor(kind) {
    const imageNote = "Re-encoding can change compression and drops camera metadata.";
    const layoutNote = "Layout or quality may change.";
    if (RASTER_KINDS.includes(kind) && kind !== "svg") {
      const note = kind === "raw"
        ? "This uses the embedded preview image, not a full RAW develop."
        : kind === "gif" || kind === "avif" || kind === "heic"
          ? "Only the first frame is kept, and camera metadata is dropped."
          : kind === "psd"
            ? "The flattened composite is used. Color may shift."
            : kind === "cur"
              ? "The cursor hotspot is dropped."
              : imageNote;
      return imageTargets(kind, note);
    }
    if (kind === "svg") {
      const list = [target("svg", "Scripts and event handlers are removed."), target("png", layoutNote), target("jpeg", layoutNote), target("pdf", layoutNote)];
      if (webpOk) list.splice(3, 0, target("webp", layoutNote));
      return list;
    }
    if (kind === "pdf") {
      return [
        target("png", pdfImageNote("Each page becomes an image. Fine text can look softer.")),
        target("jpeg", pdfImageNote("Each page becomes a JPEG image. Layout is flattened.")),
        target("txt", "Extracted text may not keep the original layout."),
        target("pdf", "Scripts are removed where the page can find them."),
      ];
    }
    if (TEXTISH_KINDS.includes(kind)) {
      const list = [target("txt"), target("pdf", "Text is placed on simple PDF pages. Original layout is not kept."), target("html", layoutNote)];
      if (kind === "csv" || kind === "json" || kind === "tsv" || kind === "ndjson") list.push(target("csv"), target("json", "JSON uses the first row as keys when converting from a table."));
      if (kind === "yaml" || kind === "toml") list.push(target("json"), target("yaml", "YAML is rewritten from the parsed data."));
      if (kind === "gpx" || kind === "kml" || kind === "ics" || kind === "vcf") list.push(target("csv"), target("json"));
      if (kind === "srt") list.push(target("vtt", "Timing is kept."), target("txt", "Cue text is kept and timing is dropped."));
      if (kind === "vtt") list.push(target("srt", "Timing is kept."), target("txt", "Cue text is kept and timing is dropped."));
      if (kind === "md") list.push(target("md"));
      if (kind === "html") list.push(target("html", "Scripts are removed."));
      if (kind === "eml" || kind === "mbox") list.push(target("html", "Remote content is left unloaded, and attachments are listed rather than opened."));
      return list.filter((item, idx, arr) => arr.findIndex((other) => other.id === item.id) === idx);
    }
    if (["docx", "docm", "odt", "pptx", "pptm", "odp", "doc", "ppt", "epub", "fb2"].includes(kind)) {
      const note = kind === "doc" || kind === "ppt"
        ? "Extracted text does not keep the original layout. Tables, headers, and pictures may be missing."
        : kind === "epub"
          ? "Chapter text is extracted. Scripts are removed, and layout will not match a reading app."
          : "Extracted text does not keep the original layout.";
      const list = [target("txt", note), target("pdf", "Extracted text is placed on simple PDF pages. Layout will change."), target("html", layoutNote)];
      if (kind === "epub") list.push(target("png", "The cover image is used when the book stores one."), target("jpeg", "The cover image is used when the book stores one."));
      return list;
    }
    if (["xlsx", "xlsm", "xls", "ods", "sqlite"].includes(kind)) {
      const note = kind === "sqlite" ? "One chosen table is exported, with a row cap." : "Sheets are flattened to rows of cell values. Macros are left out.";
      return [target("csv", note), target("txt", layoutNote), target("json", layoutNote), target("pdf", layoutNote)];
    }
    if (kind === "iwork") {
      return [target("txt", "A preview or extracted strings are used. Layout will not match Pages, Numbers, or Keynote."), target("pdf", layoutNote), target("jpeg", "A bundled preview is used when the file contains one.")];
    }
    if (kind === "cbz") {
      return [
        ...archiveTargets(),
        target("pdf", "Page images are placed on PDF pages in archive order."),
        target("png", "The first page image is converted."),
        target("jpeg", "The first page image is converted."),
      ];
    }
    if (ARCHIVE_KINDS.includes(kind) || kind === "gz") {
      return archiveTargets();
    }
    if (kind === "dxf") {
      return [target("svg", "Only lines, circles, and polylines are drawn."), target("png", layoutNote), target("pdf", layoutNote)];
    }
    if (kind === "stl") return [target("obj", "Triangle mesh is rewritten as OBJ."), target("stl")];
    if (kind === "obj") return [target("stl", "Faces are turned into STL triangles."), target("obj")];
    if (["3mf", "ply", "glb", "gltf"].includes(kind)) {
      return [target("stl", "Mesh geometry is rewritten as STL. Materials and animation are left out."), target("obj", "Mesh geometry is rewritten as OBJ.")];
    }
    if (AUDIO_KINDS.includes(kind)) {
      const note = kind === "amr" || kind === "caf" || kind === "alac"
        ? "The browser tries to decode this audio. If it cannot, conversion stops with a plain message."
        : "Audio is rewritten as uncompressed WAV. Tags are dropped.";
      return [target("wav", note)];
    }
    if (VIDEO_KINDS.includes(kind)) {
      const list = [
        target("png", "A still frame is taken from the video."),
        target("jpeg", "A still frame is taken from the video."),
        target("wav", "Only the audio track is kept, if the browser can decode it."),
      ];
      if (kind !== "webm") list.push(target("webm", kind === "mts" ? "Ordinary browsers often cannot play MPEG-TS. If this browser cannot decode the clip, conversion stops." : "The browser re-records the video. Quality and length may change."));
      return list;
    }
    return [];
  }

  async function canvasOutputs(canvas, kind, name) {
    if (kind === "png") return { blob: await canvasToBlob(canvas, "image/png"), filename: `${name}.png` };
    if (kind === "jpeg") return { blob: await canvasToBlob(canvas, "image/jpeg", 0.92), filename: `${name}.jpg` };
    if (kind === "webp") return { blob: await canvasToBlob(canvas, "image/webp", 0.92), filename: `${name}.webp` };
    if (kind === "bmp") return { blob: encodeBmp(canvas), filename: `${name}.bmp` };
    if (kind === "gif") return { blob: encodeGif(canvas), filename: `${name}.gif` };
    if (kind === "ico") return { blob: await encodeIco(canvas), filename: `${name}.ico` };
    if (kind === "pdf") return { blob: await canvasToPdf(canvas), filename: `${name}.pdf` };
    throw new Error("That image conversion is not available.");
  }

  const loadedScripts = {};
  function loadScript(src) {
    if (loadedScripts[src]) return loadedScripts[src];
    loadedScripts[src] = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = src;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error("A converter helper did not load."));
      document.head.appendChild(script);
    });
    return loadedScripts[src];
  }

  function canvasFromBitmap(bitmap) {
    const canvas = fitCanvas(bitmap.width || bitmap.naturalWidth, bitmap.height || bitmap.naturalHeight);
    canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    if (bitmap.close) bitmap.close();
    return canvas;
  }

  function checkImageSize(width, height) {
    if (window.PieFormats && typeof window.PieFormats.checkSize === "function") {
      window.PieFormats.checkSize(width, height);
      return;
    }
    if (!width || !height || width * height > 8192 * 8192) {
      throw new Error("This image is too large for this page to decode.");
    }
  }

  function u32beAt(buf, offset) {
    return ((buf[offset] << 24) | (buf[offset + 1] << 16) | (buf[offset + 2] << 8) | buf[offset + 3]) >>> 0;
  }

  function heicDeclaredSize(buf) {
    let found = null;
    function walk(start, end) {
      let offset = start;
      while (offset + 8 <= end && offset + 8 <= buf.length) {
        let size = u32beAt(buf, offset);
        const type = ascii(buf, offset + 4, 4);
        let header = 8;
        if (size === 1) {
          if (offset + 16 > end) break;
          if (u32beAt(buf, offset + 8)) break;
          size = u32beAt(buf, offset + 12);
          header = 16;
        } else if (size === 0) {
          size = end - offset;
        }
        if (size < header || offset + size > end) break;
        const content = offset + header;
        const boxEnd = offset + size;
        if (type === "meta") walk(content + 4, boxEnd);
        else if (type === "iprp" || type === "ipco" || type === "moov" || type === "trak" || type === "mdia" || type === "minf" || type === "stbl") {
          walk(content, boxEnd);
        } else if (type === "ispe" && content + 12 <= boxEnd) {
          const width = u32beAt(buf, content + 4);
          const height = u32beAt(buf, content + 8);
          checkImageSize(width, height);
          if (!found || width * height > found.width * found.height) found = { width, height };
        }
        offset += size;
      }
    }
    walk(0, buf.length);
    return found;
  }

  function tiffDeclaredSize(page) {
    const width = page && page.t256 ? page.t256[0] : page && page.width;
    const height = page && page.t257 ? page.t257[0] : page && page.height;
    checkImageSize(width, height);
    return { width, height };
  }

  function inflatePakoLimited(src, maxOut) {
    if (!window.pako || typeof window.pako.Inflate !== "function") {
      throw new Error("The TIFF decoder did not load.");
    }
    const chunks = [];
    let total = 0;
    let overflow = false;
    const inflator = new window.pako.Inflate({ chunkSize: 16 * 1024 });
    inflator.onData = (chunk) => {
      if (overflow) return;
      if (total + chunk.length > maxOut) {
        overflow = true;
        throw new Error("This TIFF unpacks to more than the page allows.");
      }
      total += chunk.length;
      chunks.push(chunk);
    };
    try {
      inflator.push(src, true);
    } catch (error) {
      if (overflow || /unpacks to more/.test(error && error.message)) {
        throw new Error("This TIFF unpacks to more than the page allows.");
      }
      throw error;
    }
    if (overflow || total > maxOut) throw new Error("This TIFF unpacks to more than the page allows.");
    if (inflator.err) throw new Error("This TIFF file could not be decoded.");
    const out = new Uint8Array(total);
    let offset = 0;
    chunks.forEach((chunk) => {
      out.set(chunk, offset);
      offset += chunk.length;
    });
    return out;
  }

  function installTiffInflateCap() {
    if (!window.UTIF || !window.UTIF.decode || !window.pako || window.UTIF.decode._pieInflateCapped) return;
    const decode = window.UTIF.decode;
    const originalDecompress = decode._decompress;
    let inflateBudget = MAX_BYTES;
    window.pako.inflate = function cappedTiffInflate(src) {
      return inflatePakoLimited(src, inflateBudget);
    };
    decode._decompress = function cappedDecompress(img, ifds, data, off, len, cmpr, tgt, toff, fo) {
      const previous = inflateBudget;
      const remaining = tgt && tgt.length ? Math.max(0, tgt.length - (toff || 0)) : 0;
      inflateBudget = remaining;
      try {
        return originalDecompress.apply(this, arguments);
      } finally {
        inflateBudget = previous;
      }
    };
    decode._pieInflateCapped = true;
  }

  async function rasterCanvas(kind, buf, file) {
    const formats = window.PieFormats;
    if (["jpeg", "png", "webp", "gif", "bmp", "ico", "avif", "cur"].includes(kind)) {
      try {
        return canvasFromBitmap(await bitmapFromBlob(file || new Blob([buf])));
      } catch (error) {
        if (kind !== "avif") throw error;
      }
    }
    if (kind === "heic" || kind === "avif") {
      const declared = heicDeclaredSize(buf);
      if (declared) checkImageSize(declared.width, declared.height);
      try {
        const bitmap = await bitmapFromBlob(new Blob([buf], { type: kind === "heic" ? "image/heic" : "image/avif" }));
        checkImageSize(bitmap.width || bitmap.naturalWidth, bitmap.height || bitmap.naturalHeight);
        return canvasFromBitmap(bitmap);
      } catch (error) {
        if (/too large for this page/.test(error && error.message)) throw error;
        await loadScript("libheif.js");
        const factory = window.libheif;
        if (typeof factory !== "function") throw new Error("The HEIC decoder did not load.");
        const lib = await factory();
        const decoder = new lib.HeifDecoder();
        const images = decoder.decode(buf);
        if (!images || !images.length) throw new Error("This HEIC file could not be decoded.");
        const image = images[0];
        const width = image.get_width();
        const height = image.get_height();
        checkImageSize(width, height);
        const canvas = fitCanvas(width, height);
        const rgba = await new Promise((resolve, reject) => {
          image.display({ data: new Uint8ClampedArray(width * height * 4), width, height }, (disp) => {
            if (!disp) reject(new Error("This HEIC file could not be decoded."));
            else resolve(disp.data);
          });
        });
        const full = document.createElement("canvas");
        full.width = width;
        full.height = height;
        full.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(rgba), width, height), 0, 0);
        if (canvas.width !== width || canvas.height !== height) {
          canvas.getContext("2d").drawImage(full, 0, 0, canvas.width, canvas.height);
          return canvas;
        }
        return full;
      }
    }
    if (kind === "tiff") {
      await loadScript("pako.min.js");
      await loadScript("UTIF.js");
      if (!window.UTIF) throw new Error("The TIFF decoder did not load.");
      installTiffInflateCap();
      const pages = window.UTIF.decode(buf);
      if (!pages.length) throw new Error("This TIFF file could not be decoded.");
      tiffDeclaredSize(pages[0]);
      window.UTIF.decodeImage(buf, pages[0]);
      const rgba = window.UTIF.toRGBA8(pages[0]);
      return formats.canvasFromRgba(pages[0].width, pages[0].height, rgba);
    }
    if (kind === "qoi") return formats.decodeQoi(buf);
    if (kind === "tga") return formats.decodeTga(buf);
    if (kind === "ppm" || kind === "pgm" || kind === "pbm") return formats.decodeNetpbm(buf);
    if (kind === "dds") return formats.decodeDds(buf);
    if (kind === "psd") return formats.decodePsd(buf).canvas;
    if (kind === "icns") {
      const png = formats.decodeIcns(buf);
      return canvasFromBitmap(await bitmapFromBlob(new Blob([png], { type: "image/png" })));
    }
    if (kind === "jxl") {
      try {
        return canvasFromBitmap(await bitmapFromBlob(new Blob([buf], { type: "image/jxl" })));
      } catch (error) {
        throw new Error("This browser cannot decode JPEG XL.");
      }
    }
    if (kind === "raw") {
      const preview = formats.largestJpeg(buf);
      if (!preview) throw new Error("This camera RAW file has no embedded preview this page can convert.");
      return canvasFromBitmap(await bitmapFromBlob(new Blob([preview], { type: "image/jpeg" })));
    }
    throw new Error("This image could not be decoded.");
  }

  function tableFromDelimited(text, sep) {
    return String(text || "").replace(/\r\n/g, "\n").split("\n").filter((line) => line.length).map((line) => line.split(sep));
  }

  function objectsFromRows(rows) {
    const keys = rows[0] || [];
    return rows.slice(1).map((row) => {
      const item = {};
      keys.forEach((key, idx) => {
        item[key] = row[idx] ?? "";
      });
      return item;
    });
  }

  function archiveEntries(kind, buf, files, inner) {
    if (kind === "zip" || kind === "cbz") {
      return Object.keys(files || {}).map((name) => ({ name, data: files[name] }));
    }
    if (kind === "tar") return window.PieFormats.parseTar(buf);
    if (kind === "targz") return window.PieFormats.parseTar(inner);
    if (kind === "gz") return [{ name: baseName(current.file.name) || "file", data: inner }];
    return [];
  }

  function safeArchiveEntries(entries, nest) {
    const kept = [];
    entries.forEach((entry) => {
      const name = safeArchivePath(entry.name);
      if (!name) throw new Error("This archive has an unsafe file path.");
      if (isExecutableName(name)) return;
      if (nest && isArchiveName(name)) return;
      kept.push({ name, data: entry.data });
    });
    if (!kept.length) throw new Error("This archive has no files this page can extract.");
    if (kept.length > MAX_ARCHIVE_ENTRIES) throw new Error("This archive has too many files.");
    return kept;
  }

  async function convertCurrent(targetId) {
    if (!current) return;
    const name = baseName(current.file.name);
    const kind = current.kind;
    const buf = current.buf;
    setStatus(statusEl, "Converting…");
    if (RASTER_KINDS.includes(kind)) {
      return canvasOutputs(await rasterCanvas(kind, buf, current.file), targetId, name);
    }
    if (kind === "svg") {
      const text = current.text || decodeText(buf);
      if (targetId === "svg") return { blob: new Blob([sanitizeSvg(text)], { type: "image/svg+xml" }), filename: `${name}.svg` };
      return canvasOutputs(await rasterizeSvg(text), targetId, name);
    }
    if (kind === "pdf") {
      if (targetId === "txt") {
        const text = await pdfToText(buf);
        return { blob: new Blob([text], { type: "text/plain" }), filename: `${name}.txt` };
      }
      if (targetId === "pdf") {
        const blob = await mergePdfs([buf]);
        return { blob, filename: `${name}.pdf` };
      }
      const rendered = await pdfToCanvases(buf);
      current.pageCount = rendered.pageCount;
      if (rendered.canvases.length === 1) return canvasOutputs(rendered.canvases[0], targetId, name);
      const entries = [];
      for (let i = 0; i < rendered.canvases.length; i += 1) {
        const out = await canvasOutputs(rendered.canvases[i], targetId, `${name}-page-${i + 1}`);
        entries.push({ name: out.filename, data: new Uint8Array(await out.blob.arrayBuffer()) });
      }
      return { blob: zipStore(entries), filename: `${name}-pages.zip` };
    }
    if (TEXTISH_KINDS.includes(kind)) {
      const formats = window.PieFormats;
      const text = current.text || decodeText(buf);
      let plain = text;
      if (kind === "html") plain = stripHtml(text);
      if (kind === "rtf") plain = stripRtf(text);
      if (kind === "srt" || kind === "vtt") plain = targetId === "txt" ? formats.captionsToTxt(text) : text;
      if (kind === "eml") plain = formats.parseEmail(text);
      if (kind === "mbox") plain = formats.parseMbox(text);
      if (kind === "fb2") plain = formats.fb2Text(text);
      if (kind === "gpx") plain = formats.parseGpx(text).map((row) => `${row.lat},${row.lon},${row.ele},${row.name}`).join("\n");
      if (kind === "kml") plain = formats.parseKml(text).map((row) => `${row.lat},${row.lon},${row.ele},${row.name}`).join("\n");
      if (kind === "ics") plain = formats.parseIcs(text).map((row) => `${row.start} ${row.summary}`).join("\n");
      if (kind === "vcf") plain = formats.parseVcf(text).map((row) => `${row.name} ${row.email} ${row.tel}`).join("\n");
      if (targetId === "txt") return { blob: new Blob([plain], { type: "text/plain" }), filename: `${name}.txt` };
      if (targetId === "html") {
        const body = kind === "html" ? stripHtml(text) : plain;
        const html = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><title>${escapeHtml(name)}</title></head><body><pre>${body.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</pre></body></html>`;
        return { blob: new Blob([html], { type: "text/html" }), filename: `${name}.html` };
      }
      if (targetId === "md") return { blob: new Blob([text], { type: "text/markdown" }), filename: `${name}.md` };
      if (targetId === "pdf") return { blob: await textToPdf(plain), filename: `${name}.pdf` };
      if (targetId === "srt") return { blob: new Blob([formats.vttToSrt(text)], { type: "text/plain" }), filename: `${name}.srt` };
      if (targetId === "vtt") return { blob: new Blob([formats.srtToVtt(text)], { type: "text/vtt" }), filename: `${name}.vtt` };
      if (targetId === "yaml") {
        const data = kind === "toml" ? formats.parseToml(text) : kind === "json" ? JSON.parse(text) : formats.parseYaml(text);
        return { blob: new Blob([formats.toYaml(data)], { type: "text/plain" }), filename: `${name}.yaml` };
      }
      if (targetId === "csv") {
        if (kind === "json") {
          const data = JSON.parse(text);
          const rows = Array.isArray(data) ? data : [data];
          if (rows.every((row) => row && typeof row === "object" && !Array.isArray(row))) {
            const keys = [...new Set(rows.flatMap((row) => Object.keys(row)))];
            return { blob: new Blob([rowsToCsv([keys, ...rows.map((row) => keys.map((key) => row[key] ?? ""))])], { type: "text/csv" }), filename: `${name}.csv` };
          }
        }
        if (kind === "ndjson") {
          const rows = formats.parseNdjson(text);
          if (rows.every((row) => row && typeof row === "object" && !Array.isArray(row))) {
            const keys = [...new Set(rows.flatMap((row) => Object.keys(row)))];
            return { blob: new Blob([rowsToCsv([keys, ...rows.map((row) => keys.map((key) => row[key] ?? ""))])], { type: "text/csv" }), filename: `${name}.csv` };
          }
        }
        if (kind === "tsv") return { blob: new Blob([rowsToCsv(tableFromDelimited(text, "\t"))], { type: "text/csv" }), filename: `${name}.csv` };
        if (kind === "gpx") {
          const rows = formats.parseGpx(text);
          return { blob: new Blob([rowsToCsv([["lat", "lon", "ele", "name", "time"], ...rows.map((row) => [row.lat, row.lon, row.ele, row.name, row.time])])], { type: "text/csv" }), filename: `${name}.csv` };
        }
        if (kind === "kml") {
          const rows = formats.parseKml(text);
          return { blob: new Blob([rowsToCsv([["name", "lat", "lon", "ele"], ...rows.map((row) => [row.name, row.lat, row.lon, row.ele])])], { type: "text/csv" }), filename: `${name}.csv` };
        }
        if (kind === "ics") {
          const rows = formats.parseIcs(text);
          return { blob: new Blob([rowsToCsv([["summary", "start", "end", "location", "description"], ...rows.map((row) => [row.summary, row.start, row.end, row.location, row.description])])], { type: "text/csv" }), filename: `${name}.csv` };
        }
        if (kind === "vcf") {
          const rows = formats.parseVcf(text);
          return { blob: new Blob([rowsToCsv([["name", "email", "tel", "org"], ...rows.map((row) => [row.name, row.email, row.tel, row.org])])], { type: "text/csv" }), filename: `${name}.csv` };
        }
        return { blob: new Blob([text], { type: "text/csv" }), filename: `${name}.csv` };
      }
      if (targetId === "json") {
        if (kind === "csv") return { blob: new Blob([JSON.stringify(objectsFromRows(csvRows(text)), null, 2)], { type: "application/json" }), filename: `${name}.json` };
        if (kind === "tsv") return { blob: new Blob([JSON.stringify(objectsFromRows(tableFromDelimited(text, "\t")), null, 2)], { type: "application/json" }), filename: `${name}.json` };
        if (kind === "ndjson") return { blob: new Blob([JSON.stringify(formats.parseNdjson(text), null, 2)], { type: "application/json" }), filename: `${name}.json` };
        if (kind === "yaml") return { blob: new Blob([JSON.stringify(formats.parseYaml(text), null, 2)], { type: "application/json" }), filename: `${name}.json` };
        if (kind === "toml") return { blob: new Blob([JSON.stringify(formats.parseToml(text), null, 2)], { type: "application/json" }), filename: `${name}.json` };
        if (kind === "gpx") return { blob: new Blob([JSON.stringify(formats.parseGpx(text), null, 2)], { type: "application/json" }), filename: `${name}.json` };
        if (kind === "kml") return { blob: new Blob([JSON.stringify(formats.parseKml(text), null, 2)], { type: "application/json" }), filename: `${name}.json` };
        if (kind === "ics") return { blob: new Blob([JSON.stringify(formats.parseIcs(text), null, 2)], { type: "application/json" }), filename: `${name}.json` };
        if (kind === "vcf") return { blob: new Blob([JSON.stringify(formats.parseVcf(text), null, 2)], { type: "application/json" }), filename: `${name}.json` };
        return { blob: new Blob([text], { type: "application/json" }), filename: `${name}.json` };
      }
    }
    if (["docx", "docm", "odt", "pptx", "pptm", "odp", "xlsx", "xlsm", "ods"].includes(kind)) {
      const extracted = await officeText(kind, buf, current.files);
      const text = typeof extracted === "string" ? extracted : extracted.text;
      if (targetId === "txt") return { blob: new Blob([text], { type: "text/plain" }), filename: `${name}.txt` };
      if (targetId === "html") {
        const html = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><title>${escapeHtml(name)}</title></head><body><pre>${text.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</pre></body></html>`;
        return { blob: new Blob([html], { type: "text/html" }), filename: `${name}.html` };
      }
      if (targetId === "pdf") return { blob: await textToPdf(text), filename: `${name}.pdf` };
      if (targetId === "csv" && extracted.rows) return { blob: new Blob([rowsToCsv(extracted.rows)], { type: "text/csv" }), filename: `${name}.csv` };
      if (targetId === "json" && extracted.rows) {
        return { blob: new Blob([JSON.stringify(extracted.rows, null, 2)], { type: "application/json" }), filename: `${name}.json` };
      }
    }
    if (kind === "doc" || kind === "xls" || kind === "ppt") {
      const formats = window.PieFormats;
      if (kind === "xls") {
        const rows = formats.extractXls(buf);
        const text = rows.map((row) => row.join("\t")).join("\n");
        if (targetId === "csv") return { blob: new Blob([rowsToCsv(rows)], { type: "text/csv" }), filename: `${name}.csv` };
        if (targetId === "json") return { blob: new Blob([JSON.stringify(rows, null, 2)], { type: "application/json" }), filename: `${name}.json` };
        if (targetId === "pdf") return { blob: await textToPdf(text), filename: `${name}.pdf` };
        return { blob: new Blob([text], { type: "text/plain" }), filename: `${name}.txt` };
      }
      const text = kind === "doc" ? formats.extractDoc(buf) : formats.extractPpt(buf);
      if (targetId === "html") {
        const html = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><title>${escapeHtml(name)}</title></head><body><pre>${text.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</pre></body></html>`;
        return { blob: new Blob([html], { type: "text/html" }), filename: `${name}.html` };
      }
      if (targetId === "pdf") return { blob: await textToPdf(text), filename: `${name}.pdf` };
      return { blob: new Blob([text], { type: "text/plain" }), filename: `${name}.txt` };
    }
    if (kind === "epub") {
      const files = current.files || await readZip(buf);
      if (files["META-INF/encryption.xml"]) throw new Error("This ebook is encrypted or protected by DRM, so it cannot be converted.");
      const html = window.PieFormats.epubText(files);
      const text = stripHtml(html);
      if (targetId === "png" || targetId === "jpeg") {
        const preview = window.PieFormats.findPreview(files);
        if (!preview) throw new Error("This EPUB has no cover image this page can convert.");
        return canvasOutputs(await canvasFromBitmap(await bitmapFromBlob(new Blob([preview.data]))), targetId, name);
      }
      if (targetId === "html") {
        const clean = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><title>${escapeHtml(name)}</title></head><body><pre>${text.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</pre></body></html>`;
        return { blob: new Blob([clean], { type: "text/html" }), filename: `${name}.html` };
      }
      if (targetId === "pdf") return { blob: await textToPdf(text), filename: `${name}.pdf` };
      return { blob: new Blob([text], { type: "text/plain" }), filename: `${name}.txt` };
    }
    if (kind === "iwork") {
      const files = current.files || await readZip(buf);
      const preview = window.PieFormats.findPreview(files);
      if (targetId === "jpeg" || targetId === "png") {
        if (!preview) throw new Error("This iWork file has no preview image this page can convert.");
        return canvasOutputs(await canvasFromBitmap(await bitmapFromBlob(new Blob([preview.data]))), targetId, name);
      }
      const text = preview ? `Preview image: ${preview.name}` : "No preview image was found. Layout from Pages, Numbers, or Keynote is not kept.";
      if (targetId === "pdf") return { blob: await textToPdf(text), filename: `${name}.pdf` };
      return { blob: new Blob([text], { type: "text/plain" }), filename: `${name}.txt` };
    }
    if (kind === "sqlite") {
      const table = current.picked || (window.PieFormats.sqliteTables(buf)[0] || {}).name;
      const extracted = window.PieFormats.sqliteRows(buf, table, 2000);
      const rows = [extracted.columns.length ? extracted.columns : extracted.rows[0] ? extracted.rows[0].map((_, idx) => `c${idx + 1}`) : [], ...extracted.rows];
      const text = rows.map((row) => row.join("\t")).join("\n");
      if (targetId === "csv") return { blob: new Blob([rowsToCsv(rows)], { type: "text/csv" }), filename: `${name}.csv` };
      if (targetId === "json") return { blob: new Blob([JSON.stringify(extracted.rows, null, 2)], { type: "application/json" }), filename: `${name}.json` };
      if (targetId === "pdf") return { blob: await textToPdf(text), filename: `${name}.pdf` };
      return { blob: new Blob([text], { type: "text/plain" }), filename: `${name}.txt` };
    }
    if (ARCHIVE_KINDS.includes(kind) || kind === "gz") {
      const entries = safeArchiveEntries(archiveEntries(kind, buf, current.files, current.inner), current.nest);
      if (current.picked) {
        const chosen = entries.find((entry) => entry.name === current.picked);
        if (!chosen) throw new Error("That file inside the archive could not be found.");
        if (targetId === "zip") return { blob: zipStore([{ name: chosen.name.split("/").pop(), data: chosen.data }]), filename: `${name}-extract.zip` };
      }
      const listing = entries.map((entry) => `${entry.name}\t${entry.data.length}`).join("\n");
      if (targetId === "txt") return { blob: new Blob([listing], { type: "text/plain" }), filename: `${name}-list.txt` };
      if (targetId === "json") return { blob: new Blob([JSON.stringify(entries.map((entry) => ({ name: entry.name, bytes: entry.data.length })), null, 2)], { type: "application/json" }), filename: `${name}-list.json` };
      if (kind === "cbz" && (targetId === "pdf" || targetId === "png" || targetId === "jpeg")) {
        const pages = entries.filter((entry) => /\.(jpe?g|png|gif|webp|bmp)$/i.test(entry.name)).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
        if (!pages.length) throw new Error("This comic archive has no page images.");
        const canvases = [];
        const limit = targetId === "pdf" ? Math.min(pages.length, MAX_PDF_PAGES) : 1;
        for (let i = 0; i < limit; i += 1) {
          canvases.push(canvasFromBitmap(await bitmapFromBlob(new Blob([pages[i].data]))));
        }
        if (targetId === "pdf") return { blob: await imagesToPdf(canvases), filename: `${name}.pdf` };
        return canvasOutputs(canvases[0], targetId, name);
      }
      return { blob: zipStore(entries.map((entry) => ({ name: entry.name, data: entry.data }))), filename: `${name}-extract.zip` };
    }
    if (kind === "dxf") {
      const shapes = parseDxf(decodeText(buf));
      if (targetId === "svg") return { blob: new Blob([dxfToSvg(shapes)], { type: "image/svg+xml" }), filename: `${name}.svg` };
      return canvasOutputs(dxfToCanvas(shapes), targetId, name);
    }
    if (kind === "stl") {
      const triangles = parseStl(buf);
      if (targetId === "obj") return { blob: objFromTriangles(triangles), filename: `${name}.obj` };
      return { blob: stlFromTriangles(triangles), filename: `${name}.stl` };
    }
    if (kind === "obj") {
      const parsed = parseObj(decodeText(buf));
      if (targetId === "stl") return { blob: stlFromTriangles(parsed.triangles), filename: `${name}.stl` };
      return { blob: new Blob([decodeText(buf)], { type: "text/plain" }), filename: `${name}.obj` };
    }
    if (["3mf", "ply", "glb", "gltf"].includes(kind)) {
      let triangles;
      if (kind === "ply") triangles = window.PieFormats.parsePly(buf);
      else if (kind === "glb") triangles = window.PieFormats.parseGlb(buf);
      else if (kind === "gltf") triangles = window.PieFormats.parseGltfJson(current.text || decodeText(buf));
      else {
        const files = current.files || await readZip(buf);
        const model = Object.keys(files).find((item) => /(^|\/)3d\/3dmodel\.model$/i.test(item));
        if (!model) throw new Error("This 3MF file has no mesh this page can read.");
        triangles = window.PieFormats.parse3mf(new TextDecoder("utf-8").decode(files[model]));
      }
      if (targetId === "obj") return { blob: objFromTriangles(triangles), filename: `${name}.obj` };
      return { blob: stlFromTriangles(triangles), filename: `${name}.stl` };
    }
    if (AUDIO_KINDS.includes(kind)) {
      if (kind === "aiff") {
        try {
          const decoded = window.PieFormats.decodeAiff(buf);
          const audio = {
            numberOfChannels: decoded.channels,
            sampleRate: decoded.rate,
            length: decoded.samples,
            getChannelData(channel) {
              const out = new Float32Array(decoded.samples);
              for (let i = 0; i < decoded.samples; i += 1) out[i] = decoded.pcm[i * decoded.channels + channel];
              return out;
            },
          };
          return { blob: encodeWav(audio), filename: `${name}.wav` };
        } catch (error) {
          try {
            const audio = await decodeAudio(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
            return { blob: encodeWav(audio), filename: `${name}.wav` };
          } catch (inner) {
            throw error;
          }
        }
      }
      try {
        const audio = await decodeAudio(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
        return { blob: encodeWav(audio), filename: `${name}.wav` };
      } catch (error) {
        throw new Error("This browser cannot decode that audio file.");
      }
    }
    if (VIDEO_KINDS.includes(kind)) {
      try {
        if (targetId === "png" || targetId === "jpeg") return canvasOutputs(await videoFrame(current.file), targetId, name);
        if (targetId === "wav") {
          const audio = await decodeAudio(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
          return { blob: encodeWav(audio), filename: `${name}.wav` };
        }
        if (targetId === "webm") return { blob: await videoToWebm(current.file), filename: `${name}.webm` };
      } catch (error) {
        throw new Error(kind === "mts" ? "This browser cannot decode that MPEG-TS video." : (error.message || "This browser cannot decode that video."));
      }
    }
    throw new Error("That conversion is not available for this file.");
  }

  function selectedItems() {
    if (!current) return [];
    return targetsFor(current.kind).filter((item) => selectedTargets.includes(item.id));
  }

  function syncConvertButton() {
    if (!goBtn || !goWrap) return;
    const ready = Boolean(current && selectedTargets.length && !converting);
    goWrap.hidden = !current || !targetsFor(current.kind).length;
    goBtn.disabled = !ready;
    if (clearBtn) clearBtn.disabled = !current || !selectedTargets.length || converting;
    targetsEl.querySelectorAll(".converter-target").forEach((button) => {
      button.disabled = converting;
    });
  }

  function clearSelection() {
    if (converting) return;
    clearTextNote();
    selectedTargets = [];
    targetsEl.querySelectorAll(".converter-target").forEach((button) => {
      button.setAttribute("aria-pressed", "false");
    });
    renderWarnings();
    syncConvertButton();
    setStatus(statusEl, "");
  }

  function renderWarnings() {
    const notes = selectedItems().filter((item) => item.note).map((item) => `${item.label}: ${item.note}`);
    if (notes.length) {
      warnEl.hidden = false;
      warnEl.replaceChildren();
      notes.forEach((note) => {
        const line = document.createElement("span");
        line.className = "converter-warn-line";
        line.textContent = note;
        warnEl.appendChild(line);
      });
    } else {
      warnEl.hidden = true;
      warnEl.replaceChildren();
    }
  }

  function renderTargets(info) {
    targetsEl.replaceChildren();
    selectedTargets = [];
    const list = targetsFor(info.kind);
    if (!list.length) {
      targetsEl.hidden = true;
      warnEl.hidden = true;
      syncConvertButton();
      return;
    }
    list.forEach((item) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "converter-target";
      button.dataset.target = item.id;
      button.textContent = item.label;
      button.setAttribute("aria-pressed", "false");
      if (item.note) button.title = item.note;
      button.addEventListener("click", () => {
        const on = button.getAttribute("aria-pressed") === "true";
        button.setAttribute("aria-pressed", on ? "false" : "true");
        selectedTargets = [...targetsEl.querySelectorAll('.converter-target[aria-pressed="true"]')].map((el) => el.dataset.target);
        renderWarnings();
        syncConvertButton();
        setStatus(statusEl, "");
        clearTextNote();
      });
      targetsEl.appendChild(button);
    });
    renderWarnings();
    targetsEl.hidden = false;
    syncConvertButton();
  }

  async function convertSelected() {
    if (!current || converting) return;
    clearTextNote();
    const chosen = selectedItems();
    if (!chosen.length) {
      setStatus(statusEl, "Pick at least one type, then click Convert.", true);
      return;
    }
    converting = true;
    syncConvertButton();
    setStatus(statusEl, "Converting…");
    try {
      const results = [];
      for (let i = 0; i < chosen.length; i += 1) {
        results.push(await convertCurrent(chosen[i].id));
      }
      const longPdfImages = current.kind === "pdf"
        && current.pageCount > MAX_PDF_PAGES
        && chosen.some((item) => item.id === "png" || item.id === "jpeg");
      const pageNote = longPdfImages ? ` Image export includes only the first ${MAX_PDF_PAGES} pages.` : "";
      if (results.length === 1) {
        downloadBlob(results[0].blob, results[0].filename);
        setStatus(statusEl, `Downloaded ${results[0].filename}.${pageNote}`);
      } else {
        const entries = [];
        for (let i = 0; i < results.length; i += 1) {
          entries.push({
            name: results[i].filename,
            data: new Uint8Array(await results[i].blob.arrayBuffer()),
          });
        }
        const zipName = `${baseName(current.file.name)}-converted.zip`;
        downloadBlob(zipStore(entries), zipName);
        setStatus(statusEl, `Downloaded ${zipName}.${pageNote}`);
      }
    } catch (error) {
      setStatus(statusEl, error.message || "The conversion failed.", true);
    } finally {
      converting = false;
      syncConvertButton();
    }
  }

  function isVideoKind(kind) {
    return VIDEO_KINDS.includes(kind);
  }

  function sizeLimitFor(kind) {
    return isVideoKind(kind) ? MAX_VIDEO_BYTES : MAX_BYTES;
  }

  function tooLargeMessage(kind) {
    return isVideoKind(kind) ? "That file is larger than 200 MB." : "That file is larger than 40 MB.";
  }

  function headerLooksLikeVideo(buf, filename) {
    const lowerName = String(filename || "").toLowerCase();
    if (ascii(buf, 0, 4) === "RIFF" && ascii(buf, 8, 4) === "AVI ") return true;
    if (bytesStart(buf, [0x1a, 0x45, 0xdf, 0xa3])) return true;
    if (looksTs(buf)) return true;
    const brand = ftypBrand(buf);
    if (!brand) return false;
    if (/^(heic|heix|hevc|hevx|heim|heis|mif1|msf1)/i.test(brand)) return false;
    if (/^(avif|avis)/i.test(brand)) return false;
    if (brand === "M4B " || brand === "M4A " || brand === "M4R " || lowerName.endsWith(".m4r") || lowerName.endsWith(".alac")) return false;
    if (/^crx/i.test(brand) || brand === "crx ") return false;
    return true;
  }

  async function readChosenFile(file) {
    if (!file) return null;
    if (file.size > MAX_VIDEO_BYTES) throw new Error("That file is larger than 200 MB.");
    if (file.size > MAX_BYTES) {
      const head = new Uint8Array(await file.slice(0, Math.min(file.size, 64 * 1024)).arrayBuffer());
      if (!headerLooksLikeVideo(head, file.name)) throw new Error("That file is larger than 40 MB.");
    }
    const buf = new Uint8Array(await file.arrayBuffer());
    const detected = await detectType(buf, file.name);
    if (file.size > sizeLimitFor(detected.kind)) throw new Error(tooLargeMessage(detected.kind));
    if (detected.kind === "unknown") {
      throw new Error("This page does not recognize that file type. Try another file.");
    }
    if (detected.blocked) throw new Error(detected.blocked);
    if (detected.kind === "gz" && detected.inner && detected.innerKind && detected.innerKind !== "unknown" && detected.innerKind !== "tar") {
      const innerFile = new File([detected.inner], file.name.replace(/\.gz$/i, "") || "file");
      const inner = await readChosenFile(innerFile);
      inner.file = file;
      inner.gzip = true;
      return inner;
    }
    return {
      file,
      buf,
      kind: detected.kind,
      text: detected.text,
      hasMacro: Boolean(detected.hasMacro),
      files: detected.files,
      inner: detected.inner,
      innerKind: detected.innerKind,
      nest: 0,
      picked: "",
    };
  }

  function hideInnerPicker() {
    if (innerWrap) innerWrap.hidden = true;
    if (innerSelect) innerSelect.replaceChildren();
    setArchiveBack(false);
  }

  function fillInnerPicker(label, items, selected) {
    if (!innerWrap || !innerSelect) return;
    innerSelect.replaceChildren();
    if (label === "File inside") {
      const blank = document.createElement("option");
      blank.value = "";
      blank.textContent = "Choose a file";
      innerSelect.appendChild(blank);
    }
    items.forEach((item) => {
      const option = document.createElement("option");
      option.value = item;
      option.textContent = item;
      innerSelect.appendChild(option);
    });
    if (innerLabel) innerLabel.textContent = label;
    innerWrap.hidden = !items.length;
    if (selected) innerSelect.value = selected;
  }

  async function applyInnerPick() {
    if (!current || !innerSelect) return;
    clearTextNote();
    current.picked = innerSelect.value;
    if (current.kind === "sqlite") {
      renderTargets(current);
      return;
    }
    if (!isArchiveKind(current.kind)) return;
    const parent = current;
    const entries = safeArchiveEntries(archiveEntries(parent.kind, parent.buf, parent.files, parent.inner), parent.nest);
    const chosen = entries.find((entry) => entry.name === parent.picked);
    if (!chosen) return;
    if (parent.nest >= 1 && isArchiveName(chosen.name)) {
      setStatus(statusEl, "Nested archives past one level are not opened.", true);
      return;
    }
    try {
      const nestedFile = new File([chosen.data], chosen.name.split("/").pop() || "file");
      const nested = await readChosenFile(nestedFile);
      nested.nest = (parent.nest || 0) + (isArchiveKind(nested.kind) ? 1 : 0);
      nested.archiveParent = parent;
      current = nested;
      const pageNote = await rememberPdfPages(current);
      fileNote.hidden = false;
      fileNote.classList.remove("is-error");
      if (isArchiveKind(current.kind)) {
        fileNote.textContent = archiveJobNote(nestedFile.name, TYPE_LABEL[current.kind] || current.kind, pageNote);
      } else {
        fileNote.textContent = `${nestedFile.name} from the archive is ${TYPE_LABEL[current.kind] || current.kind}. Only types this file can become are listed.${pageNote}`;
      }
      try {
        showPickers(current);
        setArchiveBack(true);
      } catch (error) {
        rejectLoadedFile(error.message || "That archive could not be listed.");
        return;
      }
      if (!targetsFor(current.kind).length) setStatus(statusEl, "This browser cannot convert that recognized file.", true);
      else renderTargets(current);
    } catch (error) {
      setStatus(statusEl, error.message || "That file inside the archive could not be opened.", true);
    }
  }

  async function restoreArchive() {
    if (!current || !current.archiveParent) return;
    clearTextNote();
    current = current.archiveParent;
    selectedTargets = [];
    const displayName = current.file && current.file.name ? current.file.name : "archive";
    const gzNote = current.kind === "gz" && current.innerKind && current.innerKind !== "unknown"
      ? ` The unpacked file is ${TYPE_LABEL[current.innerKind] || current.innerKind}.`
      : "";
    fileNote.hidden = false;
    fileNote.classList.remove("is-error");
    fileNote.textContent = fileKindNote(displayName, current, gzNote);
    try {
      showPickers(current);
      setArchiveBack(Boolean(current.archiveParent));
    } catch (error) {
      rejectLoadedFile(error.message || "That archive could not be listed.");
      return;
    }
    if (!targetsFor(current.kind).length) {
      setStatus(statusEl, "This browser cannot convert that recognized file.", true);
    } else {
      renderTargets(current);
      setStatus(statusEl, "");
    }
  }

  function showPickers(info) {
    hideInnerPicker();
    if (info.kind === "sqlite") {
      const tables = window.PieFormats.sqliteTables(info.buf).map((item) => item.name);
      fillInnerPicker("Table", tables, tables[0] || "");
      info.picked = tables[0] || "";
    } else if (isArchiveKind(info.kind)) {
      const entries = safeArchiveEntries(archiveEntries(info.kind, info.buf, info.files, info.inner), info.nest);
      fillInnerPicker("File inside", entries.map((entry) => entry.name), "");
    }
    setArchiveBack(Boolean(info.archiveParent));
  }

  function rejectLoadedFile(message) {
    current = null;
    selectedTargets = [];
    hideInnerPicker();
    targetsEl.hidden = true;
    targetsEl.replaceChildren();
    warnEl.hidden = true;
    warnEl.replaceChildren();
    fileNote.hidden = false;
    fileNote.classList.add("is-error");
    fileNote.textContent = message;
    setStatus(statusEl, "");
    syncConvertButton();
  }

  function resetConvertFile() {
    convertLoadGen += 1;
    clearTextNote();
    current = null;
    selectedTargets = [];
    if (fileInput) fileInput.value = "";
    renderFileList(fileList, [], () => {});
    hideInnerPicker();
    targetsEl.hidden = true;
    targetsEl.replaceChildren();
    warnEl.hidden = true;
    warnEl.replaceChildren();
    fileNote.hidden = true;
    fileNote.classList.remove("is-error");
    fileNote.textContent = "";
    syncConvertButton();
    setStatus(statusEl, "");
  }

  async function loadConvertFile(file) {
    const gen = ++convertLoadGen;
    clearTextNote();
    current = null;
    selectedTargets = [];
    targetsEl.hidden = true;
    warnEl.hidden = true;
    hideInnerPicker();
    syncConvertButton();
    setStatus(statusEl, "");
    if (!file) {
      renderFileList(fileList, [], () => {});
      fileNote.hidden = true;
      fileNote.classList.remove("is-error");
      return;
    }
    renderFileList(fileList, [file], () => resetConvertFile());
    try {
      const loaded = await readChosenFile(file);
      if (gen !== convertLoadGen) return;
      current = loaded;
      const pageNote = await rememberPdfPages(current);
      if (gen !== convertLoadGen) return;
      const macro = current.hasMacro ? " Embedded macros are left out of the conversion." : "";
      const gzNote = current.kind === "gz" && current.innerKind && current.innerKind !== "unknown"
        ? ` The unpacked file is ${TYPE_LABEL[current.innerKind] || current.innerKind}.`
        : "";
      fileNote.hidden = false;
      fileNote.classList.remove("is-error");
      fileNote.textContent = fileKindNote(file.name, current, `${macro}${gzNote}${pageNote}`);
      try {
        showPickers(current);
      } catch (error) {
        if (gen !== convertLoadGen) return;
        rejectLoadedFile(error.message || "That archive could not be listed.");
        return;
      }
      if (!targetsFor(current.kind).length) {
        setStatus(statusEl, current.kind === "rar" || current.kind === "7z" || current.kind === "mts"
          ? "This page recognizes that file, but this browser cannot convert it."
          : "No conversion is available for this file.", true);
      } else renderTargets(current);
    } catch (error) {
      if (gen !== convertLoadGen) return;
      rejectLoadedFile(error.message || "That file could not be read.");
    }
  }

  function renderMergeFiles() {
    renderFileList(mergeList, mergeFiles, (index) => {
      mergeFiles.splice(index, 1);
      if (mergeInput) mergeInput.value = "";
      renderMergeFiles();
      setStatus(mergeNote, mergeFiles.length === 1 ? "Choose Files again to add another PDF." : "");
    });
    syncMergeButton();
  }

  async function addMergeFiles(files) {
    const incoming = [...files];
    clearTextNote();
    if (mergeInput) mergeInput.value = "";
    let problem = "";
    for (let i = 0; i < incoming.length; i += 1) {
      const file = incoming[i];
      if (mergeFiles.some((existing) => sameFile(existing, file))) continue;
      if (mergeFiles.length >= MERGE_MAX) {
        problem = "Combine at most 12 PDFs at a time.";
        break;
      }
      if (file.size > MAX_BYTES) {
        problem = `${file.name} is larger than 40 MB.`;
        continue;
      }
      const buf = new Uint8Array(await file.arrayBuffer());
      if (ascii(buf, 0, 5) !== "%PDF-") {
        problem = `${file.name} is not a PDF.`;
        continue;
      }
      mergeFiles.push(file);
    }
    renderMergeFiles();
    if (problem) setStatus(mergeNote, problem, true);
    else if (mergeFiles.length === 1) setStatus(mergeNote, "Choose Files again to add another PDF.");
    else setStatus(mergeNote, "");
  }

  function renderPdfTextFile() {
    renderFileList(pdfTextList, pdfTextFile ? [pdfTextFile] : [], () => {
      pdfTextFile = null;
      if (pdfTextInput) pdfTextInput.value = "";
      extractedText = "";
      if (textOut) {
        textOut.hidden = true;
        textOut.textContent = "";
      }
      if (textDownload) textDownload.hidden = true;
      renderPdfTextFile();
      setStatus(textNote, "");
    });
  }

  if (fileInput) {
    fileInput.addEventListener("change", async () => {
      const file = fileInput.files && fileInput.files[0];
      await loadConvertFile(file);
    });
  }

  if (innerSelect) {
    innerSelect.addEventListener("change", () => {
      applyInnerPick();
    });
  }

  if (archiveBackBtn) {
    archiveBackBtn.addEventListener("click", () => {
      restoreArchive();
    });
  }

  if (goBtn) {
    goBtn.addEventListener("click", () => {
      convertSelected();
    });
  }

  if (clearBtn) {
    clearBtn.addEventListener("click", () => {
      clearSelection();
    });
  }

  if (mergeInput) {
    mergeInput.addEventListener("change", async () => {
      try {
        await addMergeFiles(mergeInput.files || []);
      } catch (error) {
        setStatus(mergeNote, error.message || "Those PDFs could not be read.", true);
      }
    });
  }

  if (mergeBtn) {
    mergeBtn.addEventListener("click", async () => {
      try {
        clearTextNote();
        if (mergeFiles.length < 2) throw new Error("Pick at least two PDF files.");
        if (mergeFiles.length > MERGE_MAX) throw new Error("Combine at most 12 PDFs at a time.");
        setStatus(mergeNote, "Combining…");
        const buffers = [];
        for (let i = 0; i < mergeFiles.length; i += 1) {
          if (mergeFiles[i].size > MAX_BYTES) throw new Error("Each PDF must be 40 MB or smaller.");
          const buf = new Uint8Array(await mergeFiles[i].arrayBuffer());
          if (ascii(buf, 0, 5) !== "%PDF-") throw new Error(`${mergeFiles[i].name} is not a PDF.`);
          buffers.push(buf);
        }
        const blob = await mergePdfs(buffers);
        downloadBlob(blob, "combined.pdf");
        setStatus(mergeNote, "Downloaded combined.pdf.");
      } catch (error) {
        setStatus(mergeNote, error.message || "The PDFs could not be combined.", true);
      }
    });
  }

  if (textPdfBtn) {
    textPdfBtn.addEventListener("click", async () => {
      try {
        const text = String(textArea.value || "");
        if (!text.trim()) throw new Error("Paste some text first.");
        if (text.length > MAX_TEXT_CHARS) throw new Error("That text is too long for this page.");
        const blob = await textToPdf(text);
        downloadBlob(blob, "text.pdf");
        setStatus(textNote, "Downloaded text.pdf.");
      } catch (error) {
        setStatus(textNote, error.message || "The PDF could not be made.", true);
      }
    });
  }

  if (pdfTextInput) {
    pdfTextInput.addEventListener("change", () => {
      pdfTextFile = (pdfTextInput.files && pdfTextInput.files[0]) || null;
      extractedText = "";
      if (textOut) {
        textOut.hidden = true;
        textOut.textContent = "";
      }
      if (textDownload) textDownload.hidden = true;
      renderPdfTextFile();
      setStatus(textNote, "");
    });
  }

  if (extractBtn) {
    extractBtn.addEventListener("click", async () => {
      try {
        const file = pdfTextFile;
        if (!file) throw new Error("Choose a PDF first.");
        if (file.size > MAX_BYTES) throw new Error("That file is larger than 40 MB.");
        const buf = new Uint8Array(await file.arrayBuffer());
        if (ascii(buf, 0, 5) !== "%PDF-") throw new Error("That file is not a PDF.");
        extractedText = await pdfToText(buf);
        textOut.hidden = false;
        if (extractedText) {
          textOut.textContent = extractedText;
          textDownload.hidden = false;
          setStatus(textNote, "Text extracted.");
        } else {
          textOut.textContent = "This PDF has no selectable text. A scan or photo PDF will look empty here.";
          textDownload.hidden = true;
          setStatus(textNote, "This PDF has no selectable text.");
        }
      } catch (error) {
        setStatus(textNote, error.message || "The text could not be extracted.", true);
      }
    });
  }

  if (textDownload) {
    textDownload.addEventListener("click", () => {
      if (!extractedText) return;
      downloadBlob(new Blob([extractedText], { type: "text/plain" }), "extracted.txt");
    });
  }

  syncMergeButton();
})();
