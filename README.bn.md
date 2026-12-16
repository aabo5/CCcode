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

<p align="center"><strong>যে AI কোডিং এজেন্ট শুধু ফ্রি মডেল ব্যবহার করে।</strong></p>

<p align="center">
  <a href="https://www.npmjs.com/package/cccode-cli"><img alt="npm সংস্করণ" src="https://img.shields.io/npm/v/cccode-cli?style=flat-square"></a>
  <a href="https://github.com/aabo5/CCcode/releases/tag/v2.6.0"><img alt="GitHub রিলিজ" src="https://img.shields.io/github/v/release/aabo5/CCcode?style=flat-square&label=release"></a>
  <a href="https://github.com/aabo5/CCcode/actions/workflows/cccode-check.yml"><img alt="CI অবস্থা" src="https://img.shields.io/github/actions/workflow/status/aabo5/CCcode/cccode-check.yml?style=flat-square&branch=final-readiness&label=CI"></a>
  <img alt="লাইসেন্স: MIT" src="https://img.shields.io/badge/license-MIT-blue?style=flat-square">
</p>

<p align="center">
  CCcode হলো <a href="https://github.com/anomalyco/opencode">OpenCode</a> 2.5.1 (MIT)-এর একটি ফর্ক, যাতে আছে<br>
  ফ্রি-মডেল প্রয়োগ, স্থায়ী চেকপয়েন্ট, মাল্টি-এজেন্ট টিম, প্রমাণ-ভিত্তিক যাচাইকরণ,<br>
  এবং হ্যাশ-চেইন অডিট লগ। প্রধান কমান্ড হলো <code>cccode</code>; লিগ্যাসি <code>opencode</code>/<code>opencode2</code> কমান্ড সামঞ্জস্য উপনাম হিসেবে রয়ে গেছে।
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
  <img src=".github/assets/cccode-install.png" alt="CCcode টার্মিনাল: cccode-cli ইনস্টল করা এবং CCcode কমান্ড চালানো" width="860">
</p>

---

## ইনস্টলেশন

CCcode npm প্যাকেজ **`cccode-cli`** হিসেবে বিতরণ করা হয় (খালি `cccode`
নামটি npm-এ পাওয়া যায় না)। সমর্থিত প্ল্যাটফর্ম: AVX2-সক্ষম CPU-তে
**Windows x64** এবং **Linux x64 (glibc)**।

### 1. npm দিয়ে ইনস্টল করুন (প্রস্তাবিত)

আপনার Node.js/npm দরকার। Bun, রিপোজিটরি ক্লোন বা কম্পাইলার দরকার নেই —
npm শুধু ইনস্টলার চালায়, যা প্ল্যাটফর্ম বাইনারি প্রতিস্থাপনের আগে এটি
চলে কিনা যাচাই করে।

```bash
npm install -g cccode-cli
```

> [!TIP]
> নতুন npm সংস্করণে, ইনস্টলেশন ইনস্টল স্ক্রিপ্ট ব্লক করা হয়েছে বলে
> সতর্ক করলে আবার চালান:
> `npm install -g --allow-scripts=cccode-cli cccode-cli`।

### 2. ইনস্টলেশন যাচাই করুন

```bash
cccode --version   # প্রত্যাশিত আউটপুট: cccode v2.6.0
```

### 3. CCcode চালান

```bash
cd your-project
cccode
```

প্রথমবার চালানোর সময় অন্তত একটি **ফ্রি** মডেলসহ একটি প্রদানকারী
কনফিগার করুন। প্রোডাকশন বিল্ড শুধু ফ্রি মডেল নির্বাচন বাধ্যতামূলক করে:
পেইড এবং অজানা-খরচ মডেল অযোগ্য। যোগ্য মডেল দেখুন:

```bash
cccode models --free
cccode models --why provider/model   # প্রতিটি যোগ্যতার সিদ্ধান্ত ব্যাখ্যা করে
```

### বিকল্প: curl ইনস্টলার (Linux)

```bash
curl -fsSL https://aabo5.github.io/CCcode/v2/install | bash
```

`~/.cccode/bin`-এ ইনস্টল করে এবং স্বাক্ষরিত CCcode আপডেট ফিড দিয়ে
আপডেট হয়। Windows-এ উপরের npm ইনস্টল ব্যবহার করুন।

### আপডেট ও আনইনস্টল

```bash
cccode upgrade                  # স্বাক্ষরিত ফিড (npm বা curl ইনস্টল)
npm install -g cccode-cli@latest
npm uninstall -g cccode-cli     # নিজে মুছে না ফেললে আপনার CCcode ডেটা থাকে
```

### রিলিজ আর্টিফ্যাক্ট ও সোর্স থেকে বিল্ড

[GitHub v2.5.2 রিলিজ](https://github.com/aabo5/CCcode/releases/tag/v2.6.0) থেকে লঞ্চার/প্ল্যাটফর্ম
tarball-এর সাথে `SHA256SUMS.txt` এবং `provenance.json` ডাউনলোড করুন,
চেকসাম যাচাই করুন, তারপর npm দিয়ে tarball ইনস্টল করুন। সম্পূর্ণ
গাইড — যাচাইকৃত চেকসাম, সমর্থিত প্ল্যাটফর্ম টেবিল, প্রথম রানের নোট
এবং সোর্স থেকে বিল্ড — **[INSTALLATION.md](INSTALLATION.md)**-এ আছে।

> [!NOTE]
> ডেস্কটপ অ্যাপ প্রাথমিক CLI রিলিজের অংশ নয় (এর ইনস্টলারগুলোর এখনো
> প্রোডাকশন সাইনিং/নোটারাইজেশন দরকার)। উপরের CLI ব্যবহার করুন।

---

## বৈশিষ্ট্য

- **নকশাগতভাবে শুধু ফ্রি** — প্রোডাকশন বিল্ড শুধু যাচাইকৃত শূন্য-খরচের
  মডেল অনুমোদন করে; যোগ্যতা, প্রমোশন এবং প্রত্যাখ্যান
  `cccode models --why` দিয়ে ব্যাখ্যা করা যায়।
- **স্থায়ী চেকপয়েন্ট** — পার্শ্বপ্রতিক্রিয়া শ্রেণিবিন্যাসসহ টাস্ক জার্নাল,
  অন্ধ রিপ্লের বদলে নিরাপদ পুনরুদ্ধার।
- **মাল্টি-এজেন্ট টিম** — নির্ভরতা-গেটেড টাস্ক গ্রাফ, উৎস-ফ্রেম করা
  বার্তা, worktree আইসোলেশন এবং গেটেড মার্জ।
- **প্রমাণ-ভিত্তিক যাচাইকরণ** — প্রয়োজন/প্রমাণ রেকর্ড এবং কোড-স্টেট
  ফিঙ্গারপ্রিন্ট সমর্থিত সম্পূর্ণতা গেট।
- **অডিট লগ** — হ্যাশ-চেইন স্থানীয় অডিট ট্রেইল, অনুমতি প্রিসেট,
  সিক্রেট রিডাকশন এবং অডিট রেকর্ড কখনো মুছে না এমন ধরে-রাখা পার্জ।
- **প্রজেক্ট মেমরি** — সম্পন্ন সেশনের স্থানীয় Markdown সারসংক্ষেপ `.cccode/memory/`-এ, `cccode memory search` দিয়ে খোঁজা যায়; সার্ভার বা ক্লাউড লাগে না।
- **স্বাক্ষরিত আপডেট** — আপডেট ফিড এবং ইনস্টলার Ed25519 দিয়ে স্বাক্ষরিত
  এবং প্রয়োগের আগে যাচাই করা হয়।

## কমান্ড

<p align="center">
  <img src=".github/assets/cccode-help.png" alt="cccode --help আউটপুট" width="860">
</p>

| কমান্ড | কী করে |
|---|---|
| `cccode models --free` | যোগ্য ফ্রি মডেল তালিকা করে |
| `cccode audit list` / `verify` | অডিট লগ পরিদর্শন ও যাচাই করে |
| `cccode team list` / `status` | এজেন্ট টিম পরিদর্শন করে |
| `cccode db check` / `backup` | সব CCcode ডেটাবেস পরীক্ষা ও ব্যাকআপ করে |
| `cccode service status` | ব্যাকগ্রাউন্ড সার্ভার দেখায় |
| `cccode upgrade` | স্বাক্ষরিত CCcode ফিড দিয়ে আপডেট করে |
| `cccode run "<বার্তা>"` | শেল থেকে একবারের টাস্ক চালায় |

সম্পূর্ণ কমান্ড রেফারেন্সের জন্য `cccode --help` চালান।

---

## ডকুমেন্টেশন

- **[INSTALLATION.md](INSTALLATION.md)** — ইনস্টল, আপডেট, আনইনস্টল এবং সোর্স থেকে বিল্ডের সঠিক গাইড
- **[docs/cccode/FINAL_PRODUCTION_READINESS.md](docs/cccode/FINAL_PRODUCTION_READINESS.md)** — 2.5.2 রিলিজ যাচাইকরণ রেকর্ড
- **[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)** — আপস্ট্রিম ও নির্ভরতা নোটিশ

## অবদান

[GitHub](https://github.com/aabo5/CCcode)-এ ইস্যু এবং পুল রিকোয়েস্ট স্বাগতম।
পুল রিকোয়েস্ট জমা দেওয়ার আগে [CONTRIBUTING.md](CONTRIBUTING.md) পড়ুন।

## লাইসেন্স ও আপস্ট্রিম

CCcode MIT লাইসেন্সে প্রকাশিত ([LICENSE](LICENSE) দেখুন)। এটি
[OpenCode](https://github.com/anomalyco/opencode) 2.5.1 (MIT)-এর ফর্ক;
অভ্যন্তরীণ `@opencode/*` প্যাকেজ নাম সামঞ্জস্যের জন্য সংরক্ষিত। CCcode
একটি স্বাধীন প্রকল্প এবং OpenCode টিমের সঙ্গে যুক্ত নয়।
