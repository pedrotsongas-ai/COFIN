/**
 * Gera assets/icon.png (512x512) e assets/icon.ico (16, 24, 32, 48, 64, 128, 256)
 * a partir de assets/icon-squircle.svg usando o motor vetorial do Electron/Chromium
 * e empacotamento ICO padrão (DIB 32-bit BGRA para <=128px + PNG para 256px).
 *
 * Uso: node scripts/generate-icons.js
 */

const path = require('path');
const fs = require('fs');
const { spawnSync } = require('child_process');

const ROOT_DIR = path.resolve(__dirname, '..');
const ASSETS_DIR = path.join(ROOT_DIR, 'assets');
const SVG_PATH = path.join(ASSETS_DIR, 'icon-squircle.svg');
const PNG_OUT = path.join(ASSETS_DIR, 'icon.png');
const ICO_OUT = path.join(ASSETS_DIR, 'icon.ico');
const ICO_SIZES = [16, 24, 32, 48, 64, 128, 256];

// Quando invocado via `node scripts/generate-icons.js` (ou com ELECTRON_RUN_AS_NODE herdado),
// relança automaticamente no runtime gráfico do Electron local
if (!process.versions.electron || process.env.ELECTRON_RUN_AS_NODE) {
  const electronBinary = require('electron');
  const childEnv = { ...process.env };
  delete childEnv.ELECTRON_RUN_AS_NODE;
  const res = spawnSync(electronBinary, [__filename, ...process.argv.slice(2)], {
    cwd: ROOT_DIR,
    env: childEnv,
    stdio: 'inherit'
  });
  if (res.error) {
    console.error('[generate-icons] Falha ao iniciar Electron:', res.error.message);
    process.exit(1);
  }
  process.exit(res.status === null ? 1 : res.status);
}

const { app, BrowserWindow, nativeImage } = require('electron');

function buildDib32Entry(size, rgbaBuffer) {
  const headerSize = 40;
  const xorSize = size * size * 4;
  const andRowBytes = Math.ceil(size / 32) * 4;
  const andSize = andRowBytes * size;
  const out = Buffer.alloc(headerSize + xorSize + andSize);

  // BITMAPINFOHEADER
  out.writeUInt32LE(headerSize, 0);
  out.writeInt32LE(size, 4);
  out.writeInt32LE(size * 2, 8); // altura dobrada (XOR + AND)
  out.writeUInt16LE(1, 12);      // biPlanes
  out.writeUInt16LE(32, 14);     // biBitCount (BGRA)
  out.writeUInt32LE(0, 16);      // biCompression (BI_RGB)
  out.writeUInt32LE(xorSize + andSize, 20);

  // XOR bitmap (bottom-up, BGRA)
  let dst = headerSize;
  for (let y = size - 1; y >= 0; y--) {
    for (let x = 0; x < size; x++) {
      const src = (y * size + x) * 4;
      out[dst++] = rgbaBuffer[src + 2]; // B
      out[dst++] = rgbaBuffer[src + 1]; // G
      out[dst++] = rgbaBuffer[src];     // R
      out[dst++] = rgbaBuffer[src + 3]; // A
    }
  }

  // AND mask (bottom-up, 1 bit por pixel, 1 = transparente)
  const andOffset = headerSize + xorSize;
  for (let y = size - 1; y >= 0; y--) {
    const rowStart = andOffset + (size - 1 - y) * andRowBytes;
    for (let x = 0; x < size; x++) {
      const alpha = rgbaBuffer[(y * size + x) * 4 + 3];
      if (alpha === 0) {
        out[rowStart + (x >> 3)] |= (0x80 >> (x & 7));
      }
    }
  }

  return out;
}

function packIco(entries) {
  const count = entries.length;
  const header = Buffer.alloc(6 + count * 16);
  header.writeUInt16LE(0, 0);     // Reserved
  header.writeUInt16LE(1, 2);     // Type = ICO
  header.writeUInt16LE(count, 4); // Image count

  let offset = header.length;
  const chunks = [header];

  entries.forEach((entry, index) => {
    const pos = 6 + index * 16;
    header.writeUInt8(entry.size >= 256 ? 0 : entry.size, pos);
    header.writeUInt8(entry.size >= 256 ? 0 : entry.size, pos + 1);
    header.writeUInt8(0, pos + 2); // ColorCount
    header.writeUInt8(0, pos + 3); // Reserved
    header.writeUInt16LE(1, pos + 4);  // Planes
    header.writeUInt16LE(32, pos + 6); // BitCount
    header.writeUInt32LE(entry.buffer.length, pos + 8);
    header.writeUInt32LE(offset, pos + 12);
    offset += entry.buffer.length;
    chunks.push(entry.buffer);
  });

  return Buffer.concat(chunks);
}

app.disableHardwareAcceleration();

app.whenReady().then(async () => {
  try {
    if (!fs.existsSync(SVG_PATH)) {
      throw new Error(`Arquivo SVG mestre não encontrado: ${SVG_PATH}`);
    }
    fs.mkdirSync(ASSETS_DIR, { recursive: true });

    const svgText = fs.readFileSync(SVG_PATH, 'utf8');
    const svgBase64 = Buffer.from(svgText, 'utf8').toString('base64');

    const win = new BrowserWindow({
      show: false,
      width: 512,
      height: 512,
      webPreferences: {
        offscreen: true,
        nodeIntegration: false,
        contextIsolation: true
      }
    });

    await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent('<!doctype html><html><body></body></html>'));

    const rendered = await win.webContents.executeJavaScript(`
      (async () => {
        const img = new Image();
        img.src = 'data:image/svg+xml;base64,${svgBase64}';
        await new Promise((resolve, reject) => {
          img.onload = resolve;
          img.onerror = () => reject(new Error('Falha ao decodificar icon-squircle.svg'));
        });

        function renderSize(size, wantRgba) {
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          ctx.clearRect(0, 0, size, size);
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, 0, 0, size, size);

          if (!wantRgba) {
            return { png: canvas.toDataURL('image/png').replace(/^data:image\\/png;base64,/, '') };
          }
          const data = ctx.getImageData(0, 0, size, size).data;
          let binary = '';
          const chunk = 0x8000;
          for (let i = 0; i < data.length; i += chunk) {
            binary += String.fromCharCode.apply(null, data.subarray(i, i + chunk));
          }
          return { rgba: btoa(binary) };
        }

        const out512 = renderSize(512, false);
        const sizes = ${JSON.stringify(ICO_SIZES)};
        const layers = {};
        for (const s of sizes) {
          layers[s] = renderSize(s, s < 256);
        }
        return { png512: out512.png, layers };
      })();
    `);

    win.destroy();

    const png512Buf = Buffer.from(rendered.png512, 'base64');
    fs.writeFileSync(PNG_OUT, png512Buf);

    const icoEntries = ICO_SIZES.map((size) => {
      const layer = rendered.layers[size];
      if (size >= 256) {
        return { size, buffer: Buffer.from(layer.png, 'base64') };
      }
      const rgbaBuf = Buffer.from(layer.rgba, 'base64');
      return { size, buffer: buildDib32Entry(size, rgbaBuf) };
    });

    const icoBuf = packIco(icoEntries);
    fs.writeFileSync(ICO_OUT, icoBuf);

    const pngCheck = nativeImage.createFromPath(PNG_OUT);
    const icoCheck = nativeImage.createFromPath(ICO_OUT);
    if (pngCheck.isEmpty() || icoCheck.isEmpty()) {
      throw new Error('Falha na validação nativeImage dos ícones gerados.');
    }

    const pngDims = pngCheck.getSize();
    console.log(`[generate-icons] OK: assets/icon.png (${pngDims.width}x${pngDims.height}, ${png512Buf.length} bytes)`);
    console.log(`[generate-icons] OK: assets/icon.ico (${ICO_SIZES.join(', ')} px, ${icoBuf.length} bytes)`);
    app.exit(0);
  } catch (err) {
    console.error('[generate-icons] Erro:', err && err.stack ? err.stack : err);
    app.exit(1);
  }
});
