/* eslint-disable no-console */
const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

const ROOT_DIR = path.resolve(__dirname, '..');
const ENV_PATH = path.join(ROOT_DIR, '.env');
const OUT_PATH = path.join(ROOT_DIR, 'supabase.build.json');

let url = String(process.env.SUPABASE_URL || '').trim();
let anonKey = String(process.env.SUPABASE_ANON_KEY || '').trim();
let origem = (url && anonKey) ? 'process.env' : null;

if ((!url || !anonKey) && fs.existsSync(ENV_PATH)) {
  const envParsed = dotenv.parse(fs.readFileSync(ENV_PATH, 'utf8'));
  const usouEnvLocal = (!url && envParsed.SUPABASE_URL) || (!anonKey && envParsed.SUPABASE_ANON_KEY);
  if (!url) url = String(envParsed.SUPABASE_URL || '').trim();
  if (!anonKey) anonKey = String(envParsed.SUPABASE_ANON_KEY || '').trim();
  if (usouEnvLocal) {
    origem = origem ? 'process.env+.env' : '.env';
  }
}

const faltando = [];
if (!url) faltando.push('SUPABASE_URL');
if (!anonKey) faltando.push('SUPABASE_ANON_KEY');

if (faltando.length > 0) {
  console.error(`[prepare-build-config] Erro: variáveis ausentes ou vazias: ${faltando.join(', ')}.`);
  console.error('Defina SUPABASE_URL e SUPABASE_ANON_KEY nas variáveis de ambiente (ex: Repository Secrets do GitHub Actions) ou no arquivo .env na raiz do projeto antes do build.');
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

console.log(`[prepare-build-config] supabase.build.json gerado com sucesso (origem: ${origem || 'process.env'}, host: ${hostSegura}).`);
console.log('[prepare-build-config] Aviso: este arquivo está listado no .gitignore e não deve ser commitado no Git.');
