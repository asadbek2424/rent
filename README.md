# Avto to'lov

Ko'p do'konli Telegram xizmati: mijoz kartaga pul o'tkazadi → @CardXabarBot yoki @HUMOcardbot kirim xabarini yuboradi → do'kon ulagan Telegram akkaunt (userbot) xabarni o'qiydi → buyurtma admin aralashuvisiz tasdiqlanadi. Shubhali holatda tasdiqlanmaydi — adminga tugmali xabar boradi.

## Tarkib

```
server/   Node.js + TypeScript
  src/core.ts       moslashtirish qoidalari, noyob summa, atomar tasdiq, obuna
  src/parser.ts     CardXabar / HUMOcard xabarlarini o'qish
  src/userbots.ts   GramJS: akkaunt ulash (telefon → kod → 2FA) va kirim xabarlarini tinglash
  src/bot.ts        grammY: /start havola, admin tugmalari, /bind, forward zaxira yo'li
  src/api.ts        Fastify: Mini App API (Telegram initData bilan himoyalangan)
  src/notify.ts     do'kon adminlari va mijozga xabarlar (do'kon boti orqali ham)
  test/             vitest: 43 test
web/      React + TypeScript + Vite — Telegram Mini App
  pages/Onboarding  do'kon ochish, shartlar
  pages/Home        holat, sozlash qadamlari, to'lov havolasi
  pages/Connect     akkauntni ulash
  pages/Payments    hisoblar, bank xabarlari, qo'lda qabul/rad
  pages/Settings    kartalar, avto-tasdiq, do'kon boti, adminlar, sir, regex
  pages/Subscribe   oylik obuna (o'zi ham avto-tasdiq bilan)
  pages/Admin       platforma egasi paneli
  pages/Pay         mijozning to'lov sahifasi (summa, karta, taymer)
```

## Ishga tushirish

1. **Bot:** @BotFather → yangi bot → token. `/setdomain` emas, `Bot Settings → Configure Mini App` da `WEBAPP_URL` ni yoqing.
2. **API_ID / API_HASH:** https://my.telegram.org → API development tools.
3. `.env.example` ni `.env` ga nusxalang va to'ldiring (`ENCRYPTION_KEY` buyrug'i faylning ichida).
4. O'rnatish va yig'ish:
   ```bash
   npm run install:all
   npm run build
   npm test
   npm start
   ```
   Yoki Docker: `docker build -t avto-tolov . && docker run -d --env-file .env -v avto-data:/data -p 8080:8080 avto-tolov`
5. `WEBAPP_URL` HTTPS bo'lishi shart (Telegram talabi). Serverni nginx/Caddy ortiga qo'ying yoki sinov uchun `cloudflared tunnel --url http://localhost:8080`.
6. **Obuna:** botni ochib, Mini App'da o'zingizga do'kon oching, kartangizni va akkauntingizni ulang. Do'kon kodini `.env` dagi `PLATFORM_SHOP_CODE` ga yozib, qayta ishga tushiring — obuna to'lovlari shu do'kon orqali avtomatik tasdiqlanadi.

Ishlab chiqishda: `npm run dev:server` va `npm run dev:web` (Vite `/api` ni 8080 ga yo'naltiradi). Mini App faqat Telegram ichida ochilganda `initData` bo'ladi.

## Do'kon qanday ulanadi

1. Botda «Panelni ochish» → do'kon nomi → shartlarni qabul qilish (7 kun bepul).
2. Sozlamalar → karta raqami (16 xona, Luhn tekshiruvi).
3. Asosiy → «Akkauntni ulash» → telefon → Telegram kodi → (2FA parol). Tizim akkauntda @CardXabarBot yoki @HUMOcardbot chatini topmasa, ulamaydi.
4. Ixtiyoriy: do'kon boti tokeni — mijozga tasdiq do'konning o'z boti nomidan boradi. Avto to'lov bu botning yangilanishlarini o'qimaydi.
5. Ixtiyoriy: guruhga `/bind` — bildirishnomalar guruhga keladi.

## To'lov havolasi

`https://t.me/<BOT_USERNAME>?start=p_<kod>_<summa>_<ref>_<imzo>`

`imzo = HMAC-SHA256(sir, "kod:summa:ref")` ning birinchi 12 hex belgisi. Sir va tayyor kod namunasi — Sozlamalar → «Avtomatik havola». Qo'lda: Mini App'da yoki botda `/link 50000 ORD-1042`.

## Xavfsizlik

- Sessiyalar va bot tokenlar AES-256-GCM bilan shifrlanadi (`ENCRYPTION_KEY`), 2FA paroli saqlanmaydi.
- Userbot faqat bank botlarining **kiruvchi** shaxsiy xabarlarini o'qiydi; yuboruvchi ID ikki marta tekshiriladi; hech narsa yubormaydi.
- `payment_notices.source_key` UNIQUE → bir xabar ikki marta ishlanmaydi. Ochiq hisoblar summasi partial UNIQUE indeks bilan himoyalangan.
- Tasdiq `UPDATE ... WHERE status='unpaid'` — parallel xabarlar yoki ikki admin bitta hisobni ikki marta tasdiqlay olmaydi.
- Har bir API so'rovi Telegram `initData` imzosi bilan tekshiriladi; har bir do'kon faqat o'z ma'lumotini ko'radi.
- Telegram userbotlarni cheklashi mumkin — do'konlarga alohida akkaunt ulashni tavsiya qiling.

## Haqiqiy ishlatishda

- **O'tkazib yuborilgan to'lovlar.** Server qayta ishga tushganda har bir do'kon akkauntidan bank botlarining oxirgi 24 soatdagi xabarlari qayta o'qiladi. Takroriylar hisobga olinmaydi; bank xabari o'zidan keyin yaratilgan buyurtmani to'lay olmaydi.
- **Zaxira nusxa.** Har kuni baza yonidagi `backups/` papkasiga (`/data/backups/`) nusxa olinadi, oxirgi 7 tasi saqlanadi.
- **Mijozga xabar.** Hisob muddati tugasa, mijozga «vaqt tugadi, to'lagan bo'lsangiz do'kon tekshiradi» xabari boradi.
- **Platforma egasiga xabar.** Har yangi do'kon ochilganda `SUPER_ADMIN_IDS` ga xabar keladi.
- **Health check.** `GET /health` — Railway'da Settings → Deploy → Healthcheck Path: `/health`.
- **Qayta deploy.** Eski nusxa hali ishlayotgan bo'lsa bot 10 soniyadan keyin o'zi qayta ulanadi.
- **Kod cheklovi.** Bitta foydalanuvchi soatiga 5 martadan ko'p kod so'ray olmaydi; Telegram xatolari (FLOOD_WAIT, noto'g'ri kod) o'zbekcha ko'rsatiladi.
- **Panel jonli.** Bosh sahifa, To'lovlar va Tarix 15–20 soniyada o'zi yangilanadi.

## Ochiq savollar

- HUMOcard kirim xabarining haqiqiy namunasi kerak: `server/test/parser.test.ts` dagi `HUMO` namunasi taxminiy. Haqiqiy xabarni (karta raqamini yashirib) qo'shib, testni yangilang.
- Ko'p do'kon bo'lsa SQLite o'rniga PostgreSQL'ga o'tish (sxema `server/src/db.ts` da).
