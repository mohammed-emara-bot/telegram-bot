import logging
import os

from telegram import InlineKeyboardButton, InlineKeyboardMarkup, Update
from telegram.ext import (
    Application,
    CallbackQueryHandler,
    CommandHandler,
    ContextTypes,
    MessageHandler,
    filters,
)

logging.basicConfig(
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
    level=logging.INFO,
)

# ====== الإعدادات (من متغيرات البيئة، متكتبش التوكن في الكود) ======
BOT_TOKEN = os.environ["BOT_TOKEN"]
OWNER_ID = int(os.environ["OWNER_ID"])  # الأيدي الرقمي بتاعك
GROUP_ID = int(os.environ["GROUP_ID"])  # أيدي الجروب (بيبدأ بـ -100)

CASH_NUMBER = "01028998975"
SUPPORT = "@Mahmoud555663"

PLANS = {
    "solo": {"label": "فردي", "limit": 1, "extra": None},
    "duo": {
        "label": "إنت وصاحبك مع بعض",
        "limit": 2,
        "extra": (
            "وابعته لصاحبك فقط، متبعتوش لحد تاني، "
            "لأن اللينك محدود ومش هيقبل أكتر من ضغطتين: ضغطتك إنت وضغطة صاحبك."
        ),
    },
}

# ====== النصوص ======
WELCOME = (
    "أهلاً 👋\n\n"
    "لو البوت اتأخر في الرد متقلقش، دي مشكلة في النت عند سيرفر البوت، "
    "وهيرد أول ما يتوفر نت.\n"
    f"ولو عندك أي مشكلة ابعت للدعم: {SUPPORT}"
)

CONTENT = (
    "• شرح مستمر طول الترم\n"
    "• هتاخد امتحان على كل جزئية\n"
    "• الشرح كامل، مش هتستنى حاجة تنزل\n"
    "• هتاخد ملخصات بشكل مرتب مع هينتات هتخليك متنساش\n"
    "• مش هنسيب تفصيلة في أي مادة من المواد"
)

PRICES = (
    "فردي 65ج\n"
    "إنت وصاحبك مع بعض 100ج"
)

CHOOSE_PLAN = "هتختار أنهي عرض؟"

PAY_TEXT = f"رقم الكاش:  {CASH_NUMBER}\n\nحوّل وابعت اسكرين التحويل"

REVIEW_TEXT = (
    "هيتم مراجعة العملية، وأول ما نتأكد هنبعتلك لينك الجروب\n"
    "عادةً القبول بيتم ما بين 5 عصراً حتى 12 ليلاً بعد مراجعة التحويلات"
)

REJECT_TEXT = f"الاسكرين فيها مشكلة، اتأكد من التحويل أو كلّم الدعم: {SUPPORT}"

WARNING = (
    "📌خلي بالك، اللينك محدود على حسب العرض اللي اخترته، "
    "متشاركهوش مع حد عشان متستهلكش العدد / تم التحذير وإنت حر📌"
)


# ====== خطوات العميل ======
async def start(update: Update, context: ContextTypes.DEFAULT_TYPE):
    context.user_data.clear()
    kb = InlineKeyboardMarkup([[InlineKeyboardButton("يلا بينا؟", callback_data="go")]])
    await update.message.reply_text(WELCOME, reply_markup=kb)


async def user_flow(update: Update, context: ContextTypes.DEFAULT_TYPE):
    query = update.callback_query
    await query.answer()
    data = query.data

    if data == "go":
        kb = InlineKeyboardMarkup(
            [[InlineKeyboardButton("تفاصيل الاشتراك", callback_data="details")]]
        )
        await query.message.reply_text(CONTENT, reply_markup=kb)

    elif data == "details":
        kb = InlineKeyboardMarkup([[InlineKeyboardButton("تمام", callback_data="ok")]])
        await query.message.reply_text(PRICES, reply_markup=kb)

    elif data == "ok":
        kb = InlineKeyboardMarkup(
            [
                [InlineKeyboardButton(p["label"], callback_data=f"plan:{key}")]
                for key, p in PLANS.items()
            ]
        )
        await query.message.reply_text(CHOOSE_PLAN, reply_markup=kb)

    elif data.startswith("plan:"):
        key = data.split(":", 1)[1]
        if key not in PLANS:
            return
        context.user_data["plan"] = key
        await query.message.reply_text(PAY_TEXT)


async def receive_screenshot(update: Update, context: ContextTypes.DEFAULT_TYPE):
    plan_key = context.user_data.get("plan")
    if plan_key not in PLANS:
        await update.message.reply_text("اضغط /start وابدأ من الأول واختار العرض 🙏")
        return

    user = update.effective_user
    plan = PLANS[plan_key]
    caption = (
        "طلب دفع جديد 💰\n"
        f"الاسم: {user.full_name}\n"
        f"اليوزر: @{user.username if user.username else 'لا يوجد'}\n"
        f"الأيدي: {user.id}\n"
        f"العرض: {plan['label']}"
    )
    kb = InlineKeyboardMarkup(
        [
            [
                InlineKeyboardButton("✅ قبول", callback_data=f"acc:{user.id}:{plan_key}"),
                InlineKeyboardButton("❌ رفض", callback_data=f"rej:{user.id}:{plan_key}"),
            ]
        ]
    )

    msg = update.message
    if msg.photo:
        await context.bot.send_photo(
            OWNER_ID, photo=msg.photo[-1].file_id, caption=caption, reply_markup=kb
        )
    else:
        await context.bot.send_document(
            OWNER_ID, document=msg.document.file_id, caption=caption, reply_markup=kb
        )

    await msg.reply_text(REVIEW_TEXT)


# ====== قرار الأونر ======
async def owner_decision(update: Update, context: ContextTypes.DEFAULT_TYPE):
    query = update.callback_query

    if query.from_user.id != OWNER_ID:
        await query.answer("مش مسموحلك", show_alert=True)
        return

    action, uid, plan_key = query.data.split(":")
    uid = int(uid)
    plan = PLANS[plan_key]
    old_caption = query.message.caption or ""

    if action == "rej":
        try:
            await context.bot.send_message(uid, REJECT_TEXT)
        except Exception as e:
            logging.warning("Could not message user %s: %s", uid, e)
        await query.answer("تم الرفض")
        await query.edit_message_caption(old_caption + "\n\n❌ تم الرفض")
        return

    # قبول: نعمل لينك دعوة محدود
    try:
        link = await context.bot.create_chat_invite_link(
            chat_id=GROUP_ID,
            member_limit=plan["limit"],
            name=f"user {uid} - {plan_key}",
        )
    except Exception as e:
        logging.error("Invite link error: %s", e)
        await query.answer(
            "فشل إنشاء اللينك. اتأكد إن البوت أدمن في الجروب وعنده صلاحية دعوة المستخدمين.",
            show_alert=True,
        )
        return

    text = f"تم قبولك يا بطل 🎉\n\n{link.invite_link}\n\n{WARNING}"
    if plan["extra"]:
        text += f"\n\n{plan['extra']}"

    try:
        await context.bot.send_message(uid, text)
    except Exception as e:
        logging.warning("Could not message user %s: %s", uid, e)
        await query.answer("مقدرتش أبعتله (يمكن عامل بلوك للبوت)", show_alert=True)
        return

    # امسح العرض المحفوظ للعميل
    context.application.user_data.get(uid, {}).pop("plan", None)

    await query.answer("تم القبول")
    await query.edit_message_caption(old_caption + "\n\n✅ تم القبول وإرسال اللينك")


def main():
    app = Application.builder().token(BOT_TOKEN).build()

    app.add_handler(CommandHandler("start", start))
    app.add_handler(CallbackQueryHandler(owner_decision, pattern=r"^(acc|rej):"))
    app.add_handler(CallbackQueryHandler(user_flow))
    app.add_handler(
        MessageHandler(filters.PHOTO | filters.Document.IMAGE, receive_screenshot)
    )

    # محلياً: شغّل polling بـ USE_POLLING=1
    if os.environ.get("USE_POLLING") == "1":
        app.run_polling()
        return

    # على Render: web service بيسمع على البورت
    base_url = os.environ["RENDER_EXTERNAL_URL"].rstrip("/")
    secret = os.environ.get("WEBHOOK_SECRET", "hook")
    app.run_webhook(
        listen="0.0.0.0",
        port=int(os.environ.get("PORT", "10000")),
        url_path=secret,
        webhook_url=f"{base_url}/{secret}",
        drop_pending_updates=True,
        allowed_updates=Update.ALL_TYPES,
    )


if __name__ == "__main__":
    main()
