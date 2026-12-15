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

<p align="center"><strong>Yalnızca ücretsiz modelleri kullanan yapay zekâ kodlama aracısı.</strong></p>

<p align="center">
  <a href="https://www.npmjs.com/package/cccode-cli"><img alt="npm sürümü" src="https://img.shields.io/npm/v/cccode-cli?style=flat-square"></a>
  <a href="https://github.com/aabo5/CCcode/releases/tag/v2.5.5"><img alt="GitHub sürümü" src="https://img.shields.io/github/v/release/aabo5/CCcode?style=flat-square&label=release"></a>
  <a href="https://github.com/aabo5/CCcode/actions/workflows/cccode-check.yml"><img alt="CI durumu" src="https://img.shields.io/github/actions/workflow/status/aabo5/CCcode/cccode-check.yml?style=flat-square&branch=final-readiness&label=CI"></a>
  <img alt="Lisans: MIT" src="https://img.shields.io/badge/license-MIT-blue?style=flat-square">
</p>

<p align="center">
  CCcode, <a href="https://github.com/anomalyco/opencode">OpenCode</a> 2.5.1 (MIT) çatallamasıdır;<br>
  ücretsiz model zorlaması, kalıcı kontrol noktaları, çok aracılı ekipler, kanıta dayalı doğrulama<br>
  ve hash zincirli denetim günlüğü ekler. Birincil komut <code>cccode</code>’dur; eski <code>opencode</code>/<code>opencode2</code> komutları uyumluluk takma adları olarak kalır.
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
  <img src=".github/assets/cccode-install.png" alt="CCcode terminali: cccode-cli kurulumu ve CCcode komutlarının çalıştırılması" width="860">
</p>

---

## Kurulum

CCcode, npm paketi **`cccode-cli`** olarak dağıtılır (yalın `cccode` adı
npm üzerinde kullanılamaz). Desteklenen platformlar: AVX2 özellikli bir
CPU üzerinde **Windows x64** ve **Linux x64 (glibc)**.

### 1. npm ile kurulum (önerilen)

Node.js/npm gereklidir. Bun, depo klonu veya derleyici gerekmez — npm
yalnızca kurulum programını çalıştırır; o da platform ikilisini
değiştirmeden önce çalışır durumda olduğunu doğrular.

```bash
npm install -g cccode-cli
```

> [!TIP]
> En yeni npm sürümlerinde kurulum, kurulum betiklerinin engellendiği
> uyarısı verirse şu komutla yeniden çalıştırın:
> `npm install -g --allow-scripts=cccode-cli cccode-cli`.

### 2. Kurulumu doğrulayın

```bash
cccode --version   # beklenen çıktı: cccode v2.5.5
```

### 3. CCcode’yi çalıştırın

```bash
cd your-project
cccode
```

İlk açılışta en az bir **ücretsiz** modele sahip bir sağlayıcıyı
yapılandırın. Üretim derlemeleri yalnızca ücretsiz model seçimini
zorlar: ücretli ve maliyeti bilinmeyen modeller uygun değildir.
Uygun modelleri görüntüleyin:

```bash
cccode models --free
cccode models --why provider/model   # her uygunluk kararını açıklar
```

### Alternatif: curl kurulum programı (Linux)

```bash
curl -fsSL https://aabo5.github.io/CCcode/v2/install | bash
```

`~/.cccode/bin` altına kurulum yapar ve imzalı CCcode güncelleme
akışıyla güncellenir. Windows’ta yukarıdaki npm kurulumunu kullanın.

### Güncelleme ve kaldırma

```bash
cccode upgrade                  # imzalı akış (npm veya curl kurulumları)
npm install -g cccode-cli@latest
npm uninstall -g cccode-cli     # CCcode verileriniz, kendiniz silmediğiniz sürece saklanır
```

### Sürüm artefaktları ve kaynaktan derleme

Başlatıcı/platform tarball’larını `SHA256SUMS.txt` ve `provenance.json`
ile birlikte [GitHub v2.5.2 sürümünden](https://github.com/aabo5/CCcode/releases/tag/v2.5.5)
indirin, sağlama toplamlarını doğrulayın ve tarball’ları npm ile kurun.
Tam kılavuz — doğrulanmış sağlama toplamları, desteklenen platform
matrisi, ilk çalıştırma notları ve kaynaktan derleme —
**[INSTALLATION.md](INSTALLATION.md)** içindedir.

> [!NOTE]
> Masaüstü uygulaması ilk CLI sürümünün parçası değildir (yükleyicileri
> hâlâ üretim imzalama/noter tasdiki gerektirir). Yukarıdaki CLI’yi kullanın.

---

## Özellikler

- **Tasarımla yalnızca ücretsiz** — üretim derlemeleri yalnızca doğrulanmış
  sıfır maliyetli modellere izin verir; uygunluk, promosyonlar ve
  retler `cccode models --why` ile açıklanabilir.
- **Kalıcı kontrol noktaları** — yan etki sınıflandırmalı görev günlükleri
  ve kör tekrar yerine güvenli kurtarma.
- **Çok aracılı ekipler** — bağımlılık kapılı görev grafikleri,
  köken çerçeveli mesajlar, worktree izolasyonu ve kapılı birleştirmeler.
- **Kanıta dayalı doğrulama** — gereksinim/kanıt kayıtları ve kod durumu
  parmak iziyle desteklenen tamamlama kapıları.
- **Denetim günlüğü** — izin ön ayarları, gizli veri gizleme ve denetim
  kayıtlarını asla silmeyen saklama temizlikleriyle hash zincirli yerel
  denetim izi.
- **Proje belleği** — tamamlanan oturumların yerel Markdown özetleri `.cccode/memory/` altında, `cccode memory search` ile aranabilir; sunucu veya bulut gerekmez.
- **İmzalı güncellemeler** — güncelleme akışı ve kurulum programı Ed25519
  ile imzalıdır ve uygulanmadan önce doğrulanır.

## Komutlar

<p align="center">
  <img src=".github/assets/cccode-help.png" alt="cccode --help çıktısı" width="860">
</p>

| Komut | Ne yapar |
|---|---|
| `cccode models --free` | Uygun ücretsiz modelleri listeler |
| `cccode audit list` / `verify` | Denetim günlüğünü inceler ve doğrular |
| `cccode team list` / `status` | Aracı ekiplerini inceler |
| `cccode db check` / `backup` | Tüm CCcode veritabanlarını denetler ve yedekler |
| `cccode service status` | Arka plan sunucusunu gösterir |
| `cccode upgrade` | İmzalı CCcode akışıyla günceller |
| `cccode run "<mesaj>"` | Kabuktan tek seferlik görev çalıştırır |

Tam komut başvurusu için `cccode --help` çalıştırın.

---

## Belgeler

- **[INSTALLATION.md](INSTALLATION.md)** — kurulum, güncelleme, kaldırma ve kaynaktan derlemenin kesin kılavuzu
- **[docs/cccode/FINAL_PRODUCTION_READINESS.md](docs/cccode/FINAL_PRODUCTION_READINESS.md)** — 2.5.2 sürüm doğrulama kaydı
- **[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)** — upstream ve bağımlılık bildirimleri

## Katkı

[GitHub](https://github.com/aabo5/CCcode) üzerinde sorunlar ve çekme
istekleri memnuniyetle karşılanır. Çekme isteği göndermeden önce
[CONTRIBUTING.md](CONTRIBUTING.md) dosyasını okuyun.

## Lisans ve upstream

CCcode MIT lisansıyla yayımlanır ([LICENSE](LICENSE) dosyasına bakın).
[OpenCode](https://github.com/anomalyco/opencode) 2.5.1 (MIT) çatallamasıdır;
iç `@opencode/*` paket adları uyumluluk için korunur. CCcode bağımsız bir
projedir ve OpenCode ekibiyle ilişkisi yoktur.
