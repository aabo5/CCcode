<pre align="center">
 ███         █████████    █████████                        █████
░░░███      ███░░░░░███  ███░░░░░███                      ░░███
  ░░░███   ███     ░░░  ███     ░░░   ██████   ██████   ███████   ██████
    ░░░███░███         ░███          ███░░███ ███░░███ ███░░███  ███░░███
     ███░ ░███         ░███         ░███ ░░░ ░███ ░███░███░███ ░████████
   ███░   ░░███     ███░░███     ███░███  ███░███░███ ░███░███ ░████
 ███░      ░░█████████  ░░█████████ ░░██████ ░░██████ ░░████████░ ██████
░░░         ░░░░░░░░░    ░░░░░░░░░   ░░░░░░   ░░░░░░   ░░░░░░░░  ░░░░░░
</pre>

<h1 align="center">CCcode</h1>

<p align="center"><strong>وكيل البرمجة بالذكاء الاصطناعي الذي يستخدم النماذج المجانية فقط.</strong></p>

<p align="center">
  <a href="https://www.npmjs.com/package/cccode-cli"><img alt="إصدار npm" src="https://img.shields.io/npm/v/cccode-cli?style=flat-square"></a>
  <a href="https://github.com/aabo5/CCcode/releases/tag/v2.5.5"><img alt="إصدار GitHub" src="https://img.shields.io/github/v/release/aabo5/CCcode?style=flat-square&label=release"></a>
  <a href="https://github.com/aabo5/CCcode/actions/workflows/cccode-check.yml"><img alt="حالة CI" src="https://img.shields.io/github/actions/workflow/status/aabo5/CCcode/cccode-check.yml?style=flat-square&branch=final-readiness&label=CI"></a>
  <img alt="الترخيص: MIT" src="https://img.shields.io/badge/license-MIT-blue?style=flat-square">
</p>

<p align="center">
  CCcode هو فرع من <a href="https://github.com/anomalyco/opencode">OpenCode</a> 2.5.1 (MIT) مع<br>
  فرض النماذج المجانية، ونقاط الحفظ الدائمة، وفرق الوكلاء المتعددين، والتحقق القائم على الأدلة،<br>
  وسجل تدقيق مرتبط بالتجزئة. الأمر الرئيسي هو <code>cccode</code>؛ وتظل أوامر <code>opencode</code>/<code>opencode2</code> القديمة أسماء مستعارة للتوافق.
</p>

<p align="center">
  <a href="README.md">English</a> |
  <a href="README.zh.md">简体中文</a> |
  <a href="README.zht.md">繁體中文</a> |
  <a href="README.ko.md">한국어</a> |
  <a href="README.de.md">Deutsch</a> |
  <a href="README.es.md">Español</a> |
  <a href="README.fr.md">Français</a> |
  <a href="README.it.md">Italiano</a> |
  <a href="README.da.md">Dansk</a> |
  <a href="README.ja.md">日本語</a> |
  <a href="README.pl.md">Polski</a> |
  <a href="README.ru.md">Русский</a> |
  <a href="README.bs.md">Bosanski</a> |
  <a href="README.ar.md">العربية</a> |
  <a href="README.no.md">Norsk</a> |
  <a href="README.br.md">Português (Brasil)</a> |
  <a href="README.th.md">ไทย</a> |
  <a href="README.tr.md">Türkçe</a> |
  <a href="README.uk.md">Українська</a> |
  <a href="README.bn.md">বাংলা</a> |
  <a href="README.gr.md">Ελληνικά</a> |
  <a href="README.vi.md">Tiếng Việt</a>
</p>

<p align="center">
  <img src=".github/assets/cccode-install.png" alt="طرفية CCcode: تثبيت cccode-cli وتشغيل أوامر CCcode" width="860">
</p>

---

## التثبيت

يُوزَّع CCcode كحزمة npm باسم **`cccode-cli`** (الاسم المجرد `cccode`
غير متاح على npm). المنصات المدعومة: **Windows x64** و**Linux x64 (glibc)**
على وحدة معالجة مركزية تدعم AVX2.

### 1. التثبيت عبر npm (موصى به)

تحتاج إلى Node.js/npm. لا حاجة إلى Bun أو استنساخ المستودع أو مترجم:
يقوم npm فقط بتشغيل المثبّت، الذي يتحقق من ثنائي المنصة قبل استبداله.

```bash
npm install -g cccode-cli
```

> [!TIP]
> في أحدث إصدارات npm، إذا حذّر التثبيت من حظر نصوص التثبيت، أعد التشغيل مع
> `npm install -g --allow-scripts=cccode-cli cccode-cli`.

### 2. التحقق من التثبيت

```bash
cccode --version   # الناتج المتوقع: cccode v2.5.5
```

### 3. تشغيل CCcode

```bash
cd your-project
cccode
```

عند أول تشغيل، قم بإعداد موفر يحتوي على نموذج **مجاني** واحد على الأقل.
تفرض إصدارات الإنتاج اختيار النماذج المجانية فقط: النماذج المدفوعة
والنماذج مجهولة التكلفة غير مؤهلة. افحص النماذج المؤهلة عبر:

```bash
cccode models --free
cccode models --why provider/model   # يشرح كل قرار أهلية
```

### بديل: مثبت curl (Linux)

```bash
curl -fsSL https://aabo5.github.io/CCcode/v2/install | bash
```

يثبّت في `~/.cccode/bin` ويحدّث عبر خلاصة تحديث CCcode الموقعة.
على Windows، استخدم تثبيت npm أعلاه.

### التحديث وإلغاء التثبيت

```bash
cccode upgrade                  # الخلاصة الموقعة (تثبيتات npm أو curl)
npm install -g cccode-cli@latest
npm uninstall -g cccode-cli     # تُحفظ بيانات CCcode الخاصة بك ما لم تحذفها بنفسك
```

### مصنوعات الإصدار والبناء من المصدر

نزّل حزم المشغّل/المنصة مع `SHA256SUMS.txt` و`provenance.json` من
[إصدار GitHub v2.5.2](https://github.com/aabo5/CCcode/releases/tag/v2.5.5)،
وتحقق من المجاميع الاختبارية، ثم ثبّت الحزم عبر npm. الدليل الكامل —
المجاميع الاختبارية الموثقة، ومصفوفة المنصات المدعومة، وملاحظات أول
تشغيل، والبناء من المصدر — في **[INSTALLATION.md](INSTALLATION.md)**.

> [!NOTE]
> تطبيق سطح المكتب ليس جزءًا من إصدار CLI الأولي (ما تزال مثبتاته تحتاج
> إلى توقيع/توثيق إنتاجي). استخدم CLI أعلاه.

---

## الميزات

- **مجاني فقط بالتصميم** — تسمح إصدارات الإنتاج بالنماذج ذات التكلفة
  الصفرية الموثقة فقط؛ وتُشرح الأهلية والترقيات والرفض عبر
  `cccode models --why`.
- **نقاط حفظ دائمة** — سجلات مهام مع تصنيف الآثار الجانبية واسترداد آمن
  بدلاً من الإعادة العمياء.
- **فرق وكلاء متعددين** — رسوم مهام مقيدة بالتبعيات، ورسائل مؤطرة
  بالمصدر، وعزل مساحات العمل، ودمج محكوم.
- **تحقق قائم على الأدلة** — بوابات إكمال مدعومة بسجلات متطلبات/أدلة
  وبصمة حالة الكود.
- **سجل تدقيق** — مسار تدقيق محلي مرتبط بالتجزئة، مع إعدادات مسبقة
  للأذونات، وحجب الأسرار، وتنقية احتفاظ لا تحذف أبدًا سجلات التدقيق.
- **ذاكرة المشروع** — ملخصات Markdown محلية للجلسات المكتملة في `.cccode/memory/`، قابلة للبحث عبر `cccode memory search`؛ بدون خادم أو سحابة.
- **تحديثات موقعة** — خلاصة التحديث والمثبت موقعة بـ Ed25519 ويتم
  التحقق منها قبل التطبيق.

## الأوامر

<p align="center">
  <img src=".github/assets/cccode-help.png" alt="ناتج cccode --help" width="860">
</p>

| الأمر | ماذا يفعل |
|---|---|
| `cccode models --free` | يسرد النماذج المجانية المؤهلة |
| `cccode audit list` / `verify` | فحص سجل التدقيق والتحقق منه |
| `cccode team list` / `status` | فحص فرق الوكلاء |
| `cccode db check` / `backup` | فحص جميع قواعد بيانات CCcode ونسخها احتياطيًا |
| `cccode service status` | يعرض خادم الخلفية |
| `cccode upgrade` | التحديث عبر خلاصة CCcode الموقعة |
| `cccode run "<رسالة>"` | تشغيل مهمة لمرة واحدة من الصدفة |

شغّل `cccode --help` للمرجع الكامل للأوامر.

---

## التوثيق

- **[INSTALLATION.md](INSTALLATION.md)** — الدليل الدقيق للتثبيت والتحديث وإلغاء التثبيت والبناء من المصدر
- **[docs/cccode/FINAL_PRODUCTION_READINESS.md](docs/cccode/FINAL_PRODUCTION_READINESS.md)** — سجل التحقق من إصدار 2.5.2
- **[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)** — إشعارات المنبع والتبعيات

## المساهمة

البلاغات وطلبات السحب مرحب بها على [GitHub](https://github.com/aabo5/CCcode).
يرجى قراءة [CONTRIBUTING.md](CONTRIBUTING.md) قبل إرسال طلب سحب.

## الترخيص والمنبع

يُصدر CCcode بموجب ترخيص MIT (انظر [LICENSE](LICENSE)). وهو فرع من
[OpenCode](https://github.com/anomalyco/opencode) 2.5.1 (MIT)؛ وتُحفظ
أسماء الحزم الداخلية `@opencode/*` للتوافق. CCcode مشروع مستقل وغير
مرتبط بفريق OpenCode.
