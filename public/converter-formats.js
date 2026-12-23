/* Same-origin parsers for converter inputs the browser cannot decode itself. */
(() => {
  const MAX_PIXELS = 8192 * 8192;

  function ascii(buf, start, len) {
    let out = "";
    const end = Math.min(buf.length, start + len);
    for (let i = start; i < end; i += 1) out += String.fromCharCode(buf[i]);
    return out;
  }

  function u16le(buf, offset) {
    return buf[offset] | (buf[offset + 1] << 8);
  }
  function u32le(buf, offset) {
    return (buf[offset] | (buf[offset + 1] << 8) | (buf[offset + 2] << 16) | (buf[offset + 3] << 24)) >>> 0;
  }
  function u16be(buf, offset) {
    return (buf[offset] << 8) | buf[offset + 1];
  }
  function u32be(buf, offset) {
    return ((buf[offset] << 24) | (buf[offset + 1] << 16) | (buf[offset + 2] << 8) | buf[offset + 3]) >>> 0;
  }
  function i32be(buf, offset) {
    return (buf[offset] << 24) | (buf[offset + 1] << 16) | (buf[offset + 2] << 8) | buf[offset + 3];
  }

  function xmlDecode(text) {
    return String(text || "")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
      .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)));
  }

  function decodeUtf8(buf) {
    return new TextDecoder("utf-8", { fatal: false }).decode(buf);
  }

  function checkSize(width, height) {
    if (!width || !height || width * height > MAX_PIXELS) {
      throw new Error("This image is too large for this page to decode.");
    }
  }

  function canvasFromRgba(width, height, rgba) {
    checkSize(width, height);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const image = new ImageData(width, height);
    image.data.set(rgba);
    canvas.getContext("2d").putImageData(image, 0, 0);
    return canvas;
  }

  function decodeQoi(buf) {
    if (ascii(buf, 0, 4) !== "qoif" || buf.length < 14) throw new Error("This QOI file could not be read.");
    const width = u32be(buf, 4);
    const height = u32be(buf, 8);
    const channels = buf[12];
    checkSize(width, height);
    const rgba = new Uint8ClampedArray(width * height * 4);
    const index = new Uint8Array(64 * 4);
    let r = 0;
    let g = 0;
    let b = 0;
    let a = 255;
    let p = 14;
    let px = 0;
    const total = width * height;
    let run = 0;
    while (px < total) {
      if (run > 0) run -= 1;
      else if (p >= buf.length) throw new Error("This QOI file could not be read.");
      else {
        const b1 = buf[p];
        p += 1;
        if (b1 === 0xfe) {
          r = buf[p];
          g = buf[p + 1];
          b = buf[p + 2];
          p += 3;
        } else if (b1 === 0xff) {
          r = buf[p];
          g = buf[p + 1];
          b = buf[p + 2];
          a = buf[p + 3];
          p += 4;
        } else if ((b1 & 0xc0) === 0x00) {
          const at = (b1 & 63) * 4;
          r = index[at];
          g = index[at + 1];
          b = index[at + 2];
          a = index[at + 3];
        } else if ((b1 & 0xc0) === 0x40) {
          r = (r + ((b1 >> 4) & 3) - 2) & 255;
          g = (g + ((b1 >> 2) & 3) - 2) & 255;
          b = (b + (b1 & 3) - 2) & 255;
        } else if ((b1 & 0xc0) === 0x80) {
          const b2 = buf[p];
          p += 1;
          const dg = (b1 & 63) - 32;
          r = (r + dg + ((b2 >> 4) & 15) - 8) & 255;
          g = (g + dg) & 255;
          b = (b + dg + (b2 & 15) - 8) & 255;
        } else run = b1 & 63;
      }
      const hash = (r * 3 + g * 5 + b * 7 + a * 11) & 63;
      index[hash * 4] = r;
      index[hash * 4 + 1] = g;
      index[hash * 4 + 2] = b;
      index[hash * 4 + 3] = a;
      const o = px * 4;
      rgba[o] = r;
      rgba[o + 1] = g;
      rgba[o + 2] = b;
      rgba[o + 3] = channels === 4 || channels === 2 ? a : 255;
      px += 1;
    }
    return canvasFromRgba(width, height, rgba);
  }

  function decodeTga(buf) {
    if (buf.length < 18) throw new Error("This TGA file could not be read.");
    const idLen = buf[0];
    const colorMap = buf[1];
    const type = buf[2];
    const width = u16le(buf, 12);
    const height = u16le(buf, 14);
    const depth = buf[16];
    const desc = buf[17];
    if (colorMap) throw new Error("This TGA uses a color map this page cannot read.");
    if (![2, 3, 10, 11].includes(type)) throw new Error("This TGA type is not supported.");
    if (![8, 24, 32].includes(depth) && !(type === 3 || type === 11) ) {
      throw new Error("This TGA bit depth is not supported.");
    }
    checkSize(width, height);
    let p = 18 + idLen;
    const bpp = depth / 8;
    const pixels = width * height;
    const raw = new Uint8Array(pixels * bpp);
    if (type === 2 || type === 3) {
      if (p + raw.length > buf.length) throw new Error("This TGA file could not be read.");
      raw.set(buf.subarray(p, p + raw.length));
    } else {
      let o = 0;
      while (o < raw.length) {
        if (p >= buf.length) throw new Error("This TGA file could not be read.");
        const head = buf[p];
        p += 1;
        const count = (head & 127) + 1;
        if (head & 128) {
          if (p + bpp > buf.length) throw new Error("This TGA file could not be read.");
          for (let i = 0; i < count && o < raw.length; i += 1) {
            raw.set(buf.subarray(p, p + bpp), o);
            o += bpp;
          }
          p += bpp;
        } else {
          const n = count * bpp;
          if (p + n > buf.length) throw new Error("This TGA file could not be read.");
          raw.set(buf.subarray(p, p + n), o);
          o += n;
          p += n;
        }
      }
    }
    const rgba = new Uint8ClampedArray(pixels * 4);
    const top = Boolean(desc & 0x20);
    for (let y = 0; y < height; y += 1) {
      const srcY = top ? y : height - 1 - y;
      for (let x = 0; x < width; x += 1) {
        const si = (srcY * width + x) * bpp;
        const di = (y * width + x) * 4;
        if (bpp === 1) {
          rgba[di] = rgba[di + 1] = rgba[di + 2] = raw[si];
          rgba[di + 3] = 255;
        } else {
          rgba[di] = raw[si + 2];
          rgba[di + 1] = raw[si + 1];
          rgba[di + 2] = raw[si];
          rgba[di + 3] = bpp === 4 ? raw[si + 3] : 255;
        }
      }
    }
    return canvasFromRgba(width, height, rgba);
  }

  function decodeNetpbm(buf) {
    if (buf.length < 3 || buf[0] !== 0x50) throw new Error("This Netpbm file could not be read.");
    const kind = String.fromCharCode(buf[1]);
    if (!"123456".includes(kind)) throw new Error("This Netpbm file could not be read.");
    let i = 2;
    function skip() {
      while (i < buf.length) {
        if (buf[i] === 35) {
          while (i < buf.length && buf[i] !== 10) i += 1;
        } else if (buf[i] <= 32) i += 1;
        else break;
      }
    }
    function token() {
      skip();
      const start = i;
      while (i < buf.length && buf[i] > 32) i += 1;
      return decodeUtf8(buf.subarray(start, i));
    }
    const width = Number(token());
    const height = Number(token());
    const max = kind === "1" || kind === "4" ? 1 : Number(token());
    checkSize(width, height);
    if (kind !== "1" && kind !== "4") i += 1;
    const rgba = new Uint8ClampedArray(width * height * 4);
    const scale = max && max !== 255 ? 255 / max : 1;
    if (kind === "1" || kind === "2" || kind === "3") {
      const text = decodeUtf8(buf.subarray(i));
      const nums = text.trim().split(/\s+/).map(Number);
      let n = 0;
      for (let p = 0; p < width * height; p += 1) {
        const o = p * 4;
        if (kind === "1") {
          const v = nums[n] ? 0 : 255;
          n += 1;
          rgba[o] = rgba[o + 1] = rgba[o + 2] = v;
        } else if (kind === "2") {
          const v = Math.round((nums[n] || 0) * scale);
          n += 1;
          rgba[o] = rgba[o + 1] = rgba[o + 2] = v;
        } else {
          rgba[o] = Math.round((nums[n] || 0) * scale);
          rgba[o + 1] = Math.round((nums[n + 1] || 0) * scale);
          rgba[o + 2] = Math.round((nums[n + 2] || 0) * scale);
          n += 3;
        }
        rgba[o + 3] = 255;
      }
    } else if (kind === "4") {
      const row = Math.ceil(width / 8);
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          const bit = (buf[i + y * row + (x >> 3)] >> (7 - (x & 7))) & 1;
          const o = (y * width + x) * 4;
          rgba[o] = rgba[o + 1] = rgba[o + 2] = bit ? 0 : 255;
          rgba[o + 3] = 255;
        }
      }
    } else if (kind === "5") {
      for (let p = 0; p < width * height; p += 1) {
        const v = Math.round(buf[i + p] * scale);
        const o = p * 4;
        rgba[o] = rgba[o + 1] = rgba[o + 2] = v;
        rgba[o + 3] = 255;
      }
    } else {
      for (let p = 0; p < width * height; p += 1) {
        const o = p * 4;
        rgba[o] = Math.round(buf[i + p * 3] * scale);
        rgba[o + 1] = Math.round(buf[i + p * 3 + 1] * scale);
        rgba[o + 2] = Math.round(buf[i + p * 3 + 2] * scale);
        rgba[o + 3] = 255;
      }
    }
    return canvasFromRgba(width, height, rgba);
  }

  function decodeIcns(buf) {
    if (ascii(buf, 0, 4) !== "icns") throw new Error("This ICNS file could not be read.");
    let offset = 8;
    let best = null;
    while (offset + 8 <= buf.length) {
      const type = ascii(buf, offset, 4);
      const size = u32be(buf, offset + 4);
      if (size < 8 || offset + size > buf.length) break;
      const data = buf.subarray(offset + 8, offset + size);
      offset += size;
      if (data.length >= 8 && data[0] === 0x89 && data[1] === 0x50) {
        const width = u32be(data, 16) || 0;
        if (!best || width > best.width) best = { png: data, width };
      }
    }
    if (!best) throw new Error("This ICNS file has no PNG image this page can read.");
    return best.png;
  }

  function decodeDds(buf) {
    if (ascii(buf, 0, 4) !== "DDS ") throw new Error("This DDS file could not be read.");
    const height = u32le(buf, 12);
    const width = u32le(buf, 16);
    const pfFlags = u32le(buf, 80);
    const fourcc = ascii(buf, 84, 4);
    const rgbBits = u32le(buf, 88);
    checkSize(width, height);
    if (fourcc.trim() && fourcc !== "\0\0\0\0" && !(pfFlags & 0x40)) {
      throw new Error("This DDS uses a compressed layout this page cannot convert.");
    }
    if (!(pfFlags & 0x40) || (rgbBits !== 24 && rgbBits !== 32)) {
      throw new Error("This DDS uses a layout this page cannot convert.");
    }
    const rMask = u32le(buf, 92);
    const gMask = u32le(buf, 96);
    const bMask = u32le(buf, 100);
    const aMask = u32le(buf, 104);
    const bpp = rgbBits / 8;
    const start = 128;
    if (start + width * height * bpp > buf.length) throw new Error("This DDS file could not be read.");
    function channel(pixel, mask) {
      if (!mask) return 0;
      let shift = 0;
      let m = mask;
      while ((m & 1) === 0) {
        m >>>= 1;
        shift += 1;
      }
      let bits = 0;
      while (m & 1) {
        bits += 1;
        m >>>= 1;
      }
      const max = (1 << bits) - 1;
      return Math.round((((pixel & mask) >>> shift) * 255) / max);
    }
    const rgba = new Uint8ClampedArray(width * height * 4);
    for (let i = 0; i < width * height; i += 1) {
      let pixel = 0;
      const at = start + i * bpp;
      for (let b = 0; b < bpp; b += 1) pixel |= buf[at + b] << (8 * b);
      const o = i * 4;
      rgba[o] = channel(pixel, rMask);
      rgba[o + 1] = channel(pixel, gMask);
      rgba[o + 2] = channel(pixel, bMask);
      rgba[o + 3] = aMask ? channel(pixel, aMask) : 255;
    }
    return canvasFromRgba(width, height, rgba);
  }

  function decodePsd(buf) {
    if (ascii(buf, 0, 4) !== "8BPS") throw new Error("This PSD file could not be read.");
    const version = u16be(buf, 4);
    if (version !== 1) throw new Error("This Photoshop file is a PSB, which this page cannot convert.");
    const channels = u16be(buf, 12);
    const height = u32be(buf, 14);
    const width = u32be(buf, 18);
    const depth = u16be(buf, 22);
    const mode = u16be(buf, 24);
    checkSize(width, height);
    if (depth !== 8) throw new Error("This PSD is not 8-bit, so this page cannot convert it.");
    if (mode !== 3 && mode !== 1) throw new Error("This PSD color mode is not RGB or grayscale.");
    let offset = 26;
    const colorLen = u32be(buf, offset);
    offset += 4 + colorLen;
    const resLen = u32be(buf, offset);
    offset += 4 + resLen;
    const layerLen = u32be(buf, offset);
    offset += 4 + layerLen;
    const compression = u16be(buf, offset);
    offset += 2;
    const plane = width * height;
    const planes = [];
    if (compression === 0) {
      for (let c = 0; c < channels; c += 1) {
        planes.push(buf.subarray(offset, offset + plane));
        offset += plane;
      }
    } else if (compression === 1) {
      const counts = [];
      for (let c = 0; c < channels; c += 1) {
        for (let y = 0; y < height; y += 1) {
          counts.push(u16be(buf, offset));
          offset += 2;
        }
      }
      let ci = 0;
      for (let c = 0; c < channels; c += 1) {
        const out = new Uint8Array(plane);
        let o = 0;
        for (let y = 0; y < height; y += 1) {
          const rowBytes = counts[ci];
          ci += 1;
          const end = offset + rowBytes;
          while (offset < end && o < (y + 1) * width) {
            const n = buf[offset];
            offset += 1;
            if (n === 128) continue;
            if (n < 128) {
              const len = n + 1;
              out.set(buf.subarray(offset, offset + len), o);
              offset += len;
              o += len;
            } else {
              const len = 257 - n;
              const value = buf[offset];
              offset += 1;
              out.fill(value, o, o + len);
              o += len;
            }
          }
          offset = end;
        }
        planes.push(out);
      }
    } else throw new Error("This PSD compression is not supported.");
    const rgba = new Uint8ClampedArray(plane * 4);
    for (let i = 0; i < plane; i += 1) {
      const o = i * 4;
      if (mode === 1) {
        rgba[o] = rgba[o + 1] = rgba[o + 2] = planes[0][i];
        rgba[o + 3] = channels > 1 ? planes[1][i] : 255;
      } else {
        rgba[o] = planes[0][i];
        rgba[o + 1] = planes[1] ? planes[1][i] : planes[0][i];
        rgba[o + 2] = planes[2] ? planes[2][i] : planes[0][i];
        rgba[o + 3] = channels > 3 ? planes[3][i] : 255;
      }
    }
    return { canvas: canvasFromRgba(width, height, rgba), note: channels > 3 ? "Transparency was kept when the file stored it." : "" };
  }

  function largestJpeg(buf) {
    let best = null;
    for (let i = 0; i < buf.length - 3; i += 1) {
      if (buf[i] === 0xff && buf[i + 1] === 0xd8 && buf[i + 2] === 0xff) {
        for (let j = i + 3; j < buf.length - 1; j += 1) {
          if (buf[j] === 0xff && buf[j + 1] === 0xd9) {
            const slice = buf.subarray(i, j + 2);
            if (!best || slice.length > best.length) best = slice;
            i = j + 1;
            break;
          }
        }
      }
    }
    return best;
  }

  function decodeAiff(buf) {
    if (ascii(buf, 0, 4) !== "FORM") throw new Error("This AIFF file could not be read.");
    const form = ascii(buf, 8, 4);
    if (form !== "AIFF" && form !== "AIFC") throw new Error("This AIFF file could not be read.");
    let offset = 12;
    let channels = 0;
    let frames = 0;
    let bits = 0;
    let rate = 0;
    let comm = "";
    let data = null;
    while (offset + 8 <= buf.length) {
      const id = ascii(buf, offset, 4);
      const size = u32be(buf, offset + 4);
      const start = offset + 8;
      if (id === "COMM") {
        channels = u16be(buf, start);
        frames = u32be(buf, start + 2);
        bits = u16be(buf, start + 6);
        rate = readAiffRate(buf, start + 8);
        comm = size >= 22 ? ascii(buf, start + 18, 4) : "NONE";
      } else if (id === "SSND") {
        const dataOff = u32be(buf, start);
        data = buf.subarray(start + 8 + dataOff, start + size);
      }
      offset = start + size + (size & 1);
    }
    if (!channels || !data) throw new Error("This AIFF file could not be read.");
    if (form === "AIFC" && comm && comm !== "NONE" && comm !== "twos" && comm !== "sowt") {
      throw new Error("This AIFF-C file uses compression this page cannot convert.");
    }
    const little = comm === "sowt";
    const bytes = bits / 8;
    if (![1, 2, 3, 4].includes(bytes)) throw new Error("This AIFF sample size is not supported.");
    const samples = Math.min(frames, Math.floor(data.length / (channels * bytes)));
    const pcm = new Float32Array(samples * channels);
    for (let i = 0; i < samples * channels; i += 1) {
      const at = i * bytes;
      let value = 0;
      if (bytes === 1) value = (data[at] - 128) / 128;
      else if (bytes === 2) {
        const raw = little ? (data[at] | (data[at + 1] << 8)) : ((data[at] << 8) | data[at + 1]);
        value = ((raw << 16) >> 16) / 32768;
      } else if (bytes === 3) {
        let raw = little
          ? (data[at] | (data[at + 1] << 8) | (data[at + 2] << 16))
          : ((data[at] << 16) | (data[at + 1] << 8) | data[at + 2]);
        if (raw & 0x800000) raw |= ~0xffffff;
        value = raw / 8388608;
      } else {
        const raw = little ? u32le(data, at) : u32be(data, at);
        value = (raw | 0) / 2147483648;
      }
      pcm[i] = value;
    }
    return { channels, rate: Math.round(rate) || 44100, samples, pcm };
  }

  function readAiffRate(buf, offset) {
    const exp = u16be(buf, offset);
    let hi = u32be(buf, offset + 2);
    let lo = u32be(buf, offset + 6);
    if (exp === 0 && hi === 0 && lo === 0) return 0;
    const sign = exp & 0x8000 ? -1 : 1;
    const e = (exp & 0x7fff) - 16383;
    const mant = hi * 2 ** -31 + lo * 2 ** -63;
    return sign * mant * 2 ** e;
  }

  function readCfb(buf) {
    if (buf.length < 512 || buf[0] !== 0xd0 || buf[1] !== 0xcf) throw new Error("This Office file could not be read.");
    const sectorSize = 1 << u16le(buf, 30);
    const miniSize = 1 << u16le(buf, 32);
    const fatCount = u32le(buf, 44);
    const dirStart = u32le(buf, 48);
    const miniCutoff = u32le(buf, 56);
    const miniFatStart = u32le(buf, 60);
    const difatStart = u32le(buf, 68);
    const difatCount = u32le(buf, 72);
    if (sectorSize !== 512 && sectorSize !== 4096) throw new Error("This Office file could not be read.");
    function sector(id) {
      const start = 512 + id * sectorSize;
      if (id < 0 || start + sectorSize > buf.length) throw new Error("This Office file could not be read.");
      return buf.subarray(start, start + sectorSize);
    }
    const fatIds = [];
    for (let i = 0; i < 109; i += 1) {
      const id = u32le(buf, 76 + i * 4);
      if (id < 0xfffffffa) fatIds.push(id);
    }
    let dif = difatStart;
    for (let n = 0; n < difatCount && dif < 0xfffffffa; n += 1) {
      const block = sector(dif);
      const entries = sectorSize / 4 - 1;
      for (let i = 0; i < entries; i += 1) {
        const id = u32le(block, i * 4);
        if (id < 0xfffffffa) fatIds.push(id);
      }
      dif = u32le(block, sectorSize - 4);
    }
    if (fatIds.length < fatCount) throw new Error("This Office file could not be read.");
    const fat = [];
    fatIds.forEach((id) => {
      const block = sector(id);
      for (let i = 0; i < sectorSize; i += 4) fat.push(u32le(block, i));
    });
    function chain(start) {
      const out = [];
      let id = start;
      const seen = new Set();
      while (id < 0xfffffffa) {
        if (seen.has(id) || out.length > 200000) throw new Error("This Office file could not be read.");
        seen.add(id);
        out.push(id);
        id = fat[id];
        if (id === undefined) break;
      }
      return out;
    }
    function readChain(start, size) {
      const ids = chain(start);
      const out = new Uint8Array(ids.length * sectorSize);
      ids.forEach((id, idx) => out.set(sector(id), idx * sectorSize));
      return size ? out.subarray(0, size) : out;
    }
    const dir = readChain(dirStart);
    const entries = [];
    for (let i = 0; i + 128 <= dir.length; i += 128) {
      const nameLen = u16le(dir, i + 64);
      let name = "";
      for (let c = 0; c < Math.max(0, nameLen / 2 - 1); c += 1) name += String.fromCharCode(u16le(dir, i + c * 2));
      entries.push({
        name,
        type: dir[i + 66],
        start: u32le(dir, i + 116),
        size: u32le(dir, i + 120),
      });
    }
    const root = entries.find((entry) => entry.type === 5);
    const miniFat = miniFatStart < 0xfffffffa ? readChain(miniFatStart) : new Uint8Array();
    const miniStream = root ? readChain(root.start, root.size) : new Uint8Array();
    function readMini(start, size) {
      const out = new Uint8Array(size);
      let id = start;
      let written = 0;
      const seen = new Set();
      while (id < 0xfffffffa && written < size) {
        if (seen.has(id)) throw new Error("This Office file could not be read.");
        seen.add(id);
        const src = miniStream.subarray(id * miniSize, id * miniSize + miniSize);
        const take = Math.min(miniSize, size - written);
        out.set(src.subarray(0, take), written);
        written += take;
        id = u32le(miniFat, id * 4);
      }
      return out;
    }
    function stream(name) {
      const entry = entries.find((item) => item.name === name && item.type === 2);
      if (!entry) return null;
      if (entry.size < miniCutoff) return readMini(entry.start, entry.size);
      return readChain(entry.start, entry.size);
    }
    return { stream, entries };
  }

  function extractDoc(buf) {
    const cfb = readCfb(buf);
    if (cfb.stream("EncryptedPackage") || cfb.entries.some((entry) => /encrypt/i.test(entry.name))) {
      throw new Error("This Word file is encrypted, so it cannot be converted.");
    }
    const word = cfb.stream("WordDocument");
    if (!word || word.length < 32) throw new Error("This Word file could not be read.");
    const flags = u16le(word, 10);
    if (flags & 0x0100) throw new Error("This Word file is encrypted, so it cannot be converted.");
    const table = cfb.stream(flags & 0x0200 ? "1Table" : "0Table") || cfb.stream("0Table") || cfb.stream("1Table");
    const nFib = u16le(word, 2);
    let text = "";
    if (table && nFib >= 0x00c1 && word.length > 0x01a6) {
      text = docPieces(word, table);
    }
    if (!text) text = scanOfficeText(word);
    if (!text.trim()) throw new Error("No text was found in this Word file.");
    return text.replace(/\r/g, "\n").replace(/\u0007/g, "\t").replace(/\n{3,}/g, "\n\n").trim();
  }

  function docPieces(word, table) {
    const fcClx = u32le(word, 0x01a2);
    const lcbClx = u32le(word, 0x01a6);
    if (!lcbClx || fcClx + lcbClx > table.length) return "";
    let offset = fcClx;
    const end = fcClx + lcbClx;
    while (offset < end && table[offset] === 1) {
      const skip = u16le(table, offset + 1);
      offset += 3 + skip;
    }
    if (offset >= end || table[offset] !== 2) return "";
    const lcb = u32le(table, offset + 1);
    const plc = offset + 5;
    if (plc + lcb > table.length || lcb < 16) return "";
    const pieceCount = Math.floor((lcb - 4) / 12);
    let out = "";
    for (let i = 0; i < pieceCount; i += 1) {
      const cpStart = u32le(table, plc + i * 4);
      const cpEnd = u32le(table, plc + (i + 1) * 4);
      const desc = plc + (pieceCount + 1) * 4 + i * 8;
      const fc = u32le(table, desc + 2);
      const compressed = Boolean(fc & 0x40000000);
      const start = compressed ? (fc & 0x3fffffff) / 2 : fc & 0x3fffffff;
      const chars = Math.max(0, cpEnd - cpStart);
      if (compressed) {
        for (let c = 0; c < chars && start + c < word.length; c += 1) out += String.fromCharCode(word[start + c]);
      } else {
        for (let c = 0; c < chars && start + c * 2 + 1 < word.length; c += 1) {
          out += String.fromCharCode(u16le(word, start + c * 2));
        }
      }
    }
    return out;
  }

  function scanOfficeText(buf) {
    let out = "";
    let run = "";
    for (let i = 0; i < buf.length; i += 1) {
      const c = buf[i];
      if (c === 9 || c === 10 || c === 13 || (c >= 32 && c < 127)) run += String.fromCharCode(c);
      else {
        if (run.length >= 4) out += `${run}\n`;
        run = "";
      }
    }
    if (run.length >= 4) out += run;
    if (out.trim()) return out;
    for (let i = 0; i + 1 < buf.length; i += 2) {
      const c = u16le(buf, i);
      if (c === 9 || c === 10 || c === 13 || (c >= 32 && c < 127)) run += String.fromCharCode(c);
      else {
        if (run.length >= 4) out += `${run}\n`;
        run = "";
      }
    }
    return out;
  }

  function extractXls(buf) {
    const cfb = readCfb(buf);
    const book = cfb.stream("Workbook") || cfb.stream("Book");
    if (!book) {
      if (cfb.stream("EncryptedPackage")) throw new Error("This Excel file is encrypted, so it cannot be converted.");
      throw new Error("This Excel file could not be read.");
    }
    const rows = [];
    const sst = [];
    let offset = 0;
    let sheet = 0;
    const grid = [];
    function cell(r, c, value) {
      if (!grid[r]) grid[r] = [];
      grid[r][c] = value;
    }
    while (offset + 4 <= book.length) {
      const type = u16le(book, offset);
      const size = u16le(book, offset + 2);
      const data = book.subarray(offset + 4, offset + 4 + size);
      offset += 4 + size;
      if (type === 0x002f) throw new Error("This Excel file is encrypted, so it cannot be converted.");
      if (type === 0x0809) sheet += 1;
      if (type === 0x00fc) parseSst(data, sst, book, offset);
      if (type === 0x00fd && data.length >= 10) {
        const r = u16le(data, 0);
        const c = u16le(data, 2);
        const idx = u32le(data, 6);
        cell(r, c, sst[idx] || "");
      }
      if (type === 0x0203 && data.length >= 14) cell(u16le(data, 0), u16le(data, 2), readF64(data, 6));
      if (type === 0x027e && data.length >= 10) cell(u16le(data, 0), u16le(data, 2), decodeRk(u32le(data, 6)));
      if (type === 0x00bd && data.length >= 6) {
        const r = u16le(data, 0);
        const c0 = u16le(data, 2);
        const c1 = u16le(data, size - 2);
        let p = 4;
        for (let c = c0; c <= c1 && p + 6 <= data.length; c += 1) {
          cell(r, c, decodeRk(u32le(data, p + 2)));
          p += 6;
        }
      }
      if (type === 0x0204 && data.length >= 8) {
        const len = u16le(data, 6);
        cell(u16le(data, 0), u16le(data, 2), decodeUtf8(data.subarray(8, 8 + len)));
      }
      if (type === 0x0006 && data.length >= 14) {
        const r = u16le(data, 0);
        const c = u16le(data, 2);
        if (data[12] === 0xff && data[13] === 0xff) cell(r, c, "");
        else cell(r, c, readF64(data, 6));
      }
      if (type === 0x000a) {
        grid.forEach((row) => {
          if (row) rows.push(row.map((value) => (value == null ? "" : value)));
        });
        grid.length = 0;
      }
    }
    if (!rows.length) throw new Error("No cell values were found in this Excel file.");
    return rows;
  }

  function parseSst(first, sst, book, nextOffset) {
    let data = first;
    let extra = nextOffset;
    if (first.length >= 8) {
      const total = u32le(first, 4);
      let p = 8;
      while (sst.length < total && p < data.length) {
        if (p + 3 > data.length) break;
        const len = u16le(data, p);
        const flags = data[p + 2];
        p += 3;
        const wide = flags & 1;
        const rich = flags & 8;
        const asian = flags & 4;
        let skip = 0;
        if (rich) {
          skip += 2;
        }
        if (asian) skip += 4;
        p += skip;
        const bytes = wide ? len * 2 : len;
        if (p + bytes > data.length) break;
        if (wide) {
          let text = "";
          for (let i = 0; i < len; i += 1) text += String.fromCharCode(u16le(data, p + i * 2));
          sst.push(text);
        } else sst.push(decodeUtf8(data.subarray(p, p + len)));
        p += bytes;
      }
    }
    void extra;
    void book;
  }

  function decodeRk(rk) {
    let value;
    if (rk & 2) value = rk >> 2;
    else {
      const buf = new ArrayBuffer(8);
      new DataView(buf).setUint32(4, rk & 0xfffffffc, true);
      value = new DataView(buf).getFloat64(0, true);
    }
    if (rk & 1) value /= 100;
    return value;
  }

  function readF64(buf, offset) {
    const copy = buf.subarray(offset, offset + 8);
    const view = new DataView(copy.buffer, copy.byteOffset, 8);
    return view.getFloat64(0, true);
  }

  function extractPpt(buf) {
    const cfb = readCfb(buf);
    if (cfb.stream("EncryptedPackage")) throw new Error("This PowerPoint file is encrypted, so it cannot be converted.");
    const ppt = cfb.stream("PowerPoint Document");
    if (!ppt) throw new Error("This PowerPoint file could not be read.");
    const parts = [];
    function walk(data, start, end) {
      let offset = start;
      while (offset + 8 <= end) {
        const ver = u16le(data, offset);
        const type = u16le(data, offset + 2);
        const size = u32le(data, offset + 4);
        const body = offset + 8;
        if (body + size > end) break;
        if ((ver & 0xf) === 0xf) walk(data, body, body + size);
        else if (type === 4000) {
          let text = "";
          for (let i = 0; i + 1 < size; i += 2) text += String.fromCharCode(u16le(data, body + i));
          if (text.trim()) parts.push(text.trim());
        } else if (type === 4008) {
          const text = decodeUtf8(data.subarray(body, body + size)).trim();
          if (text) parts.push(text);
        }
        offset = body + size;
      }
    }
    walk(ppt, 0, ppt.length);
    if (!parts.length) {
      const scanned = scanOfficeText(ppt).trim();
      if (!scanned) throw new Error("No slide text was found in this PowerPoint file.");
      return scanned;
    }
    return parts.join("\n");
  }

  function odsRows(xml) {
    const rows = [];
    String(xml || "").replace(/<table:table\b[\s\S]*?<\/table:table>/g, (table) => {
      table.replace(/<table:table-row\b[\s\S]*?<\/table:table-row>/g, (row) => {
        const cells = [];
        row.replace(/<table:table-cell\b([^>]*)\/>|<table:table-cell\b([^>]*)>([\s\S]*?)<\/table:table-cell>/g, (_, emptyAttrs, attrs, inner) => {
          const attr = emptyAttrs || attrs || "";
          const repeat = Number((attr.match(/table:number-columns-repeated="(\d+)"/) || [])[1] || 1);
          const valueMatch = attr.match(/office:value="([^"]*)"/) || attr.match(/office:string-value="([^"]*)"/);
          const text = valueMatch ? xmlDecode(valueMatch[1]) : xmlDecode(String(inner || "").replace(/<[^>]+>/g, ""));
          for (let i = 0; i < Math.min(repeat, 64); i += 1) cells.push(text);
          return "";
        });
        if (cells.some((value) => value !== "")) rows.push(cells);
        return "";
      });
      return "";
    });
    return rows;
  }

  function odpText(xml) {
    const slides = [];
    String(xml || "").replace(/<draw:page\b[\s\S]*?<\/draw:page>/g, (page, idx) => {
      const text = xmlDecode(page.replace(/<text:line-break\b[^/]*\/>/g, "\n").replace(/<\/text:p>/g, "\n").replace(/<[^>]+>/g, "")).replace(/\n{3,}/g, "\n\n").trim();
      slides.push(`Slide ${slides.length + 1}\n${text}`);
      return "";
    });
    return slides.join("\n\n").trim();
  }

  function parseTar(buf) {
    const entries = [];
    let offset = 0;
    while (offset + 512 <= buf.length) {
      const header = buf.subarray(offset, offset + 512);
      if (header.every((byte) => byte === 0)) break;
      const name = tarString(header, 0, 100);
      const prefix = tarString(header, 345, 155);
      const path = prefix ? `${prefix}/${name}` : name;
      const size = parseInt(tarString(header, 124, 12).replace(/\0/g, "").trim(), 8) || 0;
      const type = String.fromCharCode(header[156] || 48);
      offset += 512;
      const data = buf.subarray(offset, offset + size);
      offset += Math.ceil(size / 512) * 512;
      if (!path || path.endsWith("/")) continue;
      if (type === "0" || type === "\0" || type === "7") entries.push({ name: path, data });
    }
    return entries;
  }

  function tarString(buf, start, len) {
    let out = "";
    for (let i = 0; i < len; i += 1) {
      const c = buf[start + i];
      if (!c) break;
      out += String.fromCharCode(c);
    }
    return out.trim();
  }

  function looksTar(buf) {
    return buf.length >= 512 && ascii(buf, 257, 5) === "ustar";
  }

  function parse3mf(xml) {
    const vertices = [];
    const triangles = [];
    String(xml || "").replace(/<vertex\b[^>]*>/g, (tag) => {
      vertices.push([
        Number((tag.match(/\bx="([^"]+)"/) || [])[1]),
        Number((tag.match(/\by="([^"]+)"/) || [])[1]),
        Number((tag.match(/\bz="([^"]+)"/) || [])[1]),
      ]);
      return "";
    });
    String(xml || "").replace(/<triangle\b[^>]*>/g, (tag) => {
      const a = Number((tag.match(/\bv1="([^"]+)"/) || [])[1]);
      const b = Number((tag.match(/\bv2="([^"]+)"/) || [])[1]);
      const c = Number((tag.match(/\bv3="([^"]+)"/) || [])[1]);
      const tri = [vertices[a], vertices[b], vertices[c]];
      if (tri.every((v) => v && v.every((n) => Number.isFinite(n)))) triangles.push(tri);
      return "";
    });
    if (!triangles.length) throw new Error("This 3MF file has no mesh this page can read.");
    return triangles;
  }

  function parsePly(buf) {
    const textHead = decodeUtf8(buf.subarray(0, Math.min(buf.length, 4096)));
    if (!/^ply/m.test(textHead)) throw new Error("This PLY file could not be read.");
    const headerEnd = textHead.indexOf("end_header");
    if (headerEnd < 0) throw new Error("This PLY file could not be read.");
    const header = textHead.slice(0, headerEnd);
    const format = /format\s+(\S+)/.exec(header);
    const vertexCount = Number((/element vertex\s+(\d+)/.exec(header) || [])[1] || 0);
    const faceCount = Number((/element face\s+(\d+)/.exec(header) || [])[1] || 0);
    if (!faceCount) throw new Error("This PLY file is a point cloud with no faces.");
    const bodyStart = buf.indexOf(10, new TextEncoder().encode(textHead.slice(0, headerEnd + 10)).length - 1) + 1;
    const vertices = [];
    const triangles = [];
    if (format && format[1] === "ascii") {
      const lines = decodeUtf8(buf.subarray(bodyStart)).trim().split(/\n/);
      for (let i = 0; i < vertexCount; i += 1) {
        const parts = lines[i].trim().split(/\s+/);
        vertices.push([Number(parts[0]), Number(parts[1]), Number(parts[2])]);
      }
      for (let i = 0; i < faceCount; i += 1) {
        const parts = lines[vertexCount + i].trim().split(/\s+/).map(Number);
        const n = parts[0];
        const idx = parts.slice(1, 1 + n);
        for (let k = 1; k < idx.length - 1; k += 1) {
          triangles.push([vertices[idx[0]], vertices[idx[k]], vertices[idx[k + 1]]]);
        }
      }
    } else if (format && format[1] === "binary_little_endian") {
      let offset = bodyStart;
      for (let i = 0; i < vertexCount; i += 1) {
        vertices.push([readF32le(buf, offset), readF32le(buf, offset + 4), readF32le(buf, offset + 8)]);
        offset += 12;
        while (offset < buf.length && header.includes("property") && false) break;
      }
      throwIfWeirdPly(header);
      for (let i = 0; i < faceCount; i += 1) {
        const n = buf[offset];
        offset += 1;
        const idx = [];
        for (let k = 0; k < n; k += 1) {
          idx.push(u32le(buf, offset));
          offset += 4;
        }
        for (let k = 1; k < idx.length - 1; k += 1) triangles.push([vertices[idx[0]], vertices[idx[k]], vertices[idx[k + 1]]]);
      }
    } else throw new Error("This PLY format is not supported.");
    const clean = triangles.filter((tri) => tri.every((v) => v && v.every((n) => Number.isFinite(n))));
    if (!clean.length) throw new Error("This PLY file has no faces this page can read.");
    return clean;
  }

  function throwIfWeirdPly(header) {
    const props = header.split("element vertex")[1] || "";
    const face = props.split("element face")[0] || props;
    const extras = (face.match(/property /g) || []).length;
    if (extras > 3) throw new Error("This binary PLY has extra vertex fields this page cannot read.");
  }

  function readF32le(buf, offset) {
    const copy = new Uint8Array(4);
    copy.set(buf.subarray(offset, offset + 4));
    return new DataView(copy.buffer).getFloat32(0, true);
  }

  function parseGlb(buf) {
    if (ascii(buf, 0, 4) !== "glTF") throw new Error("This GLB file could not be read.");
    const jsonLen = u32le(buf, 12);
    const json = decodeUtf8(buf.subarray(20, 20 + jsonLen));
    const binStart = 20 + jsonLen + 8;
    const bin = buf.subarray(binStart);
    return meshFromGltf(JSON.parse(json), bin);
  }

  function meshFromGltf(doc, bin) {
    if (!doc || !Array.isArray(doc.meshes) || !doc.meshes.length) throw new Error("This glTF file has no mesh.");
    if ((doc.buffers || []).some((buffer) => buffer.uri && !String(buffer.uri).startsWith("data:"))) {
      throw new Error("This glTF file points at another file, so the mesh is incomplete.");
    }
    const triangles = [];
    function accessorValues(index, comps) {
      const acc = doc.accessors[index];
      const view = doc.bufferViews[acc.bufferView];
      const start = (view.byteOffset || 0) + (acc.byteOffset || 0);
      const out = [];
      const count = acc.count;
      for (let i = 0; i < count; i += 1) {
        const item = [];
        for (let c = 0; c < comps; c += 1) {
          const at = start + (i * comps + c) * 4;
          item.push(acc.componentType === 5126 ? readF32le(bin, at) : u32le(bin, at));
        }
        out.push(comps === 1 ? item[0] : item);
      }
      return out;
    }
    doc.meshes.forEach((mesh) => {
      (mesh.primitives || []).forEach((prim) => {
        if (prim.attributes == null || prim.attributes.POSITION == null) return;
        const pos = accessorValues(prim.attributes.POSITION, 3);
        if (prim.indices == null) {
          for (let i = 0; i + 2 < pos.length; i += 3) triangles.push([pos[i], pos[i + 1], pos[i + 2]]);
        } else {
          const acc = doc.accessors[prim.indices];
          const view = doc.bufferViews[acc.bufferView];
          const start = (view.byteOffset || 0) + (acc.byteOffset || 0);
          const idx = [];
          for (let i = 0; i < acc.count; i += 1) {
            if (acc.componentType === 5123) idx.push(u16le(bin, start + i * 2));
            else if (acc.componentType === 5125) idx.push(u32le(bin, start + i * 4));
            else idx.push(bin[start + i]);
          }
          for (let i = 0; i + 2 < idx.length; i += 3) triangles.push([pos[idx[i]], pos[idx[i + 1]], pos[idx[i + 2]]]);
        }
      });
    });
    if (!triangles.length) throw new Error("This glTF file has no triangles this page can read.");
    return triangles;
  }

  function parseGltfJson(text) {
    const doc = JSON.parse(text);
    if ((doc.buffers || []).some((buffer) => buffer.uri && !String(buffer.uri).startsWith("data:"))) {
      throw new Error("This glTF file points at another file, so the mesh is incomplete.");
    }
    const embedded = (doc.buffers || [])[0];
    if (!embedded || !embedded.uri || !embedded.uri.startsWith("data:")) {
      throw new Error("This glTF file has no embedded mesh.");
    }
    const comma = embedded.uri.indexOf(",");
    const bin = Uint8Array.from(atob(embedded.uri.slice(comma + 1)), (ch) => ch.charCodeAt(0));
    return meshFromGltf(doc, bin);
  }

  function unfoldIcs(text) {
    return String(text || "").replace(/\r\n/g, "\n").replace(/\n[ \t]/g, "");
  }

  function parseIcs(text) {
    const src = unfoldIcs(text);
    if (!/BEGIN:VCALENDAR/i.test(src)) throw new Error("This calendar file could not be read.");
    const events = [];
    src.split(/BEGIN:VEVENT/i).slice(1).forEach((block) => {
      const body = block.split(/END:VEVENT/i)[0];
      const item = {};
      body.split("\n").forEach((line) => {
        const cut = line.indexOf(":");
        if (cut < 0) return;
        const key = line.slice(0, cut).split(";")[0].toUpperCase();
        item[key] = line.slice(cut + 1).trim();
      });
      events.push({
        summary: item.SUMMARY || "",
        start: item.DTSTART || "",
        end: item.DTEND || "",
        location: item.LOCATION || "",
        description: item.DESCRIPTION || "",
      });
    });
    if (!events.length) throw new Error("No events were found in this calendar file.");
    return events;
  }

  function parseVcf(text) {
    const src = unfoldIcs(text);
    if (!/BEGIN:VCARD/i.test(src)) throw new Error("This contact file could not be read.");
    const cards = [];
    src.split(/BEGIN:VCARD/i).slice(1).forEach((block) => {
      const body = block.split(/END:VCARD/i)[0];
      const item = { name: "", email: "", tel: "", org: "" };
      body.split("\n").forEach((line) => {
        const cut = line.indexOf(":");
        if (cut < 0) return;
        const key = line.slice(0, cut).split(";")[0].toUpperCase();
        const value = line.slice(cut + 1).trim();
        if (key === "FN") item.name = value;
        if (key === "EMAIL") item.email = item.email ? `${item.email}; ${value}` : value;
        if (key === "TEL") item.tel = item.tel ? `${item.tel}; ${value}` : value;
        if (key === "ORG") item.org = value;
      });
      cards.push(item);
    });
    if (!cards.length) throw new Error("No contacts were found in this file.");
    return cards;
  }

  function parseGpx(text) {
    const points = [];
    String(text || "").replace(/<(?:trkpt|wpt|rtept)\b([^>]*)>([\s\S]*?)<\/(?:trkpt|wpt|rtept)>/g, (_, attrs, inner) => {
      points.push({
        lat: (attrs.match(/lat="([^"]+)"/) || [])[1] || "",
        lon: (attrs.match(/lon="([^"]+)"/) || [])[1] || "",
        ele: ((inner.match(/<ele>([^<]*)<\/ele>/) || [])[1] || "").trim(),
        name: xmlDecode(((inner.match(/<name>([^<]*)<\/name>/) || [])[1] || "").trim()),
        time: ((inner.match(/<time>([^<]*)<\/time>/) || [])[1] || "").trim(),
      });
      return "";
    });
    if (!points.length) throw new Error("No points were found in this GPX file.");
    return points;
  }

  function parseKml(text) {
    const points = [];
    String(text || "").replace(/<Placemark\b[\s\S]*?<\/Placemark>/g, (mark) => {
      const name = xmlDecode(((mark.match(/<name>([^<]*)<\/name>/) || [])[1] || "").trim());
      const coord = ((mark.match(/<coordinates>([\s\S]*?)<\/coordinates>/) || [])[1] || "").trim();
      coord.split(/\s+/).forEach((tuple) => {
        const [lon, lat, ele] = tuple.split(",");
        if (lat && lon) points.push({ name, lat, lon, ele: ele || "" });
      });
      return "";
    });
    if (!points.length) throw new Error("No placemarks were found in this KML file.");
    return points;
  }

  function captionsToTxt(text) {
    return String(text || "")
      .replace(/\r\n/g, "\n")
      .replace(/^WEBVTT[^\n]*\n/, "")
      .split("\n")
      .filter((line) => line && !/^\d+$/.test(line) && !/-->/.test(line) && !/^NOTE\b/.test(line))
      .join("\n")
      .trim();
  }

  function srtToVtt(text) {
    const body = String(text || "").replace(/\r\n/g, "\n").replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, "$1.$2");
    return `WEBVTT\n\n${body.trim()}\n`;
  }

  function vttToSrt(text) {
    const lines = String(text || "").replace(/\r\n/g, "\n").replace(/^WEBVTT[^\n]*\n/, "").split("\n");
    const cues = [];
    let current = null;
    lines.forEach((line) => {
      if (/-->/.test(line)) {
        current = { time: line.replace(/(\d{2}:\d{2}:\d{2})\.(\d{3})/g, "$1,$2"), text: [] };
        cues.push(current);
      } else if (current && line.trim()) current.text.push(line);
      else if (!line.trim()) current = null;
    });
    return cues.map((cue, idx) => `${idx + 1}\n${cue.time}\n${cue.text.join("\n")}`).join("\n\n") + "\n";
  }

  function parseNdjson(text) {
    const rows = [];
    String(text || "").split(/\n/).forEach((line, idx) => {
      if (!line.trim()) return;
      try {
        rows.push(JSON.parse(line));
      } catch (error) {
        throw new Error(`Line ${idx + 1} is not valid JSON.`);
      }
    });
    if (!rows.length) throw new Error("This NDJSON file is empty.");
    return rows;
  }

  function parseToml(text) {
    const root = {};
    let current = root;
    String(text || "").replace(/\r\n/g, "\n").split("\n").forEach((raw, idx) => {
      const line = raw.replace(/#.*$/, "").trim();
      if (!line) return;
      const table = line.match(/^\[([^\]]+)\]$/);
      if (table) {
        current = root;
        table[1].split(".").forEach((part) => {
          const key = part.trim();
          if (!current[key] || typeof current[key] !== "object") current[key] = {};
          current = current[key];
        });
        return;
      }
      const pair = line.match(/^([A-Za-z0-9_.-]+)\s*=\s*(.+)$/);
      if (!pair) throw new Error(`Line ${idx + 1} is not valid TOML.`);
      current[pair[1]] = parseTomlValue(pair[2].trim());
    });
    return root;
  }

  function parseTomlValue(value) {
    if (value === "true") return true;
    if (value === "false") return false;
    if (/^-?\d+(\.\d+)?$/.test(value)) return Number(value);
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) return value.slice(1, -1);
    if (value.startsWith("[") && value.endsWith("]")) {
      const inner = value.slice(1, -1).trim();
      if (!inner) return [];
      return inner.split(",").map((part) => parseTomlValue(part.trim()));
    }
    throw new Error("This TOML value is not supported.");
  }

  function parseYaml(text) {
    const lines = String(text || "").replace(/\r\n/g, "\n").split("\n");
    let i = 0;
    function indentOf(line) {
      const match = line.match(/^ */);
      return match ? match[0].length : 0;
    }
    function parseBlock(minIndent) {
      const obj = {};
      let arr = null;
      while (i < lines.length) {
        const raw = lines[i];
        if (!raw.trim() || raw.trim().startsWith("#")) {
          i += 1;
          continue;
        }
        const indent = indentOf(raw);
        if (indent < minIndent) break;
        const line = raw.trim();
        if (line.startsWith("- ")) {
          if (!arr) arr = [];
          const rest = line.slice(2);
          i += 1;
          if (!rest) arr.push(parseBlock(indent + 1));
          else if (rest.includes(": ")) {
            const cut = rest.indexOf(": ");
            arr.push({ [rest.slice(0, cut)]: parseScalar(rest.slice(cut + 2)) });
          } else arr.push(parseScalar(rest));
          continue;
        }
        const cut = line.indexOf(":");
        if (cut < 0) throw new Error("This YAML file could not be read.");
        const key = line.slice(0, cut).trim();
        const rest = line.slice(cut + 1).trim();
        i += 1;
        obj[key] = rest ? parseScalar(rest) : parseBlock(indent + 1);
      }
      return arr || obj;
    }
    const value = parseBlock(0);
    if (value == null) throw new Error("This YAML file could not be read.");
    return value;
  }

  function parseScalar(value) {
    if (value === "true") return true;
    if (value === "false") return false;
    if (value === "null" || value === "~") return null;
    if (/^-?\d+(\.\d+)?$/.test(value)) return Number(value);
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) return value.slice(1, -1);
    return value;
  }

  function toYaml(value, indent) {
    const pad = "  ".repeat(indent || 0);
    if (Array.isArray(value)) {
      return value.map((item) => `${pad}- ${typeof item === "object" && item ? `\n${toYaml(item, (indent || 0) + 1)}` : stringifyScalar(item)}`).join("\n");
    }
    if (value && typeof value === "object") {
      return Object.keys(value).map((key) => {
        const item = value[key];
        if (item && typeof item === "object") return `${pad}${key}:\n${toYaml(item, (indent || 0) + 1)}`;
        return `${pad}${key}: ${stringifyScalar(item)}`;
      }).join("\n");
    }
    return `${pad}${stringifyScalar(value)}`;
  }

  function stringifyScalar(value) {
    if (value == null) return "null";
    if (typeof value === "string" && /[:#\n]/.test(value)) return JSON.stringify(value);
    return String(value);
  }

  function parseEmail(text) {
    const src = String(text || "").replace(/\r\n/g, "\n");
    const split = src.indexOf("\n\n");
    const headerText = split >= 0 ? src.slice(0, split) : src;
    let body = split >= 0 ? src.slice(split + 2) : "";
    const headers = [];
    unfoldIcs(headerText).split("\n").forEach((line) => {
      const cut = line.indexOf(":");
      if (cut > 0) headers.push([line.slice(0, cut), line.slice(cut + 1).trim()]);
    });
    body = body.replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<style[\s\S]*?<\/style>/gi, "");
    const attachments = [];
    const bound = headerText.match(/boundary="?([^";\n]+)"?/i);
    if (bound) {
      body.split(`--${bound[1]}`).forEach((part) => {
        const name = part.match(/filename="?([^";\n]+)"?/i);
        if (name) attachments.push(name[1]);
      });
      const plain = body.split(`--${bound[1]}`).find((part) => /content-type:\s*text\/plain/i.test(part));
      if (plain) body = plain.split(/\n\n/).slice(1).join("\n\n");
    }
    const lines = headers
      .filter((pair) => /^(from|to|cc|subject|date)$/i.test(pair[0]))
      .map((pair) => `${pair[0]}: ${pair[1]}`);
    if (attachments.length) lines.push(`Attachments: ${attachments.join(", ")}`);
    return `${lines.join("\n")}\n\n${body.trim()}`.trim();
  }

  function parseMbox(text) {
    const parts = String(text || "").split(/^From /m).filter((part) => part.trim());
    return parts.map((part, idx) => `Message ${idx + 1}\n${parseEmail(part.replace(/^[^\n]*\n/, ""))}`).join("\n\n");
  }

  function sqliteTables(buf) {
    const db = openSqlite(buf);
    return db.tables;
  }

  function sqliteRows(buf, table, cap) {
    const db = openSqlite(buf);
    const found = db.tables.find((item) => item.name === table) || db.tables[0];
    if (!found) throw new Error("This SQLite file has no tables.");
    const rows = readSqliteTable(db, found, cap || 2000);
    return { table: found.name, columns: found.columns, rows };
  }

  function openSqlite(buf) {
    if (ascii(buf, 0, 16) !== "SQLite format 3\u0000") throw new Error("This SQLite file could not be read.");
    let pageSize = u16be(buf, 16);
    if (pageSize === 1) pageSize = 65536;
    const reserved = buf[20];
    const usable = pageSize - reserved;
    function page(num) {
      const start = (num - 1) * pageSize;
      return buf.subarray(start, start + pageSize);
    }
    const master = readSqliteTable({ buf, page, pageSize, usable }, { root: 1, columns: ["type", "name", "tbl_name", "rootpage", "sql"] }, 500, true);
    const tables = [];
    master.forEach((row) => {
      if (row[0] !== "table" || !row[1] || String(row[1]).startsWith("sqlite_")) return;
      const sql = String(row[4] || "");
      const columns = [];
      const inner = (sql.match(/\(([\s\S]*)\)/) || [])[1] || "";
      inner.split(",").forEach((part) => {
        const name = part.trim().split(/\s+/)[0].replace(/["`\[\]]/g, "");
        if (name && !/^(constraint|primary|unique|check|foreign)$/i.test(name)) columns.push(name);
      });
      tables.push({ name: row[1], root: Number(row[3]), columns });
    });
    return { buf, page, pageSize, usable, tables };
  }

  function readSqliteTable(db, table, cap, raw) {
    const rows = [];
    function walk(pageNo) {
      if (rows.length >= cap) return;
      const page = db.page(pageNo);
      const hdr = pageNo === 1 ? 100 : 0;
      const type = page[hdr];
      const cells = (page[hdr + 3] << 8) | page[hdr + 4];
      const ptr = hdr + (type === 0x05 || type === 0x02 ? 12 : 8);
      if (type === 0x05) {
        for (let i = 0; i < cells; i += 1) {
          const off = (page[ptr + i * 2] << 8) | page[ptr + i * 2 + 1];
          walk(u32be(page, off));
        }
        walk(u32be(page, hdr + 8));
        return;
      }
      if (type !== 0x0d) return;
      for (let i = 0; i < cells && rows.length < cap; i += 1) {
        const off = (page[ptr + i * 2] << 8) | page[ptr + i * 2 + 1];
        const payload = sqlitePayload(db, page, off);
        rows.push(raw ? payload : payload);
      }
    }
    walk(table.root);
    return rows;
  }

  function sqlitePayload(db, page, offset) {
    let p = offset;
    const payloadSize = sqliteVarint(page, p);
    p += payloadSize.size;
    sqliteVarint(page, p); // rowid
    p += sqliteVarint(page, p).size;
    let payload = page.subarray(p, p + payloadSize.value);
    if (payload.length < payloadSize.value) payload = page.subarray(p);
    return decodeSqliteRecord(payload);
  }

  function sqliteVarint(buf, offset) {
    let value = 0;
    for (let i = 0; i < 9; i += 1) {
      const c = buf[offset + i] || 0;
      if (i === 8) {
        value = value * 256 + c;
        return { value, size: 9 };
      }
      value = (value << 7) | (c & 127);
      if ((c & 128) === 0) return { value, size: i + 1 };
    }
    return { value, size: 1 };
  }

  function decodeSqliteRecord(payload) {
    const headerSize = sqliteVarint(payload, 0);
    let p = headerSize.size;
    const types = [];
    while (p < headerSize.value) {
      const item = sqliteVarint(payload, p);
      types.push(item.value);
      p += item.size;
    }
    let body = headerSize.value;
    return types.map((type) => {
      if (type === 0) return null;
      if (type === 1) {
        const v = payload[body] << 24 >> 24;
        body += 1;
        return v;
      }
      if (type === 2) {
        const v = (payload[body] << 8) | payload[body + 1];
        body += 2;
        return v;
      }
      if (type === 3) {
        const v = (payload[body] << 16) | (payload[body + 1] << 8) | payload[body + 2];
        body += 3;
        return v;
      }
      if (type === 4) {
        const v = i32be(payload, body);
        body += 4;
        return v;
      }
      if (type === 5) {
        body += 6;
        return "";
      }
      if (type === 6) {
        const copy = payload.subarray(body, body + 8);
        body += 8;
        return new DataView(copy.buffer, copy.byteOffset, 8).getFloat64(0, false);
      }
      if (type === 7) {
        body += 8;
        return "";
      }
      if (type === 8) return 0;
      if (type === 9) return 1;
      if (type >= 12) {
        const len = Math.floor((type - 12) / 2);
        const slice = payload.subarray(body, body + len);
        body += len;
        return type % 2 ? decodeUtf8(slice) : "";
      }
      return "";
    });
  }

  function fb2Text(text) {
    const clean = String(text || "").replace(/<binary\b[\s\S]*?<\/binary>/gi, "");
    return xmlDecode(clean.replace(/<\/p>/g, "\n").replace(/<[^>]+>/g, "")).replace(/\n{3,}/g, "\n\n").trim();
  }

  function epubText(files) {
    const names = Object.keys(files).filter((name) => /\.(xhtml|html|htm)$/i.test(name)).sort();
    return names.map((name) => decodeUtf8(files[name])).join("\n\n");
  }

  function findPreview(files) {
    const names = Object.keys(files);
    const hit = names.find((name) => /(^|\/)preview(-micro)?\.(jpg|jpeg|png)$/i.test(name))
      || names.find((name) => /\.(jpg|jpeg|png)$/i.test(name));
    return hit ? { name: hit, data: files[hit] } : null;
  }

  window.PieFormats = {
    decodeQoi,
    decodeTga,
    decodeNetpbm,
    decodeIcns,
    decodeDds,
    decodePsd,
    largestJpeg,
    decodeAiff,
    readCfb,
    extractDoc,
    extractXls,
    extractPpt,
    odsRows,
    odpText,
    parseTar,
    looksTar,
    parse3mf,
    parsePly,
    parseGlb,
    parseGltfJson,
    parseIcs,
    parseVcf,
    parseGpx,
    parseKml,
    captionsToTxt,
    srtToVtt,
    vttToSrt,
    parseNdjson,
    parseToml,
    parseYaml,
    toYaml,
    parseEmail,
    parseMbox,
    sqliteTables,
    sqliteRows,
    fb2Text,
    epubText,
    findPreview,
    canvasFromRgba,
    checkSize,
  };
})();
