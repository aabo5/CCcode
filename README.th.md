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

<p align="center"><strong>ตัวแทนเขียนโค้ด AI ที่ใช้เฉพาะโมเดลฟรี</strong></p>

<p align="center">
  <a href="https://www.npmjs.com/package/cccode-cli"><img alt="เวอร์ชัน npm" src="https://img.shields.io/npm/v/cccode-cli?style=flat-square"></a>
  <a href="https://github.com/aabo5/CCcode/releases/tag/v2.5.5"><img alt="รุ่นบน GitHub" src="https://img.shields.io/github/v/release/aabo5/CCcode?style=flat-square&label=release"></a>
  <a href="https://github.com/aabo5/CCcode/actions/workflows/cccode-check.yml"><img alt="สถานะ CI" src="https://img.shields.io/github/actions/workflow/status/aabo5/CCcode/cccode-check.yml?style=flat-square&branch=final-readiness&label=CI"></a>
  <img alt="ลิขสิทธิ์: MIT" src="https://img.shields.io/badge/license-MIT-blue?style=flat-square">
</p>

<p align="center">
  CCcode เป็นฟอร์กของ <a href="https://github.com/anomalyco/opencode">OpenCode</a> 2.5.1 (MIT) พร้อมกับ<br>
  การบังคับใช้โมเดลฟรี จุดตรวจที่คงทน ทีมเอเจนต์หลายตัว การยืนยันตามหลักฐาน<br>
  และบันทึกการตรวจสอบแบบเชื่อมโยงแฮช คำสั่งหลักคือ <code>cccode</code>; คำสั่งเดิม <code>opencode</code>/<code>opencode2</code> ยังคงเป็นนามแฝงเพื่อความเข้ากันได้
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
  <img src=".github/assets/cccode-install.png" alt="เทอร์มินัล CCcode: ติดตั้ง cccode-cli และรันคำสั่ง CCcode" width="860">
</p>

---

## การติดตั้ง

CCcode เผยแพร่เป็นแพ็กเกจ npm ชื่อ **`cccode-cli`** (ชื่อเปล่า `cccode`
ไม่มีบน npm) แพลตฟอร์มที่รองรับ: **Windows x64** และ **Linux x64 (glibc)**
บน CPU ที่รองรับ AVX2

### 1. ติดตั้งด้วย npm (แนะนำ)

คุณต้องการ Node.js/npm ไม่จำเป็นต้องใช้ Bun การโคลนที่เก็บ หรือคอมไพเลอร์ —
npm เพียงรันตัวติดตั้งเท่านั้น ซึ่งจะยืนยันไบนารีของแพลตฟอร์มก่อนแทนที่

```bash
npm install -g cccode-cli
```

> [!TIP]
> ใน npm เวอร์ชันล่าสุด หากการติดตั้งเตือนว่าสคริปต์ติดตั้งถูกบล็อก
> ให้รันอีกครั้งด้วย
> `npm install -g --allow-scripts=cccode-cli cccode-cli`

### 2. ตรวจสอบการติดตั้ง

```bash
cccode --version   # ผลลัพธ์ที่คาดหมาย: cccode v2.5.5
```

### 3. รัน CCcode

```bash
cd your-project
cccode
```

ในการเริ่มครั้งแรก โปรดกำหนดค่าผู้ให้บริการที่มีโมเดล**ฟรี**อย่างน้อยหนึ่งโมเดล
บิลด์สำหรับใช้งานจริงบังคับให้เลือกเฉพาะโมเดลฟรีเท่านั้น: โมเดลแบบชำระเงิน
และโมเดลที่มีต้นทุนไม่ทราบ จะไม่มีสิทธิ์ ดูโมเดลที่มีสิทธิ์:

```bash
cccode models --free
cccode models --why provider/model   # อธิบายทุกการตัดสินใจเรื่องสิทธิ์
```

### ทางเลือกอื่น: ตัวติดตั้ง curl (Linux)

```bash
curl -fsSL https://aabo5.github.io/CCcode/v2/install | bash
```

ติดตั้งไปยัง `~/.cccode/bin` และอัปเดตผ่านฟีดอัปเดตที่เซ็นชื่อของ CCcode
บน Windows โปรดใช้การติดตั้งด้วย npm ข้างต้น

### อัปเดตและถอนการติดตั้ง

```bash
cccode upgrade                  # ฟีดที่เซ็นชื่อ (ติดตั้งด้วย npm หรือ curl)
npm install -g cccode-cli@latest
npm uninstall -g cccode-cli     # ข้อมูล CCcode ของคุณจะถูกเก็บไว้ เว้นแต่คุณลบเอง
```

### อาร์ติแฟกต์รุ่นและการสร้างจากซอร์ส

ดาวน์โหลด tarball ของตัวเปิดใช้/แพลตฟอร์ม พร้อมกับ `SHA256SUMS.txt` และ
`provenance.json` จาก
[รุ่น v2.5.2 บน GitHub](https://github.com/aabo5/CCcode/releases/tag/v2.5.5)
ตรวจสอบเช็กซัม แล้วติดตั้ง tarball ด้วย npm คู่มือฉบับสมบูรณ์ —
เช็กซัมที่ยืนยันแล้ว ตารางแพลตฟอร์มที่รองรับ บันทึกการเริ่มครั้งแรก และการ
สร้างจากซอร์ส — อยู่ใน **[INSTALLATION.md](INSTALLATION.md)**

> [!NOTE]
> แอปเดสก์ท็อปไม่ได้รวมอยู่ในรุ่น CLI เริ่มต้น (ตัวติดตั้งยังต้องการ
> การเซ็นชื่อ/รับรองระดับโปรดักชัน) โปรดใช้ CLI ข้างต้น

---

## คุณสมบัติ

- **ฟรีเท่านั้นโดยการออกแบบ** — บิลด์สำหรับใช้งานจริงอนุญาตเฉพาะโมเดล
  ที่มีต้นทุนเป็นศูนย์ที่ยืนยันแล้วเท่านั้น สิทธิ์ โปรโมชัน และการปฏิเสธ
  อธิบายได้ด้วย `cccode models --why`
- **จุดตรวจที่คงทน** — บันทึกงานพร้อมการจำแนกผลข้างเคียง และการกู้คืน
  อย่างปลอดภัยแทนการเล่นซ้ำแบบตาบอด
- **ทีมเอเจนต์หลายตัว** — กราฟงานที่กำกับด้วยการพึ่งพา ข้อความที่กรอบ
  ด้วยแหล่งที่มา การแยก worktree และการรวมที่กำกับ
- **การยืนยันตามหลักฐาน** — ประตูความสำเร็จที่รองรับด้วยบันทึกข้อกำหนด/
  หลักฐาน และลายนิ้วมือสถานะโค้ด
- **บันทึกการตรวจสอบ** — ร่องรอยการตรวจสอบในเครื่องที่เชื่อมโยงด้วยแฮช
  พร้อมค่าตั้งล่วงหน้าสำหรับสิทธิ์ การปกปิดความลับ และการล้างการเก็บรักษา
  ที่ไม่เคยลบระเบียนการตรวจสอบ
- **หน่วยความจำโปรเจกต์** — สรุป Markdown ในเครื่องของเซสชันที่เสร็จสิ้นใน `.cccode/memory/` ค้นหาได้ด้วย `cccode memory search` ไม่ต้องใช้เซิร์ฟเวอร์หรือคลาวด์
- **อัปเดตที่เซ็นชื่อ** — ฟีดอัปเดตและตัวติดตั้งเซ็นชื่อด้วย Ed25519 และ
  ได้รับการยืนยันก่อนนำไปใช้

## คำสั่ง

<p align="center">
  <img src=".github/assets/cccode-help.png" alt="ผลลัพธ์ของ cccode --help" width="860">
</p>

| คำสั่ง | ทำหน้าที่ |
|---|---|
| `cccode models --free` | แสดงรายการโมเดลฟรีที่มีสิทธิ์ |
| `cccode audit list` / `verify` | ตรวจสอบและยืนยันบันทึกการตรวจสอบ |
| `cccode team list` / `status` | ตรวจสอบทีมเอเจนต์ |
| `cccode db check` / `backup` | ตรวจสอบและสำรองฐานข้อมูล CCcode ทั้งหมด |
| `cccode service status` | แสดงเซิร์ฟเวอร์เบื้องหลัง |
| `cccode upgrade` | อัปเดตผ่านฟีดที่เซ็นชื่อของ CCcode |
| `cccode run "<ข้อความ>"` | รันงานครั้งเดียวจากเชลล์ |

รัน `cccode --help` เพื่อดูข้อมูลอ้างอิงคำสั่งฉบับเต็ม

---

## เอกสาร

- **[INSTALLATION.md](INSTALLATION.md)** — คู่มือการติดตั้ง อัปเดต ถอนการติดตั้ง และการสร้างจากซอร์สอย่างถูกต้อง
- **[docs/cccode/FINAL_PRODUCTION_READINESS.md](docs/cccode/FINAL_PRODUCTION_READINESS.md)** — บันทึกการตรวจสอบรุ่น 2.5.2
- **[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)** — ประกาศเกี่ยวกับต้นน้ำและการพึ่งพา

## การร่วมพัฒนา

ยินดีรับ issue และ pull request บน [GitHub](https://github.com/aabo5/CCcode)
โปรดอ่าน [CONTRIBUTING.md](CONTRIBUTING.md) ก่อนส่ง pull request

## ลิขสิทธิ์และต้นน้ำ

CCcode เผยแพร่ภายใต้ลิขสิทธิ์ MIT (ดู [LICENSE](LICENSE)) เป็นฟอร์กของ
[OpenCode](https://github.com/anomalyco/opencode) 2.5.1 (MIT); ชื่อแพ็กเกจ
ภายใน `@opencode/*` ถูกเก็บไว้เพื่อความเข้ากันได้ CCcode เป็นโครงการ
อิสระและไม่มีส่วนเกี่ยวข้องกับทีม OpenCode
