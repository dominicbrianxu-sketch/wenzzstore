// RAHASIA. Repository wajib PRIVATE. Variabel di Cloudflare (bila diisi) lebih diutamakan.
const TOKEN = '9221209336:AAFtMd8fDJ0EAEjf2xPS2fALfI0UCLuWF8A';
const WEBHOOK_SECRET = '50b9ee9740b9301c453d913d2c4a8134eec46949d12636cef6a096b6361e9942';
const OWNER_ID = '5837001530'; // isi ID Telegram owner, mis. '123456789'

export const botConfig = env => ({
  token: env.TELEGRAM_BOT_TOKEN || TOKEN,
  secret: env.TELEGRAM_WEBHOOK_SECRET || WEBHOOK_SECRET,
  owner: String(env.TELEGRAM_ADMIN_ID || OWNER_ID)
});
