# پرونده‌خوان — case-ocr-app

**اسکنر و استخراج متن پرونده قضایی (OCR آفلاین)**

یک اپ Android (Capacitor) + PWA برای اسکن صفحات پرونده و استخراج متن فارسی/عربی/انگلیسی به‌صورت **کاملاً آفلاین** با موتور [Tesseract.js](https://github.com/naptha/tesseract.js) (هسته WASM). مدل‌های زبانی داخل خود اپ بسته‌بندی شده‌اند و نیازی به اینترنت نیست.

## قابلیت‌ها

- 📷 عکس‌برداری مستقیم یا انتخاب چند تصویر از گالری (تا ۵۰ صفحه)
- 🌐 زبان‌های OCR: فارسی + انگلیسی (پیشنهادی)، فارسی + عربی + انگلیسی، عربی + انگلیسی، انگلیسی
- 🖼 پیش‌پردازش تصویر: خاکستری‌سازی، کشش هیستوگرام، آستانهٔ تطبیقی (حذف سایه/روشنایی ناهمگون)، چرخش، بزرگ‌نمایی تصاویر کوچک
- 📊 تشخیص ستون/جدول با علامت‌گذاری `|` بین کلمات هم‌ردیف
- ⚙️ پردازش موازی چند worker با نوار پیشرفت
- 📋 خروجی: کپی (با پرامپت دلخواه یا فقط متن)، ذخیره `.txt`، ویرایش مستقیم متن
- 📴 کارکرد کامل آفلاین (Service Worker + مدل‌های محلی) — به‌عنوان PWA روی گوشی هم نصب می‌شود
- 🌙 پشتیبانی از حالت روشن/تاریک، رابط راست‌به‌چپ فارسی

## ساختار پروژه

```
├── www/                    # کلاینت وب اپ (ورودی Capacitor)
│   ├── index.html          # رابط کاربری
│   ├── app.js              # منطق: پیش‌پردازش تصویر، OCR، خروجی
│   ├── sw.js               # Service Worker (کارکرد آفلاین)
│   ├── manifest.json       # مانیفست PWA
│   ├── lib/                # tesseract.js + worker
│   ├── core/               # هستهٔ WASM تسرکت (LSTM / SIMD-LSTM)
│   └── lang/               # مدل‌های زبانی: fas، ara، eng (فشرده)
├── android/                # پروژهٔ نیتیو Android (تولیدشده با Capacitor)
├── capacitor.config.json   # تنظیمات کپاسیتور (appId: ir.judge.caseocr)
├── package.json
└── .github/workflows/
    └── build-apk.yml       # بیلد خودکار APK و انتشار در GitHub Releases
```

## ساخت APK

### روش خودکار (پیشنهادی) — GitHub Actions

با هر push به شاخهٔ `main` (یا اجرای دستی از تب Actions) یک APK debug ساخته و در
[Releases](https://github.com/1362ali-alt/ocr-cloude/releases) منتشر می‌شود:

```
https://github.com/1362ali-alt/ocr-cloude/releases/download/v1.0.0/case-ocr-v1.0.0-debug.apk
```

### ساخت دستی (یک‌بار، حدود ۱۰ دقیقه)

پیش‌نیاز: Node.js 18+ و JDK 17 + Android SDK (یا Android Studio).

```bash
npm install
npm run apk
```

خروجی: `android/app/build/outputs/apk/debug/app-debug.apk`

فایل را به گوشی منتقل و نصب کنید («نصب از منابع ناشناخته» را فعال کنید).
> APK دیباگ با امضای دیباگ است؛ برای انتشار در Google Play به keystore رسمی و بیلد release نیاز دارید.

## استفادهٔ بدون ساخت APK (PWA)

پوشهٔ `www` را روی هر هاست HTTPS بگذارید، در Chrome گوشی باز کنید و «افزودن به صفحه اصلی» را بزنید. بعد از اولین بارگذاری، برنامه کاملاً آفلاین کار می‌کند.

## تکنالوژی‌ها

| بخش | ابزار |
|---|---|
| پلتفرم موبایل | Capacitor 6 |
| موتور OCR | Tesseract.js 5 (WASM) + traineddata |
| زبان‌ها | فارسی (fas)، عربی (ara)، انگلیسی (eng) |
| بیلد/CI | GitHub Actions (JDK 17 + Android SDK) |
