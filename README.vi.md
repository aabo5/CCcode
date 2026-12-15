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

<p align="center"><strong>Agent lập trình AI chỉ dùng mô hình miễn phí.</strong></p>

<p align="center">
  <a href="https://www.npmjs.com/package/cccode-cli"><img alt="Phiên bản npm" src="https://img.shields.io/npm/v/cccode-cli?style=flat-square"></a>
  <a href="https://github.com/aabo5/CCcode/releases/tag/v2.5.5"><img alt="Bản phát hành GitHub" src="https://img.shields.io/github/v/release/aabo5/CCcode?style=flat-square&label=release"></a>
  <a href="https://github.com/aabo5/CCcode/actions/workflows/cccode-check.yml"><img alt="Trạng thái CI" src="https://img.shields.io/github/actions/workflow/status/aabo5/CCcode/cccode-check.yml?style=flat-square&branch=final-readiness&label=CI"></a>
  <img alt="Giấy phép: MIT" src="https://img.shields.io/badge/license-MIT-blue?style=flat-square">
</p>

<p align="center">
  CCcode là bản fork của <a href="https://github.com/anomalyco/opencode">OpenCode</a> 2.5.1 (MIT), bổ sung<br>
  cưỡng chế mô hình miễn phí, checkpoint bền vững, đội đa agent, xác minh dựa trên bằng chứng<br>
  và nhật ký kiểm toán chuỗi băm. Lệnh chính là <code>cccode</code>; các lệnh cũ <code>opencode</code>/<code>opencode2</code> còn lại dưới dạng bí danh tương thích.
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
  <img src=".github/assets/cccode-install.png" alt="Terminal CCcode: cài đặt cccode-cli và chạy các lệnh CCcode" width="860">
</p>

---

## Cài đặt

CCcode được phân phối dưới dạng gói npm **`cccode-cli`** (tên trần `cccode`
không có sẵn trên npm). Nền tảng được hỗ trợ: **Windows x64** và
**Linux x64 (glibc)** trên CPU có AVX2.

### 1. Cài đặt bằng npm (khuyến nghị)

Bạn cần Node.js/npm. Không cần Bun, sao chép kho lưu trữ hay trình biên dịch:
npm chỉ chạy trình cài đặt, trình này xác minh binary nền tảng chạy được
trước khi thay thế.

```bash
npm install -g cccode-cli
```

> [!TIP]
> Trên các phiên bản npm mới nhất, nếu cài đặt cảnh báo các tập lệnh cài đặt
> bị chặn, hãy chạy lại với
> `npm install -g --allow-scripts=cccode-cli cccode-cli`.

### 2. Xác minh cài đặt

```bash
cccode --version   # đầu ra mong đợi: cccode v2.5.5
```

### 3. Chạy CCcode

```bash
cd your-project
cccode
```

Lần chạy đầu tiên, hãy cấu hình một nhà cung cấp có ít nhất một mô hình
**miễn phí**. Các bản dựng production cưỡng chế chỉ chọn mô hình miễn phí:
mô hình trả phí và mô hình không rõ chi phí không đủ điều kiện. Xem các
mô hình đủ điều kiện:

```bash
cccode models --free
cccode models --why provider/model   # giải thích từng quyết định đủ điều kiện
```

### Cách khác: trình cài đặt curl (Linux)

```bash
curl -fsSL https://aabo5.github.io/CCcode/v2/install | bash
```

Cài vào `~/.cccode/bin` và cập nhật qua nguồn cập nhật đã ký của CCcode.
Trên Windows, hãy dùng cách cài bằng npm ở trên.

### Cập nhật và gỡ cài đặt

```bash
cccode upgrade                  # nguồn đã ký (cài bằng npm hoặc curl)
npm install -g cccode-cli@latest
npm uninstall -g cccode-cli     # dữ liệu CCcode của bạn được giữ trừ khi bạn tự xóa
```

### Artifact phát hành và dựng từ mã nguồn

Tải các tarball trình khởi chạy/nền tảng cùng với `SHA256SUMS.txt` và
`provenance.json` từ [bản phát hành v2.5.2 trên GitHub](https://github.com/aabo5/CCcode/releases/tag/v2.5.5),
xác minh tổng kiểm tra rồi cài các tarball bằng npm. Hướng dẫn đầy đủ —
tổng kiểm tra đã xác minh, bảng nền tảng được hỗ trợ, ghi chú lần chạy đầu
tiên và dựng từ mã nguồn — có trong **[INSTALLATION.md](INSTALLATION.md)**.

> [!NOTE]
> Ứng dụng desktop không thuộc bản phát hành CLI ban đầu (trình cài đặt của
> nó vẫn cần ký số/notary production). Hãy dùng CLI ở trên.

---

## Tính năng

- **Chỉ miễn phí, theo thiết kế** — bản dựng production chỉ cho phép mô hình
  có chi phí bằng không đã xác minh; đủ điều kiện, khuyến mãi và từ chối
  được giải thích qua `cccode models --why`.
- **Checkpoint bền vững** — nhật ký tác vụ với phân loại tác dụng phụ và
  khôi phục an toàn thay vì phát lại mù quáng.
- **Đội đa agent** — đồ thị tác vụ phụ thuộc theo cổng, thông điệp đóng khung
  nguồn gốc, cách ly worktree và hợp nhất có cổng.
- **Xác minh dựa trên bằng chứng** — cổng hoàn thành được hỗ trợ bởi bản ghi
  yêu cầu/bằng chứng và dấu vân trạng thái mã.
- **Nhật ký kiểm toán** — dấu vết kiểm toán cục bộ chuỗi băm, với preset
  quyền, che giấu bí mật và dọn dẹp lưu trữ không bao giờ xóa bản ghi kiểm toán.
- **Bộ nhớ dự án** — bản tóm tắt Markdown cục bộ của các phiên đã hoàn thành trong `.cccode/memory/`, tìm kiếm được bằng `cccode memory search`; không cần máy chủ hay đám mây.
- **Cập nhật đã ký** — nguồn cập nhật và trình cài đặt được ký Ed25519 và
  xác minh trước khi áp dụng.

## Lệnh

<p align="center">
  <img src=".github/assets/cccode-help.png" alt="Đầu ra của cccode --help" width="860">
</p>

| Lệnh | Chức năng |
|---|---|
| `cccode models --free` | Liệt kê các mô hình miễn phí đủ điều kiện |
| `cccode audit list` / `verify` | Kiểm tra và xác minh nhật ký kiểm toán |
| `cccode team list` / `status` | Kiểm tra các đội agent |
| `cccode db check` / `backup` | Kiểm tra và sao lưu mọi cơ sở dữ liệu CCcode |
| `cccode service status` | Hiển thị máy chủ nền |
| `cccode upgrade` | Cập nhật qua nguồn đã ký của CCcode |
| `cccode run "<tin nhắn>"` | Chạy tác vụ một lần từ shell |

Chạy `cccode --help` để xem tài liệu lệnh đầy đủ.

---

## Tài liệu

- **[INSTALLATION.md](INSTALLATION.md)** — hướng dẫn chính xác về cài đặt, cập nhật, gỡ cài đặt và dựng từ mã nguồn
- **[docs/cccode/FINAL_PRODUCTION_READINESS.md](docs/cccode/FINAL_PRODUCTION_READINESS.md)** — hồ sơ xác thực bản phát hành 2.5.2
- **[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)** — thông báo upstream và phụ thuộc

## Đóng góp

Issue và pull request được hoan nghênh trên [GitHub](https://github.com/aabo5/CCcode).
Vui lòng đọc [CONTRIBUTING.md](CONTRIBUTING.md) trước khi gửi pull request.

## Giấy phép và upstream

CCcode phát hành theo giấy phép MIT (xem [LICENSE](LICENSE)). Đây là bản fork
của [OpenCode](https://github.com/anomalyco/opencode) 2.5.1 (MIT); tên gói nội bộ
`@opencode/*` được giữ lại để tương thích. CCcode là dự án độc lập, không liên
kết với đội OpenCode.
