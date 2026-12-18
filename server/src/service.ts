/** Bot va Mini App uchun umumiy amallar (Telegram'ga bog'liq emas). */
import { settings } from "./config.js";
import { Core, TooManyInvoices } from "./core.js";
import type { Card, Invoice, Shop } from "./db.js";
import { newRef, parseStartParam, verifyLink } from "./links.js";

export type PayResult =
  | { kind: "ok"; shop: Shop; invoice: Invoice; card: Card }
  | { kind: "paid"; shop: Shop; invoice: Invoice }
  | { kind: "error"; message: string };

/** Mijoz to'lov havolasini ochdi: imzo, obuna, mavjud hisob, yangi noyob summa. */
export function openPayLink(core: Core, param: string, customer: { id: number; name: string }): PayResult {
  const link = parseStartParam(param);
  if (!link) return { kind: "error", message: "Havola noto'g'ri." };
  const shop = core.getShopByCode(link.code);
  if (!shop || !verifyLink(shop.link_secret, link)) return { kind: "error", message: "Havola noto'g'ri yoki eskirgan." };
  const s = settings();
  if (link.amount < s.minAmount || link.amount > s.maxAmount) return { kind: "error", message: "Summa chegaradan tashqarida." };
  if (!core.shopActive(shop)) return { kind: "error", message: "Do'kon vaqtincha to'lov qabul qilmayapti." };
  const card = core.cards(shop.id)[0];
  if (!card || !shop.userbot_ok) return { kind: "error", message: "Do'kon to'lovni hali sozlamagan." };

  const paid = core.findPaidByRef(shop.id, link.ref);
  if (paid) return { kind: "paid", shop, invoice: paid };

  const open = core.findOpenByRef(shop.id, link.ref, link.amount);
  if (open) return { kind: "ok", shop, invoice: open, card };

  try {
    const invoice = core.createInvoice({
      shopId: shop.id, base: link.amount, ref: link.ref,
      customerTgId: customer.id, customerName: customer.name,
    });
    return { kind: "ok", shop, invoice, card };
  } catch (e) {
    if (e instanceof TooManyInvoices) return { kind: "error", message: "Hozir navbat ko'p, 1 daqiqadan keyin qayta urinib ko'ring." };
    throw e;
  }
}

/** Obuna hisobi - platforma do'koni kartasiga */
export function createSubscriptionInvoice(core: Core, payer: Shop, months: number) {
  const s = settings();
  if (![1, 3, 6, 12].includes(months)) throw new Error("Oylar: 1, 3, 6 yoki 12");
  const platform = core.getShopByCode(s.platformShopCode);
  const card = platform && core.cards(platform.id)[0];
  if (!platform || !card || !platform.userbot_ok) throw new Error("Obuna to'lovi hozircha sozlanmagan");
  const invoice = core.createInvoice({
    shopId: platform.id, base: s.subPriceUzs * months, ref: `SUB-${payer.code}-${newRef().slice(0, 4)}`,
    kind: "sub", payerShopId: payer.id, subMonths: months,
    customerTgId: payer.owner_tg_id, customerName: payer.title,
  });
  return { invoice, card, platform };
}
