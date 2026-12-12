// Telegram bot on Cloudflare Workers (webhook). Secrets: BOT_TOKEN, OWNER_ID, GROUP_ID, GROUP_ID_KIDS, GROUP_ID_EDU, WEBHOOK_SECRET. KV binding: STATE.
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
  edu: { label: "تثقيف + ريسيرش", groups: ["GROUP_ID_EDU"] },
  both: { label: "النسا + الأطفال (وفر 15%)", groups: ["GROUP_ID", "GROUP_ID_KIDS"] },
};
const CHOOSE_SUBJECT = "هتختار أنهي مادة؟";
const MORE_OFFERS = "ولو حبيت تشترك في أي عرض من العروض التانية اكتب /start";
const PRICES = {
  nesa: "فردي 65ج\nإنت وصاحبك مع بعض 100ج",
  kids: "فردي 65ج\nإنت وصاحبك مع بعض 100ج",
  edu: "فردي 80ج\nإنت وصاحبك مع بعض 120ج",
  both: "فردي 110ج\nإنت وصاحبك مع بعض 200ج",
};
const groupsOf = (env, key) => SUBJECTS[key].groups.map((k) => Number(env[k]));
const subjectLabel = (env, key) => (SUBJECTS[key] ? SUBJECTS[key].label : "مش محدد");
const pricesFor = (key) => (PRICES[key] ? PRICES[key] : PRICES.nesa);
const CHOOSE_PLAN = "هتختار أنهي عرض؟";
const PAY_TEXT = `رقم الكاش:  ${CASH_NUMBER}\n\nحوّل وابعت اسكرين التحويل`;
const ASK_FROM = "تمام ✅\n\nدلوقتي اكتب الرقم اللي حوّلت منه (الرقم اللي بعت منه الفلوس)";
const ASK_FROM_AGAIN = "الاسكرين وصل ✅\n\nاكتب الرقم اللي حوّلت منه (الرقم اللي بعت منه الفلوس)";
const BAD_NUMBER = "ده مش رقم مظبوط 🙏\nاكتب الرقم لوحده بالظبط زي ما هو في التحويل (مثال: 01012345678)";
const NEED_SHOT = "محتاج الأول اسكرين التحويل 📸";
const UNDER_REVIEW = "طلبك وصل وهو تحت المراجعة، أول ما نتأكد هنبعتلك لينك الجروب 🙏";
const RESTART = "اضغط /start وابدأ من الأول واختار العرض 🙏";

const REVIEW_TEXT =
  "هيتم مراجعة العملية، وأول ما نتأكد هنبعتلك لينك الجروب\n" +
  "عادةً القبول بيتم ما بين 5 عصراً حتى 12 ليلاً بعد مراجعة التحويلات";
const REJECT_TEXT = `الاسكرين فيها مشكلة، اتأكد من التحويل أو كلّم الدعم: ${SUPPORT}`;
const WARNING =
  "📌خلي بالك، اللينك محدود على حسب العرض اللي اخترته، " +
  "متشاركهوش مع حد عشان متستهلكش العدد / تم التحذير وإنت حر📌";

const TTL = { expirationTtl: 86400 * 7 };

// بيقبل الأرقام بالعربي أو الإنجليزي، وبيشيل المسافات والشرطات والأقواس
const normNumber = (t) =>
  (t || "")
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[\s\-().]/g, "");
const isNumber = (s) => /^\+?\d{8,15}$/.test(s);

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

async function clearUser(env, uid) {
  for (const k of ["plan", "subject", "step", "shot", "fromnum"]) {
    await env.STATE.delete(`${k}:${uid}`);
  }
}

async function handleStart(env, msg) {
  await clearUser(env, msg.from.id);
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
    await env.STATE.put(`subject:${q.from.id}`, key, TTL);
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
    await env.STATE.put(`plan:${q.from.id}`, key, TTL);
    await env.STATE.put(`step:${q.from.id}`, "shot", TTL);
    await tg(env, "sendMessage", { chat_id, text: PAY_TEXT });
  }
}

const shotOf = (m) => {
  if (m.photo && m.photo.length) return { kind: "photo", file_id: m.photo[m.photo.length - 1].file_id };
  if (m.document && (m.document.mime_type || "").startsWith("image/")) return { kind: "document", file_id: m.document.file_id };
  return null;
};

// الخطوات: اسكرين التحويل ← الرقم اللي حوّل منه ← (بيتبعت للمالك هو اللي يقرر)
async function paymentStep(env, msg) {
  const uid = msg.from.id;
  const chat_id = msg.chat.id;
  const planKey = await env.STATE.get(`plan:${uid}`);
  if (!planKey || !PLANS[planKey]) {
    await tg(env, "sendMessage", { chat_id, text: RESTART });
    return;
  }
  const step = (await env.STATE.get(`step:${uid}`)) || "shot";
  const shot = shotOf(msg);

  if (step === "review") {
    await tg(env, "sendMessage", { chat_id, text: UNDER_REVIEW });
    return;
  }

  if (step === "shot") {
    if (!shot) {
      await tg(env, "sendMessage", { chat_id, text: NEED_SHOT });
      return;
    }
    await env.STATE.put(`shot:${uid}`, JSON.stringify(shot), TTL);
    await env.STATE.put(`step:${uid}`, "fromnum", TTL);
    await tg(env, "sendMessage", { chat_id, text: ASK_FROM });
    return;
  }

  // مستني الرقم: لو بعت اسكرين تاني بنستبدله ونفضل مستنيين الرقم
  if (shot) {
    await env.STATE.put(`shot:${uid}`, JSON.stringify(shot), TTL);
    await tg(env, "sendMessage", { chat_id, text: ASK_FROM_AGAIN });
    return;
  }

  const num = normNumber(msg.text);
  if (!isNumber(num)) {
    await tg(env, "sendMessage", { chat_id, text: BAD_NUMBER });
    return;
  }

  await env.STATE.put(`fromnum:${uid}`, num, TTL);
  await env.STATE.put(`step:${uid}`, "review", TTL);
  await sendToOwner(env, msg, uid, planKey, num);
  await tg(env, "sendMessage", { chat_id, text: REVIEW_TEXT });
}

async function sendToOwner(env, msg, uid, planKey, fromNum) {
  const plan = PLANS[planKey];
  const user = msg.from;
  const subjectKey = await env.STATE.get(`subject:${uid}`);
  const shotRaw = await env.STATE.get(`shot:${uid}`);
  const shot = shotRaw ? JSON.parse(shotRaw) : null;
  const fullName = [user.first_name, user.last_name].filter(Boolean).join(" ");

  let caption =
    "طلب دفع جديد 💰\n" +
    `الاسم: ${fullName}\n` +
    `اليوزر: @${user.username ? user.username : "لا يوجد"}\n` +
    `الأيدي: ${user.id}\n` +
    `العرض: ${plan.label}\n` +
    `المادة: ${subjectLabel(env, subjectKey)}\n` +
    `الرقم اللي حوّل منه: ${fromNum}`;
  if (!shot) caption += "\n⚠️ الاسكرين مش موجود";

  const reply_markup = kb([[btn("✅ قبول", `acc:${uid}:${planKey}`), btn("❌ رفض", `rej:${uid}:${planKey}`)]]);
  const payload = { chat_id: Number(env.OWNER_ID), caption, reply_markup };
  if (shot && shot.kind === "document") {
    await tg(env, "sendDocument", { ...payload, document: shot.file_id });
  } else if (shot) {
    await tg(env, "sendPhoto", { ...payload, photo: shot.file_id });
  } else {
    await tg(env, "sendMessage", { chat_id: Number(env.OWNER_ID), text: caption, reply_markup });
  }
}

async function ownerDecision(env, q) {
  if (q.from.id !== Number(env.OWNER_ID)) {
    await tg(env, "answerCallbackQuery", { callback_query_id: q.id, text: "مش مسموحلك", show_alert: true });
    return;
  }
  const [action, uidStr, planKey] = q.data.split(":");
  const uid = Number(uidStr);
  const plan = PLANS[planKey];
  const oldCaption = q.message.caption || q.message.text || "";
  const edit = (suffix) =>
    tg(env, "editMessageCaption", {
      chat_id: q.message.chat.id,
      message_id: q.message.message_id,
      caption: oldCaption + suffix,
    });

  if (action === "rej") {
    await tg(env, "sendMessage", { chat_id: uid, text: REJECT_TEXT + "\n\n" + MORE_OFFERS });
    await env.STATE.delete(`shot:${uid}`);
    await env.STATE.delete(`fromnum:${uid}`);
    await env.STATE.put(`step:${uid}`, "shot", TTL);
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
    await tg(env, "answerCallbackQuery", { callback_qath: q.id, text: "مقدرتش أبعتله (يمكن عامل بلوك للبوت)", show_alert: true });
    return;
  }
  await clearUser(env, uid);
  await tg(env, "answerCallbackQuery", { callback_query_id: q.id, text: "تم القبول" });
  await edit("\n\n✅ تم القبول وإرسال اللينك");
}

async function handleUpdate(env, u) {
  if (u.callback_query) {
    if (u.callback_query.message?.chat?.type !== "private") return;
    const d = u.callback_query.data || "";
    if (/^(acc|rej):/.test(d)) return ownerDecision(env, u.callback_query);
    return userFlow(env, u.callback_query);
  }
  const m = u.message;
  if (m?.chat?.type !== "private") return;
  if (m.text && /^\/start(@\w+)?(\s|$)/.test(m.text)) return handleStart(env, m);
  if (m.photo || (m.document && (m.document.mime_type || "").startsWith("image/")) || m.text) {
    return paymentStep(env, m);
  }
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
