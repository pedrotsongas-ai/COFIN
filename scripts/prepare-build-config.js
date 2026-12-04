/* eslint-disable no-console */
const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

const ROOT_DIR = path.resolve(__dirname, '..');
const ENV_PATH = path.join(ROOT_DIR, '.env');
const OUT_PATH = path.join(ROOT_DIR, 'supabase.build.json');

if (fs.existsSync(ENV_PATH)) {
  dotenv.config({ path: ENV_PATH, override: false });
}

const url = String(process.env.SUPABASE_URL || '').trim();
const anonKey = String(process.env.SUPABASE_ANON_KEY || '').trim();

const faltando = [];
if (!url) faltando.push('SUPABASE_URL');
if (!anonKey) faltando.push('SUPABASE_ANON_KEY');

if (faltando.length > 0) {
  console.error(`[prepare-build-config] Erro: variáveis ausentes: ${faltando.join(', ')}.`);
  console.error('Preencha SUPABASE_URL e SUPABASE_ANON_KEY no arquivo .env na raiz do projeto (ou nas variáveis de ambiente) antes de executar o build.');
  process.exit(1);
}

if (!/^https:\/\/.+/i.test(url)) {
  console.error('[prepare-build-config] Erro: SUPABASE_URL deve começar com https://.');
  process.exit(1);
}

const payload = { url, anonKey };
fs.writeFileSync(OUT_PATH, JSON.stringify(payload, null, 2) + '\n', 'utf8');

let hostSegura = url;
try {
  hostSegura = new URL(url).host;
} catch (e) {}

console.log(`[prepare-build-config] supabase.build.json gerado com sucesso (host: ${hostSegura}).`);
console.log('[prepare-build-config] Aviso: este arquivo está listado no .gitignore e não deve ser commitado no Git.');
