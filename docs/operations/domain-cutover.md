# انتقال از بتا به دامنه اصلی و فعال‌سازی Umami

تاریخ: 2026-12-14

این راهنما نسخه بتا را جایگزین اپ قدیمی روی `persianpartshop.ir` می‌کند، دامنه‌های بتا را با 307 به دامنه اصلی می‌فرستد و Umami را روشن می‌کند. مراحل را به همین ترتیب اجرا کنید. ترتیب مهم است: نسخه وب آدرس API و CDN را هنگام build در خودش می‌گذارد.

## وضعیت فعلی (بررسی‌شده در 2026-12-14)

| نقش | بتا (فعلی) | اصلی (هدف) | الان روی اصلی چیست |
| --- | --- | --- | --- |
| وب‌اپ | `beta.persianpartshop.ir` | `persianpartshop.ir` | اپ قدیمی (PWA قدیمی) |
| CMS | `admin.beta.persianpartshop.ir` | `admin.persianpartshop.ir` | چیزی جواب نمی‌دهد |
| API | `api.beta.persianpartshop.ir` | `api.persianpartshop.ir` | API قدیمی |
| CDN تصاویر | `cdn.beta.persianpartshop.ir` | `cdn.persianpartshop.ir` | چیزی جواب نمی‌دهد |
| کاتالوگ عمومی | `catalog.persianpartshop.ir` | بدون تغییر | — |

- همه دامنه‌ها پشت MizbanCloud هستند. استقرار با Dokploy (compose و Traefik روی `dokploy-network`) انجام می‌شود.
- متغیرهای GitHub الان `VITE_API_URL=https://api.beta.persianpartshop.ir` و `VITE_CDN_URL=https://cdn.beta.persianpartshop.ir` هستند.
- آدرس تصاویر هنگام خواندن از `CDN_URL` ساخته می‌شود (`apps/cms/src/collections/media/media.collection.ts`). پس نیازی به تغییر داده در دیتابیس نیست.
- سرویس `migrate` در `docker-compose.yml` در هر استقرار migrationها را اجرا می‌کند، از جمله `20261214_120000_user_activity_fields`.

## 1. آماده‌سازی

1. از دیتابیس production بکاپ بگیرید (`pg_dump`). بدون بکاپ ادامه ندهید.
2. Umami (بخش 7، قدم‌های 1 تا 3): وب‌سایت را بسازید و `Website ID` را بردارید.
3. دو کامیت جدید را push کنید. pipeline فعلاً با متغیرهای بتا build می‌کند و این مشکلی نیست؛ build نهایی در قدم 4 انجام می‌شود.

## 2. DNS و کش در MizbanCloud

1. رکوردهای `admin`، `api`، `cdn` و `www` را به سرور Dokploy (همان IP رکوردهای بتا) ببرید و proxy فعال باشد.
   - `api.persianpartshop.ir` الان به API قدیمی اشاره می‌کند. با این تغییر، API قدیمی از دسترس خارج می‌شود.
   - رکورد ریشه `persianpartshop.ir` را هم به سرور Dokploy ببرید. از این لحظه اپ قدیمی دیگر سرو نمی‌شود، پس این کار را درست قبل از قدم 4 انجام دهید.
2. قوانین کش برای `persianpartshop.ir`: مسیرهای `/`، `/index.html`، `/sw.js`، `/manifest.webmanifest` و `/api/*` هرگز در لبه کش نشوند (Bypass). الان `/` روی بتا `max-age=14400` دارد. اگر این مسیرها کش شوند، کاربر تا 4 ساعت نسخه قبلی را می‌گیرد.
3. گواهی SSL را مثل دامنه‌های بتا تنظیم کنید. [UNKNOWN] روش صدور گواهی بتا (لبه MizbanCloud یا Let's Encrypt در Traefik) بررسی نشده است.

## 3. Dokploy

1. در محیط (Environment) پروژه compose این مقادیر را بگذارید:

   ```env
   WEB_DOMAIN=persianpartshop.ir
   CMS_DOMAIN=admin.persianpartshop.ir
   API_DOMAIN=api.persianpartshop.ir
   CDN_DOMAIN=cdn.persianpartshop.ir
   ```

   این‌ها `CORS_ORIGINS`، `CDN_URL`، `WEB_URL` و `NEXT_PUBLIC_SERVER_URL` را از روی دامنه‌ها می‌سازند. اگر یکی از آن چهار متغیر را جداگانه با آدرس بتا ست کرده‌اید، پاکش کنید یا به‌روزش کنید.
2. در تب Domains هر سرویس، دامنه اصلی را **اضافه** کنید و دامنه بتا را فعلاً نگه دارید: `web` و `persianpartshop.ir` و `www.persianpartshop.ir`، `cms` و `admin.persianpartshop.ir`، `api` و `api.persianpartshop.ir`، `cdn` و `cdn.persianpartshop.ir`.

## 4. build نهایی وب

1. متغیرهای GitHub (Settings → Secrets and variables → Actions → Variables):

   ```text
   VITE_API_URL=https://api.persianpartshop.ir
   VITE_CDN_URL=https://cdn.persianpartshop.ir
   VITE_UMAMI_URL=<آدرس Umami، بدون / آخر>
   VITE_UMAMI_WEBSITE_ID=<Website ID>
   ```

   ```bash
   gh variable set VITE_API_URL --body https://api.persianpartshop.ir
   ```

   ```bash
   gh variable set VITE_CDN_URL --body https://cdn.persianpartshop.ir
   ```

2. pipeline را دوباره اجرا کنید (Actions → pipeline → Re-run، یا یک push). مرحله `deploy` وب‌هوک Dokploy را صدا می‌زند و migrate، CMS، API و وب را بالا می‌آورد.
3. بلافاصله بعد از استقرار، کش MizbanCloud را برای `persianpartshop.ir` کامل Purge کنید.

## 5. بررسی

```bash
curl -s https://persianpartshop.ir/sw.js | head -c 60
```

باید با `try{self[\`workbox:core:7.4.0\`]` شروع شود، نه `if(!self.define)` که مال SW قدیمی است.

```bash
curl -s https://persianpartshop.ir/manifest.webmanifest | grep -o '"id":"[^"]*"'
```

باید `"id":"/persianpart"` باشد.

- در مرورگری که اپ قدیمی را داشت، `persianpartshop.ir` را باز کنید. SW جدید بی‌درنگ فعال می‌شود، کش قدیمی پاک می‌شود و صفحه اپ جدید را بار می‌کند. [UNKNOWN] reload خودکار تب باز فقط در Chrome headless آزمایش شد؛ یک بار روی گوشی واقعی (اندروید و iOS) امتحان کنید.
- `persianpartshop.ir/user` باید به `/account` برود (یا `/login` اگر وارد نشده‌اید).
- ورود با OTP، دیدن تصاویر محصول (از `cdn.persianpartshop.ir`) و ثبت یک سفارش آزمایشی.
- در پنل `admin.persianpartshop.ir`: ستون «آخرین فعالیت» در لیست مشتریان پر می‌شود و در «لاگ عملیات» ردیفی برای آن ثبت نمی‌شود. مدیرها باید یک بار روی دامنه جدید وارد شوند.
- Umami: بخش 7، قدم 5.

## 6. ریدایرکت 307 دامنه‌های بتا

بعد از اینکه بخش 5 کامل سالم بود:

1. دامنه‌های بتا را از تب Domains سرویس‌ها حذف کنید و به یک سرویس ریدایرکت بدهید. این سرویس را به `docker-compose.yml` اضافه کنید (کنار `web`):

   ```yaml
   beta-redirect:
     image: nginx:1.27-alpine
     restart: unless-stopped
     expose:
       - "80"
     configs:
       - source: beta_redirect_conf
         target: /etc/nginx/conf.d/default.conf
     networks:
       - dokploy-network
   ```

   و در سطح بالای فایل:

   ```yaml
   configs:
     beta_redirect_conf:
       content: |
         map $$host $$main_host {
           beta.persianpartshop.ir        persianpartshop.ir;
           admin.beta.persianpartshop.ir  admin.persianpartshop.ir;
           api.beta.persianpartshop.ir    api.persianpartshop.ir;
           cdn.beta.persianpartshop.ir    cdn.persianpartshop.ir;
           default                        persianpartshop.ir;
         }
         server {
           listen 80;
           # The beta PWA keeps running from its cache unless its worker is replaced.
           # This worker removes itself and its caches, then opens the main domain.
           location = /sw.js {
             default_type application/javascript;
             add_header Cache-Control "no-store";
             return 200 "self.addEventListener('install',()=>self.skipWaiting());self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())await caches.delete(k);await self.registration.unregister();for(const c of await self.clients.matchAll({type:'window'})){const u=new URL(c.url);c.navigate('https://persianpartshop.ir'+u.pathname+u.search)}})()));";
           }
           location / {
             return 307 https://$$main_host$$request_uri;
           }
         }
   ```

   `$$` در compose یعنی `$`. 307 مسیر، query string و متد درخواست (POST هم) را حفظ می‌کند. ریدایرکت داخلی Traefik/Dokploy برای GET کد 302 می‌دهد، نه 307؛ به همین دلیل اینجا nginx استفاده شده است.
2. در Dokploy این چهار دامنه را به سرویس `beta-redirect` (پورت 80) بدهید.
3. بررسی:

   ```bash
   curl -sI https://beta.persianpartshop.ir/product?x=1 | grep -iE '^(HTTP|location)'
   ```

   باید `HTTP/2 307` و `location: https://persianpartshop.ir/product?x=1` باشد. برای `admin.beta`، `api.beta` و `cdn.beta` هم همین را تکرار کنید.

نکته‌ها:

- **نسخه کش‌شده بتا روی گوشی تسترها:** تا وقتی `sw.js` بالا نصب نشود، اپ کش‌شده بتا با `api.beta` کار می‌کند. مرورگرها پیش‌درخواست CORS را دنبال ریدایرکت نمی‌برند، پس درخواست‌های API آن نسخه خطا می‌دهند. با اولین بار باز شدن، SW بالا نصب می‌شود و کاربر را به دامنه اصلی می‌برد. اگر می‌خواهید این فاصله صفر باشد، `api.beta` و `cdn.beta` را یکی دو هفته روی سرویس‌های `api` و `cdn` نگه دارید و بعد به ریدایرکت بدهید.
- **ورود:** توکن و پیش‌نویس‌ها در localStorage هر دامنه جداست. تسترهای بتا یک بار روی دامنه اصلی وارد می‌شوند.

## 7. فعال‌سازی Umami

1. در پنل Umami: Settings → Websites → Add website. نام: `پرشین‌پارت`، Domain: `persianpartshop.ir`.
2. `Website ID` را از صفحه همان وب‌سایت بردارید.
3. مطمئن شوید نسخه Umami از `identify(id, data)` پشتیبانی می‌کند:

   ```bash
   curl -s <UMAMI_URL>/script.js | grep -c identify
   ```

   عدد صفر یعنی Umami باید به‌روز شود (v2.x جدید یا v3)؛ بدون آن، بازدیدها و رویدادها ثبت می‌شوند ولی اسم و شماره کاربر نه.
4. دو متغیر GitHub در بخش 4 (`VITE_UMAMI_URL` و `VITE_UMAMI_WEBSITE_ID`) را ست و build کنید. اگر یکی خالی باشد، Umami خاموش می‌ماند.
5. بررسی: با یک حساب مشتری وارد شوید و یک QR اسکن کنید یا سفارش ثبت کنید. در Umami:
   - Sessions: جلسه با `name`، `phone` و `customerType` دیده می‌شود.
   - Events: رویدادهای `order-submitted`، `qr-scanned`، `offline-downloaded` و `supply-submitted`.

   افزونه‌های ضدتبلیغ ممکن است `script.js` را ببندند و آمار Umami کمتر از واقعی باشد. «آخرین فعالیت» در CMS سمت سرور ثبت می‌شود و این مشکل را ندارد.

## 8. کارهای بعد از انتقال

- آدرس MCP در `~/.claude.json` (سرور `persianpart_cms`) را از `admin.beta.persianpartshop.ir` به `admin.persianpartshop.ir` تغییر دهید.
- سرور و کانتینرهای اپ قدیمی (PWA و API قدیمی) را بعد از یک هفته بدون مشکل خاموش کنید. داده قدیمی را قبل از حذف آرشیو کنید.

## برگشت (Rollback)

- قبل از بخش 6: رکورد DNS ریشه و `api` را به سرور قدیمی برگردانید و کش MizbanCloud را Purge کنید. کاربرانی که SW جدید را گرفته‌اند تا Purge و بارگذاری بعدی نسخه جدید را می‌بینند. SW قدیمی دوباره نصب می‌شود چون آدرس `/sw.js` یکی است.
- بعد از بخش 6: سرویس `beta-redirect` را حذف و دامنه‌های بتا را به سرویس‌ها برگردانید.
