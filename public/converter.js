(() => {
  const MAX_BYTES = 40 * 1024 * 1024;
  const MAX_VIDEO_BYTES = 200 * 1024 * 1024;
  const MAX_TEXT_CHARS = 200000;
  const MAX_CANVAS = 8192;
  const MERGE_MAX = 12;
  const VIDEO_KINDS = ["mp4", "webm", "mkv", "avi"];

  const fileInput = document.querySelector("#converter-file");
  const fileList = document.querySelector("#converter-file-list");
  const fileNote = document.querySelector("#converter-file-note");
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
  };

  function setStatus(el, message, isError) {
    if (!el) return;
    el.textContent = message || "";
    el.classList.toggle("is-error", Boolean(isError && message));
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

  async function inflateRaw(data) {
    if (typeof DecompressionStream !== "function") {
      throw new Error("This browser cannot unpack compressed Office files.");
    }
    const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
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
    let offset = u32(view, eocd + 16);
    const files = {};
    for (let n = 0; n < count; n += 1) {
      if (u32(view, offset) !== 0x02014b50) throw new Error("This archive could not be read.");
      const method = u16(view, offset + 10);
      const compSize = u32(view, offset + 20);
      const nameLen = u16(view, offset + 28);
      const extraLen = u16(view, offset + 30);
      const commentLen = u16(view, offset + 32);
      const localOff = u32(view, offset + 42);
      const name = new TextDecoder("utf-8").decode(buf.subarray(offset + 46, offset + 46 + nameLen));
      offset += 46 + nameLen + extraLen + commentLen;
      if (name.endsWith("/")) continue;
      if (u32(view, localOff) !== 0x04034b50) throw new Error("This archive could not be read.");
      const localNameLen = u16(view, localOff + 26);
      const localExtra = u16(view, localOff + 28);
      const dataStart = localOff + 30 + localNameLen + localExtra;
      const packed = buf.subarray(dataStart, dataStart + compSize);
      let data;
      if (method === 0) data = packed;
      else if (method === 8) data = await inflateRaw(packed);
      else throw new Error("This archive uses a compression this page cannot read.");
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
    const hasMacro = names.some((name) => /vbaProject\.bin$/i.test(name) || /\.exe$/i.test(name));
    if (files["word/document.xml"]) return { kind: "docx", hasMacro };
    if (files["xl/workbook.xml"]) return { kind: "xlsx", hasMacro };
    if (names.some((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))) return { kind: "pptx", hasMacro };
    if (files["content.xml"] && files["mimetype"]) {
      const mime = new TextDecoder().decode(files["mimetype"]);
      if (mime.includes("opendocument.text")) return { kind: "odt", hasMacro };
    }
    return { kind: "zip", hasMacro };
  }

  async function detectType(buf, filename) {
    if (bytesStart(buf, [0xff, 0xd8, 0xff])) return { kind: "jpeg" };
    if (bytesStart(buf, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return { kind: "png" };
    if (ascii(buf, 0, 4) === "RIFF" && ascii(buf, 8, 4) === "WEBP") return { kind: "webp" };
    if (ascii(buf, 0, 6) === "GIF87a" || ascii(buf, 0, 6) === "GIF89a") return { kind: "gif" };
    if (ascii(buf, 0, 2) === "BM") return { kind: "bmp" };
    if (bytesStart(buf, [0x00, 0x00, 0x01, 0x00])) return { kind: "ico" };
    if (ascii(buf, 0, 5) === "%PDF-") return { kind: "pdf" };
    if (ascii(buf, 0, 4) === "RIFF" && ascii(buf, 8, 4) === "WAVE") return { kind: "wav" };
    if (ascii(buf, 0, 4) === "RIFF" && ascii(buf, 8, 4) === "AVI ") return { kind: "avi" };
    if (ascii(buf, 0, 4) === "fLaC") return { kind: "flac" };
    if (ascii(buf, 0, 4) === "OggS") return { kind: "ogg" };
    if (ascii(buf, 0, 3) === "ID3" || (buf.length > 2 && buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0)) return { kind: "mp3" };
    if (bytesStart(buf, [0x1a, 0x45, 0xdf, 0xa3])) {
      const head = ascii(buf, 0, Math.min(buf.length, 64)).toLowerCase();
      return { kind: head.includes("webm") ? "webm" : "mkv" };
    }
    if (buf.length > 12 && ascii(buf, 4, 4) === "ftyp") {
      const brand = ascii(buf, 8, 4);
      if (brand === "M4A " || brand === "M4B ") return { kind: "m4a" };
      return { kind: "mp4" };
    }
    if (bytesStart(buf, [0x50, 0x4b, 0x03, 0x04]) || bytesStart(buf, [0x50, 0x4b, 0x05, 0x06])) {
      const files = await readZip(buf);
      return detectZipKind(files);
    }
    if (buf.length >= 84) {
      const triangles = new DataView(buf.buffer, buf.byteOffset, buf.byteLength).getUint32(80, true);
      if (84 + triangles * 50 === buf.length) return { kind: "stl" };
    }
    if (!looksText(buf)) return { kind: "unknown" };
    const text = decodeText(buf).replace(/^\uFEFF/, "");
    const trimmed = text.trimStart();
    const lowerName = String(filename || "").toLowerCase();
    if (trimmed.startsWith("{\\rtf")) return { kind: "rtf" };
    if (/^(<\?xml|<svg[\s>])/i.test(trimmed) && /<svg[\s>]/i.test(trimmed)) return { kind: "svg" };
    if (/^solid\s/i.test(trimmed) && /facet\s+normal/i.test(trimmed)) return { kind: "stl" };
    if (/^\s*0\s*[\r\n]+\s*SECTION/i.test(trimmed) || lowerName.endsWith(".dxf")) {
      if (/SECTION/i.test(trimmed) && /ENDSEC/i.test(trimmed)) return { kind: "dxf" };
    }
    if ((/^\s*(v|vn|vt|f|o|g)\s/m.test(trimmed) && /^\s*f\s+\d/m.test(trimmed)) || lowerName.endsWith(".obj")) {
      if (/^\s*f\s+\d/m.test(trimmed)) return { kind: "obj" };
    }
    if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
      try {
        JSON.parse(trimmed);
        return { kind: "json", text };
      } catch (error) {
        /* keep looking */
      }
    }
    if (/^<!DOCTYPE html/i.test(trimmed) || /^<html[\s>]/i.test(trimmed)) return { kind: "html", text };
    if (trimmed.startsWith("<?xml") || (trimmed.startsWith("<") && /<\/[A-Za-z]/.test(trimmed))) return { kind: "xml", text };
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
    doc.querySelectorAll("script, foreignObject, iframe, object, embed").forEach((node) => node.remove());
    doc.querySelectorAll("*").forEach((node) => {
      [...node.attributes].forEach((attr) => {
        const name = attr.name.toLowerCase();
        const value = String(attr.value || "");
        if (name.startsWith("on") || /javascript:/i.test(value) || name === "href" && /^\s*javascript:/i.test(value)) {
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

  async function textToPdf(text) {
    if (!window.PDFLib) throw new Error("The PDF writer did not load.");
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
    const limit = Math.min(pdf.numPages, 30);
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

  async function officeText(kind, buf) {
    const files = await readZip(buf);
    if (kind === "docx") return xmlText(new TextDecoder("utf-8").decode(files["word/document.xml"] || new Uint8Array()));
    if (kind === "odt") return xmlText(new TextDecoder("utf-8").decode(files["content.xml"] || new Uint8Array()));
    if (kind === "pptx") {
      const slides = Object.keys(files)
        .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
      return slides.map((name, idx) => `Slide ${idx + 1}\n${xmlText(new TextDecoder("utf-8").decode(files[name]))}`).join("\n\n");
    }
    if (kind === "xlsx") {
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
      sheets.forEach((name) => {
        const xml = new TextDecoder("utf-8").decode(files[name]);
        xml.replace(/<c\b([^>]*)>([\s\S]*?)<\/c>/g, (_, attrs, inner) => {
          const valueMatch = inner.match(/<v>([\s\S]*?)<\/v>/);
          let value = valueMatch ? valueMatch[1] : xmlText(inner);
          if (/t="s"/.test(attrs) && shared[Number(value)]) value = shared[Number(value)];
          rows.push([value]);
          return "";
        });
      });
      return { text: rows.map((row) => row[0]).join("\n"), rows };
    }
    throw new Error("This Office file could not be read.");
  }

  function target(id, note) {
    return { id, label: TYPE_LABEL[id] || id.toUpperCase(), note: note || "" };
  }

  function targetsFor(kind) {
    const imageNote = "Re-encoding can change compression and drops camera metadata.";
    const layoutNote = "Layout or quality may change.";
    if (["jpeg", "png", "webp", "gif", "bmp", "ico"].includes(kind)) {
      const list = [target("png"), target("jpeg", "JPEG has no transparency and uses lossy compression."), target("bmp"), target("gif", "GIF uses a limited color palette."), target("ico", "ICO stores a small icon-sized image."), target("pdf", "The image is placed on a PDF page at pixel size.")];
      if (webpOk) list.splice(2, 0, target("webp", imageNote));
      return list.filter((item) => item.id !== kind || kind === "jpeg" || kind === "png");
    }
    if (kind === "svg") {
      const list = [target("svg", "Scripts and event handlers are removed."), target("png", layoutNote), target("jpeg", layoutNote), target("pdf", layoutNote)];
      if (webpOk) list.splice(3, 0, target("webp", layoutNote));
      return list;
    }
    if (kind === "pdf") {
      return [
        target("png", "Each page becomes an image. Fine text can look softer."),
        target("jpeg", "Each page becomes a JPEG image. Layout is flattened."),
        target("txt", "Extracted text may not keep the original layout."),
        target("pdf", "Scripts are removed where the page can find them."),
      ];
    }
    if (["txt", "md", "html", "csv", "json", "xml", "rtf"].includes(kind)) {
      const list = [target("txt"), target("pdf", "Text is placed on simple PDF pages. Original layout is not kept."), target("html", layoutNote)];
      if (kind === "csv" || kind === "json") list.push(target("csv"), target("json", "JSON uses the first CSV row as keys when converting from CSV."));
      if (kind === "md") list.push(target("md"));
      if (kind === "html") list.push(target("html", "Scripts are removed."));
      return list.filter((item, idx, arr) => arr.findIndex((other) => other.id === item.id) === idx);
    }
    if (["docx", "odt", "pptx"].includes(kind)) {
      return [target("txt", "Extracted text does not keep the original layout."), target("pdf", "Extracted text is placed on simple PDF pages. Layout will change."), target("html", layoutNote)];
    }
    if (kind === "xlsx") {
      return [target("csv", "Sheets are flattened to rows of cell values."), target("txt", layoutNote), target("json", layoutNote), target("pdf", layoutNote)];
    }
    if (kind === "dxf") {
      return [target("svg", "Only lines, circles, and polylines are drawn."), target("png", layoutNote), target("pdf", layoutNote)];
    }
    if (kind === "stl") return [target("obj", "Triangle mesh is rewritten as OBJ."), target("stl")];
    if (kind === "obj") return [target("stl", "Faces are turned into STL triangles."), target("obj")];
    if (["wav", "mp3", "ogg", "flac", "m4a"].includes(kind)) {
      return [target("wav", "Audio is rewritten as uncompressed WAV. Tags are dropped.")];
    }
    if (["mp4", "webm", "mkv", "avi"].includes(kind)) {
      const list = [
        target("png", "A still frame is taken from the video."),
        target("jpeg", "A still frame is taken from the video."),
        target("wav", "Only the audio track is kept, if the browser can decode it."),
      ];
      if (kind !== "webm") list.push(target("webm", "The browser re-records the video. Quality and length may change."));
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

  async function convertCurrent(targetId) {
    if (!current) return;
    const name = baseName(current.file.name);
    const kind = current.kind;
    const buf = current.buf;
    setStatus(statusEl, "Converting…");
    if (["jpeg", "png", "webp", "gif", "bmp", "ico"].includes(kind)) {
      const bitmap = await bitmapFromBlob(current.file);
      const canvas = fitCanvas(bitmap.width || bitmap.naturalWidth, bitmap.height || bitmap.naturalHeight);
      canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      if (bitmap.close) bitmap.close();
      return canvasOutputs(canvas, targetId, name);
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
      if (rendered.canvases.length === 1) return canvasOutputs(rendered.canvases[0], targetId, name);
      const entries = [];
      for (let i = 0; i < rendered.canvases.length; i += 1) {
        const out = await canvasOutputs(rendered.canvases[i], targetId, `${name}-page-${i + 1}`);
        entries.push({ name: out.filename, data: new Uint8Array(await out.blob.arrayBuffer()) });
      }
      return { blob: zipStore(entries), filename: `${name}-pages.zip` };
    }
    if (["txt", "md", "html", "csv", "json", "xml", "rtf"].includes(kind)) {
      const text = current.text || decodeText(buf);
      if (targetId === "txt") {
        const plain = kind === "html" ? stripHtml(text) : kind === "rtf" ? stripRtf(text) : text;
        return { blob: new Blob([plain], { type: "text/plain" }), filename: `${name}.txt` };
      }
      if (targetId === "html") {
        const body = kind === "html" ? stripHtml(text) : text;
        const html = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><title>${name}</title></head><body><pre>${body.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</pre></body></html>`;
        return { blob: new Blob([html], { type: "text/html" }), filename: `${name}.html` };
      }
      if (targetId === "md") return { blob: new Blob([text], { type: "text/markdown" }), filename: `${name}.md` };
      if (targetId === "pdf") {
        const plain = kind === "html" ? stripHtml(text) : kind === "rtf" ? stripRtf(text) : text;
        return { blob: await textToPdf(plain), filename: `${name}.pdf` };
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
        return { blob: new Blob([text], { type: "text/csv" }), filename: `${name}.csv` };
      }
      if (targetId === "json") {
        if (kind === "csv") {
          const rows = csvRows(text);
          const keys = rows[0] || [];
          const data = rows.slice(1).map((row) => {
            const item = {};
            keys.forEach((key, idx) => {
              item[key] = row[idx] ?? "";
            });
            return item;
          });
          return { blob: new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }), filename: `${name}.json` };
        }
        return { blob: new Blob([text], { type: "application/json" }), filename: `${name}.json` };
      }
    }
    if (["docx", "odt", "pptx", "xlsx"].includes(kind)) {
      const extracted = await officeText(kind, buf);
      const text = typeof extracted === "string" ? extracted : extracted.text;
      if (targetId === "txt") return { blob: new Blob([text], { type: "text/plain" }), filename: `${name}.txt` };
      if (targetId === "html") {
        const html = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><title>${name}</title></head><body><pre>${text.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</pre></body></html>`;
        return { blob: new Blob([html], { type: "text/html" }), filename: `${name}.html` };
      }
      if (targetId === "pdf") return { blob: await textToPdf(text), filename: `${name}.pdf` };
      if (targetId === "csv" && extracted.rows) return { blob: new Blob([rowsToCsv(extracted.rows)], { type: "text/csv" }), filename: `${name}.csv` };
      if (targetId === "json" && extracted.rows) return { blob: new Blob([JSON.stringify(extracted.rows.map((row) => row[0]), null, 2)], { type: "application/json" }), filename: `${name}.json` };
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
    if (["wav", "mp3", "ogg", "flac", "m4a"].includes(kind)) {
      const audio = await decodeAudio(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
      return { blob: encodeWav(audio), filename: `${name}.wav` };
    }
    if (["mp4", "webm", "mkv", "avi"].includes(kind)) {
      if (targetId === "png" || targetId === "jpeg") return canvasOutputs(await videoFrame(current.file), targetId, name);
      if (targetId === "wav") {
        const audio = await decodeAudio(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
        return { blob: encodeWav(audio), filename: `${name}.wav` };
      }
      if (targetId === "webm") return { blob: await videoToWebm(current.file), filename: `${name}.webm` };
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
      });
      targetsEl.appendChild(button);
    });
    renderWarnings();
    targetsEl.hidden = false;
    syncConvertButton();
  }

  async function convertSelected() {
    if (!current || converting) return;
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
      if (results.length === 1) {
        downloadBlob(results[0].blob, results[0].filename);
        setStatus(statusEl, `Downloaded ${results[0].filename}.`);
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
        setStatus(statusEl, `Downloaded ${zipName}.`);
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

  async function readChosenFile(file) {
    if (!file) return null;
    if (file.size > MAX_VIDEO_BYTES) throw new Error("That file is larger than 200 MB.");
    const buf = new Uint8Array(await file.arrayBuffer());
    const detected = await detectType(buf, file.name);
    if (file.size > sizeLimitFor(detected.kind)) throw new Error(tooLargeMessage(detected.kind));
    if (detected.kind === "unknown" || detected.kind === "zip") {
      throw new Error("This page does not recognize that file type.");
    }
    return {
      file,
      buf,
      kind: detected.kind,
      text: detected.text,
      hasMacro: Boolean(detected.hasMacro),
    };
  }

  function resetConvertFile() {
    current = null;
    selectedTargets = [];
    if (fileInput) fileInput.value = "";
    renderFileList(fileList, [], () => {});
    targetsEl.hidden = true;
    targetsEl.replaceChildren();
    warnEl.hidden = true;
    warnEl.replaceChildren();
    fileNote.hidden = true;
    fileNote.textContent = "";
    syncConvertButton();
    setStatus(statusEl, "");
  }

  async function loadConvertFile(file) {
    current = null;
    selectedTargets = [];
    targetsEl.hidden = true;
    warnEl.hidden = true;
    syncConvertButton();
    setStatus(statusEl, "");
    if (!file) {
      renderFileList(fileList, [], () => {});
      fileNote.hidden = true;
      return;
    }
    renderFileList(fileList, [file], () => resetConvertFile());
    try {
      current = await readChosenFile(file);
      const label = TYPE_LABEL[current.kind] || current.kind;
      const macro = current.hasMacro ? " Embedded macros are left out of the conversion." : "";
      fileNote.hidden = false;
      fileNote.textContent = `${file.name} is ${label}. Only types this file can become are listed.${macro}`;
      if (!targetsFor(current.kind).length) {
        setStatus(statusEl, "No conversion is available for this file.", true);
      } else renderTargets(current);
    } catch (error) {
      fileNote.hidden = false;
      fileNote.textContent = error.message || "That file could not be read.";
      setStatus(statusEl, error.message || "That file could not be read.", true);
      syncConvertButton();
    }
  }

  function renderMergeFiles() {
    renderFileList(mergeList, mergeFiles, (index) => {
      mergeFiles.splice(index, 1);
      if (mergeInput) mergeInput.value = "";
      renderMergeFiles();
      setStatus(mergeNote, "");
    });
  }

  async function addMergeFiles(files) {
    const incoming = [...files];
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
    setStatus(mergeNote, problem, Boolean(problem));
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
        textOut.textContent = extractedText || "(No text was found.)";
        textDownload.hidden = false;
        setStatus(textNote, extractedText ? "Text extracted." : "No text was found in that PDF.");
      } catch (error) {
        setStatus(textNote, error.message || "The text could not be extracted.", true);
      }
    });
  }

  if (textDownload) {
    textDownload.addEventListener("click", () => {
      downloadBlob(new Blob([extractedText], { type: "text/plain" }), "extracted.txt");
    });
  }
})();
