// Telegram bot on Cloudflare Workers (webhook). Secrets: BOT_TOKEN, OWNER_ID, GROUP_ID, WEBHOOK_SECRET. KV binding: STATE.
const CASH_NUMBER = "01028998975";
const SUPPORT = "@Mahmoud555663";

const PLANS = {
  solo: { label: "فردي", limit: 1, extra: null },
  duo: {
    label: "إنت وصاحبك مع بعض",
    limit: 2,
    extra:
      "وابعته لصاحبك فقط، متبعتوش لحد تاني، " +
      "لأن اللينك محدود ومش هيقبل أكتر من ضغطتين: ضغطتك إنت وضغطة صاحبك.",
  },
};

const WELCOME =
  "أهلاً 👋\n\n" +
  "لو البوت اتأخر في الرد متقلقش، دي مشكلة في النت عند سيرفر البوت، " +
  "وهيرد أول ما يتوفر نت.\n" +
  `ولو عندك أي مشكلة ابعت للدعم: ${SUPPORT}`;

const CONTENT =
  "• شرح مستمر طول الترم\n" +
  "• هتاخد امتحان على كل جزئية\n" +
  "• الشرح كامل، مش هتستنى حاجة تنزل\n" +
  "• هتاخد ملخصات بشكل مرتب مع هينتات هتخليك متنساش\n" +
  "• مش هنسيب تفصيلة إن شاء الله";

const SUBJECTS = {
  nesa: { label: "النسا", groups: ["GROUP_ID"] },
  kids: { label: "الأطفال", groups: ["GROUP_ID_KIDS"] },
  both: { label: "النسا + الأطفال (وفر 15%)", groups: ["GROUP_ID", "GROUP_ID_KIDS"] },
};
const CHOOSE_SUBJECT = "هتختار أنهي مادة؟";
const MORE_OFFERS = "ولو حبيت تشترك في أي عرض من العروض التانية اكتب /start";
const PRICES = {
  nesa: "فردي 65ج\nإنت وصاحبك مع بعض 100ج",
  kids: "فردي 65ج\nإنت وصاحبك مع بعض 100ج",
  both: "فردي 110ج\nإنت وصاحبك مع بعض 200ج",
};
const groupsOf = (env, key) => SUBJECTS[key].groups.map((k) => Number(env[k]));
const subjectLabel = (env, key) => (SUBJECTS[key] ? SUBJECTS[key].label : "مش محدد");
const pricesFor = (key) => (PRICES[key] ? PRICES[key] : PRICES.nesa);
const CHOOSE_PLAN = "هتختار أنهي عرض؟";
const PAY_TEXT = `رقم الكاش:  ${CASH_NUMBER}\n\nحوّل وابعت اسكرين التحويل`;
const REVIEW_TEXT =
  "هيتم مراجعة العملية، وأول ما نتأكد هنبعتلك لينك الجروب\n" +
  "عادةً القبول بيتم ما بين 5 عصراً حتى 12 ليلاً بعد مراجعة التحويلات";
const REJECT_TEXT = `الاسكرين فيها مشكلة، اتأكد من التحويل أو كلّم الدعم: ${SUPPORT}`;
const WARNING =
  "📌خلي بالك، اللينك محدود على حسب العرض اللي اخترته، " +
  "متشاركهوش مع حد عشان متستهلكش العدد / تم التحذير وإنت حر📌";

async function tg(env, method, params) {
  const r = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(params),
  });
  return r.json();
}

const kb = (rows) => ({ inline_keyboard: rows });
const btn = (text, data) => ({ text, callback_data: data });

async function handleStart(env, msg) {
  await env.STATE.delete(`plan:${msg.from.id}`);
  await env.STATE.delete(`subject:${msg.from.id}`);
  await tg(env, "sendMessage", {
    chat_id: msg.chat.id,
    text: CHOOSE_SUBJECT,
    reply_markup: kb(Object.entries(SUBJECTS).map(([k, s]) => [btn(s.label, `subject:${k}`)])),
  });
}

async function userFlow(env, q) {
  await tg(env, "answerCallbackQuery", { callback_query_id: q.id });
  const data = q.data || "";
  const chat_id = q.message.chat.id;
  if (data.startsWith("subject:")) {
    const key = data.split(":")[1];
    if (!SUBJECTS[key]) return;
    await env.STATE.put(`subject:${q.from.id}`, key, { expirationTtl: 86400 * 7 });
    await tg(env, "sendMessage", {
      chat_id,
      text: WELCOME,
      reply_markup: kb([[btn("يلا بينا؟", "go")]]),
    });
  } else if (data === "go") {
    await tg(env, "sendMessage", { chat_id, text: CONTENT, reply_markup: kb([[btn("تفاصيل الاشتراك", "details")]]) });
  } else if (data === "details") {
    const subjectKey = await env.STATE.get(`subject:${q.from.id}`);
    await tg(env, "sendMessage", { chat_id, text: pricesFor(subjectKey), reply_markup: kb([[btn("تمام", "ok")]]) });
  } else if (data === "ok") {
    await tg(env, "sendMessage", {
      chat_id,
      text: CHOOSE_PLAN,
      reply_markup: kb(Object.entries(PLANS).map(([k, p]) => [btn(p.label, `plan:${k}`)])),
    });
  } else if (data.startsWith("plan:")) {
    const key = data.split(":")[1];
    if (!PLANS[key]) return;
    await env.STATE.put(`plan:${q.from.id}`, key, { expirationTtl: 86400 * 7 });
    await tg(env, "sendMessage", { chat_id, text: PAY_TEXT });
  }
}

async function receiveScreenshot(env, msg) {
  const planKey = await env.STATE.get(`plan:${msg.from.id}`);
  const subjectKey = await env.STATE.get(`subject:${msg.from.id}`);
  if (!planKey || !PLANS[planKey]) {
    await tg(env, "sendMessage", { chat_id: msg.chat.id, text: "اضغط /start وابدأ من الأول واختار العرض 🙏" });
    return;
  }
  const user = msg.from;
  const plan = PLANS[planKey];
  const fullName = [user.first_name, user.last_name].filter(Boolean).join(" ");
  const caption =
    "طلب دفع جديد 💰\n" +
    `الاسم: ${fullName}\n` +
    `اليوزر: @${user.username ? user.username : "لا يوجد"}\n` +
    `الأيدي: ${user.id}\n` +
    `العرض: ${plan.label}\n` +
    `المادة: ${subjectLabel(env, subjectKey)}`;
  const reply_markup = kb([[btn("✅ قبول", `acc:${user.id}:${planKey}`), btn("❌ رفض", `rej:${user.id}:${planKey}`)]]);
  if (msg.photo) {
    await tg(env, "sendPhoto", { chat_id: Number(env.OWNER_ID), photo: msg.photo[msg.photo.length - 1].file_id, caption, reply_markup });
  } else {
    await tg(env, "sendDocument", { chat_id: Number(env.OWNER_ID), document: msg.document.file_id, caption, reply_markup });
  }
  await tg(env, "sendMessage", { chat_id: msg.chat.id, text: REVIEW_TEXT });
}

async function ownerDecision(env, q) {
  if (q.from.id !== Number(env.OWNER_ID)) {
    await tg(env, "answerCallbackQuery", { callback_query_id: q.id, text: "مش مسموحلك", show_alert: true });
    return;
  }
  const [action, uidStr, planKey] = q.data.split(":");
  const uid = Number(uidStr);
  const plan = PLANS[planKey];
  const oldCaption = q.message.caption || "";
  const edit = (suffix) =>
    tg(env, "editMessageCaption", {
      chat_id: q.message.chat.id,
      message_id: q.message.message_id,
      caption: oldCaption + suffix,
    });

  if (action === "rej") {
    await tg(env, "sendMessage", { chat_id: uid, text: REJECT_TEXT + "\n\n" + MORE_OFFERS });
    await tg(env, "answerCallbackQuery", { callback_query_id: q.id, text: "تم الرفض" });
    await edit("\n\n❌ تم الرفض");
    return;
  }

  const subjectKey = await env.STATE.get(`subject:${uid}`);
  if (!subjectKey || !SUBJECTS[subjectKey]) {
    await tg(env, "answerCallbackQuery", {
      callback_query_id: q.id,
      text: "المستخدم مختارش المادة، اطلب منه /start تاني واختار المادة",
      show_alert: true,
    });
    return;
  }
  const links = [];
  for (const groupId of groupsOf(env, subjectKey)) {
    const link = await tg(env, "createChatInviteLink", {
      chat_id: groupId,
      member_limit: plan.limit,
      name: `u${uid}-${subjectKey}-${planKey}`,
    });
    if (!link.ok) {
      await tg(env, "answerCallbackQuery", {
        callback_query_id: q.id,
        text: "فشل إنشاء اللينك. اتأكد إن البوت أدمن في الجروب وعنده صلاحية دعوة المستخدمين.",
        show_alert: true,
      });
      return;
    }
    links.push(link.result.invite_link);
  }
  let text = `تم قبولك يا بطل 🎉\n\n${links.join("\n\n")}\n\n${WARNING}`;
  if (plan.extra) text += `\n\n${plan.extra}`;
  text += `\n\n${MORE_OFFERS}`;
  const sent = await tg(env, "sendMessage", { chat_id: uid, text });
  if (!sent.ok) {
    await tg(env, "answerCallbackQuery", { callback_query_id: q.id, text: "مقدرتش أبعتله (يمكن عامل بلوك للبوت)", show_alert: true });
    return;
  }
  await env.STATE.delete(`plan:${uid}`);
  await env.STATE.delete(`subject:${uid}`);
  await tg(env, "answerCallbackQuery", { callback_query_id: q.id, text: "تم القبول" });
  await edit("\n\n✅ تم القبول وإرسال اللينك");
}

async function handleUpdate(env, u) {
  if (u.callback_query) {
    const d = u.callback_query.data || "";
    if (/^(acc|rej):/.test(d)) return ownerDecision(env, u.callback_query);
    return userFlow(env, u.callback_query);
  }
  const m = u.message;
  if (!m) return;
  if (m.text && /^\/start(@\w+)?(\s|$)/.test(m.text)) return handleStart(env, m);
  const isImgDoc = m.document && (m.document.mime_type || "").startsWith("image/");
  if (m.photo || isImgDoc) return receiveScreenshot(env, m);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === "/setup") {
      if (url.searchParams.get("key") !== env.WEBHOOK_SECRET) return new Response("forbidden", { status: 403 });
      const me = await tg(env, "getMe", {});
      const set = await tg(env, "setWebhook", {
        url: `${url.origin}/webhook`,
        secret_token: env.WEBHOOK_SECRET,
        allowed_updates: ["message", "callback_query"],
        drop_pending_updates: true,
      });
      const info = await tg(env, "getWebhookInfo", {});
      return Response.json({ getMe_ok: me.ok, bot: me.ok ? me.result.username : me, setWebhook: set, info });
    }
    if (url.pathname === "/webhook" && request.method === "POST") {
      if (request.headers.get("X-Telegram-Bot-Api-Secret-Token") !== env.WEBHOOK_SECRET) {
        return new Response("forbidden", { status: 403 });
      }
      const update = await request.json();
      ctx.waitUntil(handleUpdate(env, update).catch((e) => console.log("error", String(e))));
      return new Response("ok");
    }
    return new Response("ok");
  },
};
