# DolphintutorAchievement.sol — Giải thích chi tiết từng dòng

> **Mục tiêu:** Giúp người chưa biết gì về Solidity hay hợp đồng thông minh (smart contract) có thể hiểu hoàn toàn contract này làm gì, tại sao, và hoạt động ra sao.

---

## Mục lục

1. [Tổng quan — Đây là cái gì?](#1-tổng-quan)
2. [Phần 1: Thư viện SVG — Vẽ chứng nhận bằng đồ họa](#2-phần-1-thư-viện-svg)
3. [Phần 2: Hợp đồng chính](#3-phần-2-hợp-đồng-chính)
4. [Luồng hoạt động tổng quát](#4-luồng-hoạt-động-tổng-quát)

---

## 1. Tổng quan

### Đây là cái gì?

`DolphintutorAchievement` là một **hợp đồng thông minh (smart contract)** viết bằng ngôn ngữ **Solidity**, chạy trên blockchain (như Ethereum). Nó dùng để **phát hành chứng nhận thành tích học tập dưới dạng NFT (Non-Fungible Token)**.

Nói đơn giản: Khi một học viên hoàn thành một khoá học, đạt streak học tập, hoặc tích lũy đủ giờ học trên nền tảng DolphinTutor, hệ thống sẽ mint (tạo ra) một **NFT chứng nhận** gắn với địa chỉ ví của họ. NFT này tồn tại vĩnh viễn trên blockchain, không thể sửa đổi hay chuyển nhượng.

### Ba loại chứng nhận

| Loại | Tên hiển thị | Ý nghĩa |
|------|-------------|---------|
| `THE_GRIND` | 🔥 THE GRIND | Thưởng cho học viên tích lũy nhiều giờ học |
| `UNBROKEN` | ⚡ UNBROKEN | Thưởng cho học viên duy trì streak học tập liên tục |
| `VOYAGE_COMPLETE` | 🌟 VOYAGE COMPLETE | Thưởng khi hoàn thành một khoá học |

### Cấu trúc file

```
DolphintutorAchievement.sol
├── Dòng 1-9      : Khai báo license và import thư viện
├── Dòng 12-159   : THƯ VIỆN DolphintutorSVG — tạo hình ảnh chứng nhận (SVG)
├── Dòng 163-620  : HỢP ĐỒNG CHÍNH — logic phát hành, lưu trữ, truy vấn NFT
```

---

## 2. Phần 1: Thư viện SVG

### Header — Khai báo và License

```1:2:solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;
```

| Dòng | Giải thích |
|------|-----------|
| `// SPDX-License-Identifier: MIT` | Khai báo contract này dùng **giấy phép MIT** — cho phép ai cũng được xem, sử dụng, sửa đổi code. Đây là comment ghi chú license. |
| `pragma solidity ^0.8.20;` | Yêu cầu **phiên bản Solidity tối thiểu 0.8.20** để compile. Dấu `^` nghĩa là "0.8.20 trở lên". Mỗi phiên bản Solidity có cú pháp và tính năng khác nhau. |

### Import thư viện từ OpenZeppelin

```4:8:solidity
import "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import "@openzeppelin/contracts/token/ERC721/IERC721.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/Base64.sol";
import "@openzeppelin/contracts/utils/Strings.sol";
```

OpenZeppelin là **thư viện chuẩn** được cộng đồng Solidity tin dùng, cung cấp các contract đã được kiểm tra bảo mật kỹ lưỡng.

| Import | Mục đích |
|--------|---------|
| `ERC721.sol` | **Lớp cha (base class)** cho NFT. Cung cấp sẵn các hàm như `balanceOf`, `ownerOf`, `transferFrom`, và hook `tokenURI`. Không phải viết lại từ đầu. |
| `IERC721.sol` | **Interface (giao diện)** — khai báo danh sách hàm mà mọi NFT contract phải có. Dùng cho type-checking và polymorphism. |
| `Ownable.sol` | Cơ chế **sở hữu contract** — chỉ chủ sở hữu (owner) mới được thực hiện một số thao tác nhạy cảm (ví dụ: thay đổi authorized issuer). |
| `Base64.sol` | Mã hoá dữ liệu theo chuẩn **Base64** — dùng để đóng gói metadata NFT (JSON + SVG) thành một chuỗi duy nhất để lưu trong `tokenURI`. |
| `Strings.sol` | Hàm tiện ích xử lý chuỗi — đặc biệt quan trọng vì Solidity không có kiểu string mạnh. Dùng để convert số sang chuỗi (`.toString()`). |

### Khai báo thư viện

```12:13:solidity
library DolphintutorSVG {
    using Strings for uint256;
```

| Dòng | Giải thích |
|------|-----------|
| `library DolphintutorSVG` | Khai báo một **thư viện** tên `DolphintutorSVG`. Thư viện trong Solidity giống như một bộ hàm tiện ích — không có state riêng, không lưu trữ dữ liệu. Lý do dùng thư viện ở đây: SVG code dài, nếu đặt trong contract chính sẽ vượt quá **giới hạn 24KB** của một contract trên Ethereum. Tách ra thư viện giúp giảm kích thước deployment. |
| `using Strings for uint256;` | "Áp dụng hàm của Strings cho kiểu `uint256`". Sau dòng này, ta có thể gọi `uint256(123).toString()` thay vì `Strings.toString(uint256(123))`. |

### Enum — Định nghĩa các loại chứng nhận

```15:solidity
enum CertType { THE_GRIND, UNBROKEN, VOYAGE_COMPLETE }
```

**Enum** (enumeration) là kiểu dữ liệu liệt kê — đặt tên cho các giá trị số. Ở đây:
- `THE_GRIND` = `0`
- `UNBROKEN` = `1`
- `VOYAGE_COMPLETE` = `2`

Lợi ích: Code dễ đọc hơn nhiều so với dùng số thuần.

### Hàm chính của thư viện — `buildSVG`

```17:33:solidity
    function buildSVG(
        CertType    certType,
        string memory certId,
        string memory learnerName,
        string memory learnerEmail,
        string memory bodyLine1,
        string memory bodyLine2,
        uint256     tokenId
    ) external pure returns (string memory) {
        return string(abi.encodePacked(
            _header(certType),
            _dolphin(),
            _titles(certType, certId),
            _body(certType, bodyLine1, bodyLine2),
            _footer(learnerName, learnerEmail, tokenId)
        ));
    }
```

| Thành phần | Giải thích |
|-----------|-----------|
| `external pure` | **Visibility:** `external` = chỉ gọi từ bên ngoài contract (không gọi nội bộ). **pure** = không đọc hay ghi blockchain state — hoàn toàn tính toán từ tham số đầu vào. |
| `string memory` | Tất cả tham số kiểu string được lưu vào **memory** (bộ nhớ tạm thời) vì string trong Solidity là kiểu reference. |
| `abi.encodePacked(...)` | Ghép nhiều chuỗi/giá trị lại thành **một chuỗi bytes duy nhất** một cách hiệu quả (không có padding). Kết quả được cast sang `string` để trả về. |
| `_header`, `_dolphin()`, `_titles()`, `_body()`, `_footer()` | 5 hàm private bên trong thư viện, mỗi hàm tạo một phần khác nhau của hình SVG. Tất cả đều là `private` nên chỉ thư viện này gọi được. |

**Kết quả:** Một chuỗi SVG hoàn chỉnh — một tấm chứng nhận điện tử có hình dolphin, tiêu đề, nội dung, footer.

### Header — định nghĩa màu sắc và nền

```37:68:solidity
    function _header(CertType t) private pure returns (string memory) {
        return string(abi.encodePacked(_headerDefs(t), _headerBg(t)));
    }

    function _headerDefs(CertType t) private pure returns (string memory) {
        (string memory c1, string memory c2,
         string memory acc0, string memory acc1) = _colors(t);
        return string(abi.encodePacked(
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 680 300"><defs>',
            '<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">',
            '<stop offset="0%" stop-color="', c1, '"/>',
            '<stop offset="100%" stop-color="', c2, '"/></linearGradient>',
            '<linearGradient id="acc" x1="0" y1="0" x2="1" y2="0">',
            '<stop offset="0%" stop-color="', acc0, '"/>',
            '<stop offset="100%" stop-color="', acc1, '" stop-opacity="0.4"/></linearGradient>',
            '<linearGradient id="sh" x1="0" y1="0" x2="0" y2="1">',
            '<stop offset="0%" stop-color="', acc0, '" stop-opacity="0.18"/>',
            '<stop offset="100%" stop-color="', acc1, '" stop-opacity="0"/></linearGradient>',
            '</defs>'
        ));
    }

    function _headerBg(CertType t) private pure returns (string memory) {
        string memory glow = t == CertType.THE_GRIND ? "#7c3aed"
            : t == CertType.UNBROKEN ? "#b45309" : "#065f46";
        return string(abi.encodePacked(
            '<rect width="680" height="300" rx="16" fill="url(#bg)"/>',
            '<ellipse cx="90" cy="60" rx="120" ry="80" fill="', glow, '" opacity="0.13"/>',
            '<rect x="5" y="5" width="670" height="290" rx="13" fill="none" stroke="url(#acc)" stroke-width="1.2"/>',
            '<rect x="14" y="14" width="652" height="272" rx="9" fill="none" stroke="url(#acc)" stroke-width="0.35" opacity="0.2"/>'
        ));
    }
```

| Hàm | Giải thích |
|-----|-----------|
| `_header` | Hàm điều phối — gọi hai hàm con và ghép kết quả lại |
| `_headerDefs` | Tạo phần `<defs>` của SVG — nơi khai báo **linear gradients** (chuyển màu tuyến tính). Có 3 gradient: `bg` (nền), `acc` (viền accent), `sh` (shadow). Gradient được gán `id` để có thể tái sử dụng trong SVG bằng `url(#id)`. |
| `_headerBg` | Vẽ hình nền chính: hình chữ nhật bo góc (`rx` = border-radius), một vòng tròn glow mờ tạo hiệu ứng ánh sáng, hai đường viền trang nhã. **Mỗi loại chứng nhận có màu glow riêng:** Tím (#7c3aed) cho THE_GRIND, cam (#b45309) cho UNBROKEN, xanh lá (#065f46) cho VOYAGE. |

### Dolphin — Hình con cá heo

```72:86:solidity
    function _dolphin() private pure returns (string memory) {
        return string(abi.encodePacked(
            '<g transform="translate(38,58) scale(0.85)">',
            '<ellipse cx="32" cy="42" rx="28" ry="13" fill="#4fc3f7" opacity="0.88"/>',  // thân
            '<ellipse cx="52" cy="38" rx="13" ry="11" fill="#4fc3f7"/>',                  // đầu
            '<path d="M63 38 Q77 34 75 40 Q70 46 63 42 Z" fill="#81d4fa"/>',              // mũi/vây đuôi
            '<path d="M35 27 Q42 10 48 23 Z" fill="#29b6f6"/>',                            // vây lưng
            '<path d="M6 38 Q-3 29 2 43 Q-3 55 6 50 Z" fill="#29b6f6"/>',                 // đuôi
            '<ellipse cx="40" cy="47" rx="19" ry="6" fill="#81d4fa" opacity="0.35"/>',   // bụng sáng
            '<circle cx="56" cy="35" r="2.2" fill="#0a2744"/>',                            // mắt đen
            '<circle cx="57" cy="34" r="0.8" fill="#fff" opacity="0.9"/>',                 // mắt trắng (highlight)
            '<circle cx="82" cy="30" r="2.5" fill="none" stroke="#4fc3f7" opacity="0.5"/>',  // bọt sóng 1
            '<circle cx="86" cy="23" r="1.5" fill="none" stroke="#81d4fa" opacity="0.4"/>',  // bọt sóng 2
            '<circle cx="84" cy="16" r="1" fill="none" stroke="#81d4fa" opacity="0.3"/>'   // bọt sóng 3
            '</g>'
        ));
    }
```

**SVG path notation:**
- `<ellipse>` — hình elip (bầu dục)
- `<path>` — hình tự do qua toạ độ, `d` chứa lệnh: `M` = move to, `Q` = quadratic bezier (đường cong), `Z` = close path
- `<circle>` — hình tròn, `cx/cy` = tâm, `r` = bán kính
- `<g transform="...">` — nhóm phần tử, `translate` = di chuyển, `scale` = phóng to/thu nhỏ
- Màu sắc: `#4fc3f7` là xanh dương nhạt (màu dolphin), `#81d4fa` là xanh dương sáng hơn

### Titles — Tiêu đề chứng nhận

```90:110:solidity
    function _titles(CertType t, string memory certId) private pure returns (string memory) {
        string memory accColor = t == CertType.THE_GRIND ? "#a78bfa"
            : t == CertType.UNBROKEN ? "#fbbf24" : "#6ee7b7";
        string memory idColor  = t == CertType.THE_GRIND ? "#d8b4fe"
            : t == CertType.UNBROKEN ? "#fde68a" : "#a7f3d0";
        string memory emoji    = t == CertType.THE_GRIND ? "&#128293;"
            : t == CertType.UNBROKEN ? "&#9889;" : "&#127750;";
        string memory label    = t == CertType.THE_GRIND ? "THE GRIND"
            : t == CertType.UNBROKEN ? "UNBROKEN" : "VOYAGE COMPLETE";

        return string(abi.encodePacked(
            '<text x="400" y="34" font-family="Georgia,serif" font-size="9.5" fill="', accColor,
            '" text-anchor="middle" letter-spacing="4" opacity="0.9">D O L P H I N T U T O R</text>',
            '<text x="400" y="70" font-family="Georgia,serif" font-size="26" fill="#ffffff"',
            ' text-anchor="middle" font-weight="bold">', emoji, '  ', label, '</text>',
            '<rect x="320" y="78" width="160" height="20" rx="10" fill="url(#acc)" opacity="0.1"/>',
            '<rect x="320" y="78" width="160" height="20" rx="10" fill="none" stroke="url(#acc)" stroke-width="0.6" opacity="0.5"/>',
            '<text x="400" y="92" font-family="Courier New,monospace" font-size="10" fill="', idColor,
            '" text-anchor="middle" letter-spacing="1.5">', certId, '</text>'
        ));
    }
```

| Thành phần | Giải thích |
|-----------|-----------|
| **Toán tử ba ngôi (`? :`)** | `a ? b : c` — nếu `a` đúng thì trả `b`, sai thì trả `c`. Ở đây dùng để chọn màu/emoji/label theo `CertType`. |
| HTML entities | `&#128293;` = 🔥, `&#9889;` = ⚡, `&#127750;` = 🌟 — mã Unicode của emoji |
| `<text>` với `text-anchor="middle"` | Căn giữa text theo toạ độ x được chỉ định |
| `letter-spacing="4"` | Giãn cách các chữ cái — tạo hiệu ứng đẹp cho "D O L P H I N T U T O R" |
| `<rect>` | Hai hình chữ nhật bo tròn làm nền (một filled mờ, một chỉ viền) bao quanh mã chứng nhận |
| `font-family` | Dòng chính dùng **Georgia (serif)** — phong cách truyền thống, sang trọng. Mã chứng nhận dùng **Courier New (monospace)** — phong cách code/serial number |

### Body — Nội dung chính (phần thưởng/số liệu)

```114:123:solidity
    function _body(CertType t, string memory line1, string memory line2) private pure returns (string memory) {
        bool wide = (t == CertType.VOYAGE_COMPLETE);
        string memory rx = wide ? 'x="178" y="108" width="264" height="70"'
                                : 'x="200" y="108" width="240" height="66"';
        return string(abi.encodePacked(
            '<rect ', rx, ' rx="14" fill="url(#sh)"/>',
            '<rect ', rx, ' rx="14" fill="none" stroke="url(#acc)" stroke-width="0.8" opacity="0.55"/>',
            line1, line2
        ));
    }
```

`line1` và `line2` là **chuỗi SVG đã được tạo sẵn từ contract chính** (dòng 445-483) và truyền vào. Hàm này chỉ bọc chúng trong một `<rect>` có shadow và viền.

- **VOYAGE_COMPLETE** cần khung rộng hơn vì hiển thị tên khoá học (dài hơn số giờ hay streak).

### Footer — Thông tin người học

```127:147:solidity
    function _footer(
        string memory name,
        string memory email,
        uint256 tokenId
    ) private pure returns (string memory) {
        return string(abi.encodePacked(
            '<line x1="60" y1="198" x2="292" y2="198" stroke="url(#acc)" stroke-width="0.4" opacity="0.3"/>',
            '<circle cx="320" cy="198" r="2.5" fill="url(#acc)" opacity="0.4"/>',
            '<line x1="348" y1="198" x2="620" y2="198" stroke="url(#acc)" stroke-width="0.4" opacity="0.3"/>',
            '<text x="320" y="222" font-family="Georgia,serif" font-size="15" fill="#f1f5f9"',
            ' text-anchor="middle" font-weight="bold">', name, '</text>',
            '<text x="320" y="239" font-family="Georgia,serif" font-size="10.5" fill="#6b7280"',
            ' text-anchor="middle">', email, '</text>',
            '<text x="320" y="267" font-family="Georgia,serif" font-size="8.5" fill="#374151"',
            ' text-anchor="middle">This certifies outstanding learning achievement</text>',
            '<text x="320" y="281" font-family="Georgia,serif" font-size="8" fill="#374151"',
            ' text-anchor="middle">&#183; Verified on-chain &#183; Non-transferable &#183;</text>',
            '<text x="660" y="291" font-family="Courier New,monospace" font-size="8.5" fill="url(#acc)"',
            ' text-anchor="end" opacity="0.45">Token #', tokenId.toString(), '</text></svg>'
        ));
    }
```

- **Hai đường kẻ + chấm tròn ở giữa** tượng trưng cho chữ ký / đường kẻ trên chứng nhận giấy
- **Token #** ở góc phải dưới — số thứ tự NFT trên blockchain
- `tokenId.toString()` — dùng thư viện `Strings` để convert số thành chuỗi

### Color helper — Bảng màu theo loại chứng nhận

```151:158:solidity
    function _colors(CertType t) private pure returns (
        string memory c1, string memory c2,
        string memory acc0, string memory acc1
    ) {
        if (t == CertType.THE_GRIND) return ("#120720","#241152","#d08ef8","#9333ea");
        if (t == CertType.UNBROKEN)  return ("#030d1a","#0a2240","#fcd34d","#d97706");
        return ("#021410","#063d28","#6ee7b7","#059669");
    }
```

| CertType | c1 (nền trên) | c2 (nền dưới) | acc0 (viền sáng) | acc1 (viền mờ) |
|----------|-------------|-------------|-----------------|--------------|
| THE_GRIND | #120720 (tím đậm) | #241152 (tím nhạt) | #d08ef8 (tím sáng) | #9333ea (tím) |
| UNBROKEN | #030d1a (xanh đen) | #0a2240 (xanh navy) | #fcd34d (vàng sáng) | #d97706 (vàng cam) |
| VOYAGE_COMPLETE | #021410 (xanh lá đậm) | #063d28 (xanh lá nhạt) | #6ee7b7 (xanh lá sáng) | #059669 (xanh lá) |

---

## 3. Phần 2: Hợp đồng chính

### Khai báo contract

```163:168:solidity
/// @title  DolphintutorAchievement
/// @notice 3 loại chứng nhận: THE GRIND / UNBROKEN / VOYAGE COMPLETE
/// @dev    v4: custom errors + struct packing + batch mint + SVG library
contract DolphintutorAchievement is ERC721, Ownable {

    using Strings for uint256;
```

| Thành phần | Giải thích |
|-----------|-----------|
| `/// @title` | NatSpec comment — documentation cho developer (hiển thị khi verify contract) |
| `/// @notice` | NatSpec comment — mô tả ngắn gọn chức năng contract |
| `/// @dev` | NatSpec comment — ghi chú dành cho developer, version notes |
| `contract DolphintutorAchievement is ERC721, Ownable` | Contract kế thừa từ **2 lớp cha**: `ERC721` (NFT) và `Ownable` (sở hữu). Đây là **multi-inheritance** trong Solidity. |
| `using Strings for uint256;` | Áp dụng thư viện Strings cho kiểu uint256 ở cấp contract (khác với thư viện, ở đây dùng cho mọi hàm trong contract). |

### Custom Errors — Xử lý lỗi hiệu quả

```170:182:solidity
    error NotAuthorized();
    error ZeroAddress();
    error ZeroIssuer();
    error EmptyName(uint256 index);
    error EmptyCourseName(uint256 index);
    error ZeroStudyHours(uint256 index);
    error ZeroStreakDays(uint256 index);
    error InvalidDateRange(uint256 index);
    error TokenNotExist(uint256 tokenId);
    error BatchTooLarge(uint256 got, uint256 max);
    error NonTransferable();
```

**Solidity 0.8.x** giới thiệu **custom errors** thay thế cho `require()` messages:

| Cách cũ (`require`) | Cách mới (`error`) |
|--------------------|-------------------|
| `require(condition, "Error message string")` | `if (!condition) revert ErrorName();` |
| Tốn gas để lưu string message | Chỉ lưu 4 bytes selector → **tiết kiệm gas** |
| Không có tham số | Có thể truyền thêm thông tin (index, giá trị) |

Ví dụ: `EmptyName(3)` → "Lỗi: tên học viên thứ 3 bị rỗng". Việc truyền `index` giúp frontend xác định chính xác dòng lỗi trong batch.

### Enum trong contract

```186:187:solidity
    enum CertType   { THE_GRIND, UNBROKEN, VOYAGE_COMPLETE }
    enum PeriodType { DAILY, WEEKLY, MONTHLY, CUSTOM }
```

- `CertType` — loại chứng nhận (đã có bản trong library, bản này trong contract để dùng cho state)
- `PeriodType` — loại khoảng thời gian học tập: DAILY (0), WEEKLY (1), MONTHLY (2), CUSTOM (3)

### Structs — Cấu trúc dữ liệu

```191:220:solidity
    struct LearnerInfo { string name; string email; }

    struct GrindData {
        uint32     studyHours;
        uint32     rank;
        PeriodType periodType;
        string     periodLabel;
    }

    struct UnbrokenData {
        uint64 startDate;
        uint64 endDate;
        uint32 streakDays;
    }

    struct VoyageData {
        uint64 completedAt;
        string courseName;
    }

    struct Achievement {
        address      learner;
        CertType     certType;
        uint64       issuedAt;
        LearnerInfo  info;
        string       certId;
        GrindData    grind;
        UnbrokenData unbroken;
        VoyageData   voyage;
    }
```

**Struct** là kiểu dữ liệu tự định nghĩa — gom nhiều biến liên quan lại thành một nhóm.

| Struct | Giải thích |
|--------|-----------|
| `LearnerInfo` | Thông tin cơ bản: tên và email học viên |
| `GrindData` | Dữ liệu cho chứng nhận THE_GRIND: số giờ học, thứ hạng, loại khoảng thời gian |
| `UnbrokenData` | Dữ liệu cho UNBROKEN: ngày bắt đầu streak, ngày kết thúc, số ngày liên tục |
| `VoyageData` | Dữ liệu cho VOYAGE: ngày hoàn thành khoá học, tên khoá học |
| `Achievement` | **Union struct** — chứa TẤT CẢ các trường cho cả 3 loại chứng nhận. Tuỳ loại, chỉ một số trường được sử dụng. |

**Tại sao dùng uint32, uint64 thay vì uint256?**

Đây là **struct packing** — kỹ thuật tiết kiệm gas:

```
uint256    = 32 bytes = 256 bits
uint64     = 8 bytes  = 64 bits   ← tối ưu cho timestamp (đủ lớn cho timestamp Unix)
uint32     = 4 bytes  = 32 bits   ← tối ưu cho số giờ học, rank (không cần quá 4 tỷ)
```

Solidity pack các biến nhỏ (< 32 bytes) vào **cùng một slot storage** nếu có thể. Ví dụ: `uint64 startDate + uint64 endDate + uint32 streakDays` = 20 bytes, fit trong một slot (32 bytes). Điều này giảm chi phí gas đọc/ghi.

### State Variables — Biến trạng thái (lưu trên blockchain)

```222:233:solidity
    mapping(uint256 => Achievement) public achievements;
    mapping(address => uint256[])   public learnerAchievements;

    uint64 private _grindCount;
    uint64 private _unbrokenCount;
    uint64 private _voyageCount;
    uint64 private _tokenCounter;

    address public authorizedIssuer;
    uint256 public constant MAX_BATCH = 50;
```

| Biến | Kiểu | Giải thích |
|------|------|-----------|
| `achievements` | `mapping(uint256 => Achievement)` | **Mapping** = dictionary/hashtable. `achievements[5]` trả về Achievement của token ID #5. Mỗi NFT minted ra đều có một entry ở đây. |
| `learnerAchievements` | `mapping(address => uint256[])` | Map từ địa chỉ ví → danh sách token IDs của người đó. Dùng để truy vấn "Học viên A có những chứng nhận gì?". |
| `_grindCount`, `_unbrokenCount`, `_voyageCount` | `uint64 private` | Bộ đếm riêng cho mỗi loại chứng nhận. Dùng để tạo mã chứng nhận tuần tự (VD: GRND-00001, UNBR-00001). `private` = không đọc trực tiếp từ bên ngoài, chỉ qua getter. |
| `_tokenCounter` | `uint64 private` | Bộ đếm tổng số NFT đã mint. Tăng 1 mỗi khi mint thành công. |
| `authorizedIssuer` | `address public` | Địa chỉ ví của **issuer được ủy quyền** — thường là contract backend hoặc oracle. Chỉ issuer này (và owner) mới được phát hành chứng nhận. |
| `MAX_BATCH = 50` | `uint256 public constant` | Hằng số — giới hạn số lượng học viên trong một batch mint. 50 là con số an toàn để tránh block gas limit. |

**Từ khoá `public`:**
- Khi state variable được đánh dấu `public`, Solidity tự động tạo một **getter function** cho nó. Ví dụ: `function authorizedIssuer() external view returns (address)`.
- Ngược lại, `private` / không có keyword thì cần tự viết getter nếu cần truy vấn.

### Events — Ghi nhận sự kiện

```237:244:solidity
    event AchievementIssued(
        uint256 indexed tokenId,
        address indexed learner,
        CertType        certType,
        string          certId,
        string          learnerName
    );
    event IssuerUpdated(address indexed newIssuer);
```

**Event** là cách contract "ghi log" trên blockchain. Dữ liệu event được lưu trong **receipt** của transaction, có thể đọc bằng frontend/backend qua Web3.

| Keyword | Giải thích |
|---------|-----------|
| `indexed` | Tham số được **index** — cho phép lọc/logic bằng this parameter khi subscribe event. Tối đa 3 indexed parameters vì Ethereum giới hạn. Các tham số không indexed vẫn lưu nhưng không search được bằng filter. |
| `certType CertType` | Không có `indexed` nhưng vẫn lưu trong log. `CertType` là enum → tự động encode dưới dạng uint8. |

### Modifier — Kiểm tra quyền truy cập

```248:252:solidity
    modifier onlyIssuer() {
        if (msg.sender != authorizedIssuer && msg.sender != owner())
            revert NotAuthorized();
        _;
    }
```

**Modifier** là một "bộ lọc" chạy TRƯỚC khi hàm được thực thi.

```
modifier onlyIssuer() {
    // Bước 1: Kiểm tra điều kiện
    if (msg.sender != authorizedIssuer && msg.sender != owner())
        revert NotAuthorized();
    // Bước 2: _; placeholder — chỗ hàm chính sẽ được chèn vào
    _;
}
```

| Thành phần | Giải thích |
|-----------|-----------|
| `msg.sender` | **Biến global** trong Solidity — địa chỉ ví của người đang gọi hàm |
| `owner()` | Hàm từ contract `Ownable` — trả về địa chỉ chủ sở hữu contract |
| `&&` | Toán tử AND — cả hai điều kiện phải sai thì mới revert |
| `_;` | **Placeholder** — nơi code của hàm sẽ được chèn vào sau kiểm tra modifier |

Luồng: Gọi `issueGrind()` → modifier `onlyIssuer` chạy → kiểm tra `msg.sender` → nếu OK → chạy code `issueGrind` → nếu không → revert `NotAuthorized()`.

### Constructor — Khởi tạo contract

```256:262:solidity
    constructor(address initialOwner, address _issuer)
        ERC721("Dolphintutor Achievement", "DTACH")
        Ownable(initialOwner)
    {
        if (_issuer == address(0)) revert ZeroIssuer();
        authorizedIssuer = _issuer;
    }
```

| Thành phần | Giải thích |
|-----------|-----------|
| `constructor` | Hàm chạy **MỘT LẦN DUY NHẤT** khi contract được deploy lên blockchain |
| `ERC721("Dolphintutor Achievement", "DTACH")` | Gọi constructor của ERC721, truyền **token name** ("Dolphintutor Achievement") và **token symbol** ("DTACH") — dùng trong các marketplace như OpenSea |
| `Ownable(initialOwner)` | Thiết lập chủ sở hữu contract = `initialOwner` |
| `address(0)` | Địa chỉ zero — tượng trưng cho "không có gì". Kiểm tra `== address(0)` để đảm bảo không ai truyền địa chỉ null |
| `authorizedIssuer = _issuer` | Lưu địa chỉ issuer được phép mint |

### Các hàm phát hành đơn lẻ (Single Issue)

```266:299:solidity
    function issueGrind(
        address learner, string calldata learnerName, string calldata learnerEmail,
        PeriodType periodType, string calldata periodLabel,
        uint256 studyHours, uint256 rank
    ) external onlyIssuer returns (uint256) {
        if (learner == address(0))          revert ZeroAddress();
        if (bytes(learnerName).length == 0) revert EmptyName(0);
        if (studyHours == 0)                revert ZeroStudyHours(0);
        return _issueGrindInner(learner, learnerName, learnerEmail,
            periodType, periodLabel, uint32(studyHours), uint32(rank));
    }

    function issueUnbroken(
        address learner, string calldata learnerName, string calldata learnerEmail,
        uint256 startDate, uint256 endDate, uint256 streakDays
    ) external onlyIssuer returns (uint256) {
        if (learner == address(0))          revert ZeroAddress();
        if (bytes(learnerName).length == 0) revert EmptyName(0);
        if (streakDays == 0)                revert ZeroStreakDays(0);
        if (endDate < startDate)            revert InvalidDateRange(0);
        return _issueUnbrokenInner(learner, learnerName, learnerEmail,
            uint64(startDate), uint64(endDate), uint32(streakDays));
    }

    function issueVoyage(
        address learner, string calldata learnerName, string calldata learnerEmail,
        string calldata courseName, uint256 completedAt
    ) external onlyIssuer returns (uint256) {
        if (learner == address(0))          revert ZeroAddress();
        if (bytes(learnerName).length == 0) revert EmptyName(0);
        if (bytes(courseName).length == 0)  revert EmptyCourseName(0);
        return _issueVoyageInner(learner, learnerName, learnerEmail, courseName,
            uint64(completedAt > 0 ? completedAt : block.timestamp));
    }
```

| Thành phần | Giải thích |
|-----------|-----------|
| `external` | Gọi từ bên ngoài contract (từ frontend, backend, oracles) |
| `onlyIssuer` | Modifier — kiểm tra quyền issuer trước khi chạy |
| `calldata` vs `memory` | `calldata` = vùng read-only cho tham số đầu vào (tiết kiệm gas hơn memory). `memory` = có thể modify trong hàm. Luôn dùng `calldata` cho tham số đầu vào khi không cần modify. |
| `bytes(str).length == 0` | Cách kiểm tra string rỗng trong Solidity. Không thể so sánh `""` trực tiếp nên phải cast sang `bytes`. |
| `uint32(studyHours)`, `uint64(startDate)` | **Downcast** — chuyển uint256 (mặc định) sang uint32/uint64 để fit vào struct đã được pack. |

**Điểm khác biệt giữa 3 hàm:**

| Hàm | Tham số đặc thù | Validation đặc biệt |
|-----|----------------|-------------------|
| `issueGrind` | `studyHours`, `rank`, `periodType`, `periodLabel` | Kiểm tra `studyHours > 0` |
| `issueUnbroken` | `startDate`, `endDate`, `streakDays` | Kiểm tra `endDate >= startDate` |
| `issueVoyage` | `courseName`, `completedAt` | Nếu `completedAt == 0` → dùng `block.timestamp` (thời gian hiện tại trên blockchain) |

### Batch Issue — Phát hành nhiều cùng lúc

```303:351:solidity
    function issueGrindBatch(
        address[] calldata learners, string[] calldata names, string[] calldata emails,
        PeriodType periodType, string[] calldata labels,
        uint256[] calldata hoursArr, uint256[] calldata rankArr
    ) external onlyIssuer returns (uint256[] memory ids) {
        uint256 n = learners.length;
        if (n > MAX_BATCH) revert BatchTooLarge(n, MAX_BATCH);
        ids = new uint256[](n);
        for (uint256 i; i < n; ++i) {
            if (learners[i] == address(0))       revert ZeroAddress();
            if (bytes(names[i]).length == 0)     revert EmptyName(i);
            if (hoursArr[i] == 0)                revert ZeroStudyHours(i);
            ids[i] = _issueGrindInner(learners[i], names[i], emails[i],
                periodType, labels[i], uint32(hoursArr[i]), uint32(rankArr[i]));
        }
    }
```

| Thành phần | Giải thích |
|-----------|-----------|
| `address[] calldata` | Mảng địa chỉ — tham số truyền vào một danh sách thay vì một giá trị |
| `new uint256[](n)` | Cấp phát mảng memory động với `n` phần tử — để lưu kết quả trả về |
| `for (uint256 i; i < n; ++i)` | Vòng lặp từ 0 đến n-1. `++i` vs `i++` trong Solidity: `++i` trả về giá trị sau khi tăng, `i++` trả về giá trị trước. Trong vòng for, `++i` thường được ưu tiên vì gas efficient hơn. |
| `revert BatchTooLarge(n, MAX_BATCH)` | Nếu array quá 50 phần tử → revert với lỗi chứa cả số hiện tại và giới hạn |

**Gas consideration:** Batch minting tiết kiệm gas hơn gọi 50 lần single mint riêng biệt vì:
1. Chia sẻ fixed cost của một transaction (base fee)
2. Đọc storage ít hơn (batch operations)
3. Một lần emit event thay vì nhiều lần

### Hàm nội bộ minting

```355:412:solidity
    function _issueGrindInner(
        address learner, string memory name, string memory email,
        PeriodType pType, string memory pLabel, uint32 studyHours_, uint32 rank
    ) internal returns (uint256 id) {
        id = _mintCore(learner, name, email, CertType.THE_GRIND,
            _makeCertId("GRND", ++_grindCount));
        GrindData storage g = achievements[id].grind;
        g.studyHours = studyHours_; g.rank = rank;
        g.periodType = pType; g.periodLabel = pLabel;
    }

    function _mintCore(
        address learner, string memory name, string memory email,
        CertType ctype, string memory certId
    ) internal returns (uint256 id) {
        id = ++_tokenCounter;
        Achievement storage a = achievements[id];
        a.learner = learner; a.certType = ctype;
        a.certId  = certId;  a.issuedAt = uint64(block.timestamp);
        a.info.name = name;  a.info.email = email;
        learnerAchievements[learner].push(id);
        _safeMint(learner, id);
        emit AchievementIssued(id, learner, ctype, certId, name);
    }

    function _makeCertId(string memory code, uint64 seq) internal pure returns (string memory) {
        return string(abi.encodePacked("DT-", code, "-", _pad5(uint256(seq))));
    }

    function _pad5(uint256 n) internal pure returns (string memory) {
        bytes memory b = bytes(n.toString());
        if (b.length >= 5) return string(b);
        bytes memory p = new bytes(5);
        uint256 off = 5 - b.length;
        for (uint256 i = 0; i < 5; i++) p[i] = i < off ? bytes1("0") : b[i - off];
        return string(p);
    }
```

| Hàm | Giải thích |
|-----|-----------|
| `_issueGrindInner` | Hàm `internal` — chỉ gọi được từ bên trong contract này hoặc contract kế thừa. Tạo Grind achievement bằng cách gọi `_mintCore` (phần chung) rồi set thêm Grind-specific fields. |
| `internal` vs `private` | `internal` = chỉ gọi được trong contract này và contract con kế thừa. `private` = chỉ gọi được trong contract này, KHÔNG kế thừa được. Dùng `internal` để các contract con có thể override/reuse logic. |
| `_mintCore` | **Hạt nhân minting** — tăng counter, gán dữ liệu vào storage, gọi `_safeMint`, emit event. Tất cả 3 loại chứng nhận đều dùng chung hàm này. |
| `++_grindCount` | **Pre-increment** — tăng `_grindCount` lên 1 rồi trả về giá trị mới. Dùng để tạo certId tuần tự: GRND-00001, GRND-00002... |
| `_safeMint(learner, id)` | Gọi từ ERC721 — mint NFT và gửi đến `learner`. `_safeMint` thêm kiểm tra: nếu `learner` là contract, phải implement `onERC721Received` — tránh gửi NFT đến contract không hỗ trợ (NFT sẽ bị "mắc kẹt"). |
| `learnerAchievements[learner].push(id)` | Thêm token ID vào danh sách achievements của học viên đó |
| `_makeCertId("GRND", seq)` | Tạo mã: "DT-GRND-" + số đã pad → "DT-GRND-00001" |
| `_pad5` | Đệm số thành 5 chữ số bằng số 0 phía trước: `1` → `00001`, `123` → `00123`. Đảm bảo tất cả certId có cùng format. |

### tokenURI — Trả về metadata NFT

```416:442:solidity
    function tokenURI(uint256 tokenId) public view override returns (string memory) {
        if (_ownerOf(tokenId) == address(0)) revert TokenNotExist(tokenId);
        Achievement storage a = achievements[tokenId];

        (string memory line1, string memory line2) = _buildBodyLines(tokenId);

        string memory svg = DolphintutorSVG.buildSVG(
            DolphintutorSVG.CertType(uint8(a.certType)),
            a.certId, a.info.name, a.info.email,
            line1, line2, tokenId
        );

        string memory json = string(abi.encodePacked(
            '{"name":"',         _certName(tokenId), '",',
            '"description":"',   _certDesc(a.certType), '",',
            '"cert_id":"',       a.certId, '",',
            '"learner_name":"',  a.info.name, '",',
            '"learner_email":"', a.info.email, '",',
            '"attributes":',     _buildAttrs(tokenId), ',',
            '"image":"data:image/svg+xml;base64,', Base64.encode(bytes(svg)), '"}'
        ));

        return string(abi.encodePacked(
            "data:application/json;base64,",
            Base64.encode(bytes(json))
        ));
    }
```

Đây là **hàm quan trọng nhất** của NFT contract — mỗi NFT cần có `tokenURI` để marketplace (OpenSea, Blur...) và ứng dụng đọc được metadata.

| Bước | Code | Giải thích |
|------|------|-----------|
| 1. Kiểm tra tồn tại | `_ownerOf(tokenId) == address(0)` | `_ownerOf` từ ERC721 — trả về chủ sở hữu. Nếu `address(0)` → token chưa được mint. |
| 2. Build SVG | `_buildBodyLines` + `DolphintutorSVG.buildSVG` | Tạo hình ảnh chứng nhận hoàn chỉnh |
| 3. Build JSON | Ghép chuỗi JSON thủ công | Metadata chuẩn ERC721: name, description, attributes |
| 4. Base64 encode SVG | `Base64.encode(bytes(svg))` | Mã hoá SVG thành Base64, đặt vào trường `image` của JSON |
| 5. Wrap JSON | `Base64.encode(bytes(json))` | Mã hoá toàn bộ JSON thành Base64 |
| 6. Prefix | `"data:application/json;base64,"` | Đặt prefix để browser hiểu đây là JSON (dạng data URI) |

**Output:** Một chuỗi dạng `data:application/json;base64,eyJuYW1lOiIuLi4iLCJpbWFnZSI6ImRhdGE6aW1hZ2Uvc3ZnK3htbDt..."` — toàn bộ metadata NFT nằm trong một chuỗi duy nhất. Cách này gọi là **on-chain metadata** vì không cần hosting server bên ngoài.

### Body lines — Tạo nội dung tuỳ loại chứng nhận

```445:484:solidity
    function _buildBodyLines(uint256 tokenId) internal view returns (
        string memory line1, string memory line2
    ) {
        Achievement storage a = achievements[tokenId];
        if (a.certType == CertType.THE_GRIND) {
            GrindData storage g = a.grind;
            string memory rankStr = g.rank > 0
                ? string(abi.encodePacked(" &#183; Rank #", uint256(g.rank).toString())) : "";
            line1 = string(abi.encodePacked(
                '<text x="320" y="136" font-family="Georgia,serif" font-size="28" fill="url(#acc)"',
                ' text-anchor="middle" font-weight="bold">', uint256(g.studyHours).toString(), ' Hours</text>'
            ));
            line2 = string(abi.encodePacked(
                '<text x="320" y="158" font-family="Georgia,serif" font-size="10" fill="#94a3b8"',
                ' text-anchor="middle">', g.periodLabel, rankStr, '</text>'
            ));
        } else if (a.certType == CertType.UNBROKEN) {
            UnbrokenData storage u = a.unbroken;
            line1 = string(abi.encodePacked(
                '<text x="320" y="136" font-family="Georgia,serif" font-size="28" fill="url(#acc)"',
                ' text-anchor="middle" font-weight="bold">', uint256(u.streakDays).toString(), ' Day Streak</text>'
            ));
            line2 = string(abi.encodePacked(
                '<text x="320" y="158" font-family="Georgia,serif" font-size="10" fill="#94a3b8"',
                ' text-anchor="middle">', _tsToDateStr(u.startDate), ' &#8594; ', _tsToDateStr(u.endDate), '</text>'
            ));
        } else {
            VoyageData storage v = a.voyage;
            line1 = string(abi.encodePacked(
                '<text x="310" y="129" font-family="Georgia,serif" font-size="9.5" fill="#94a3b8"',
                ' text-anchor="middle" letter-spacing="1">SUCCESSFULLY COMPLETED</text>',
                '<text x="310" y="152" font-family="Georgia,serif" font-size="16" fill="url(#acc)"',
                ' text-anchor="middle" font-weight="bold">', v.courseName, '</text>'
            ));
            line2 = string(abi.encodePacked(
                '<text x="310" y="168" font-family="Georgia,serif" font-size="9.5" fill="#6b7280"',
                ' text-anchor="middle">Completed: ', _tsToDateStr(v.completedAt), '</text>'
            ));
        }
    }
```

Ba nhánh `if/else` tạo SVG text khác nhau cho 3 loại chứng nhận:

| CertType | line1 | line2 |
|----------|-------|-------|
| THE_GRIND | "X Hours" (số giờ học, to, màu gradient) | "Period Label · Rank #N" |
| UNBROKEN | "N Day Streak" (số ngày streak) | "DD/MM/YYYY → DD/MM/YYYY" (date range) |
| VOYAGE_COMPLETE | "SUCCESSFULLY COMPLETED" + Tên khoá học | "Completed: DD/MM/YYYY" |

`&#8594;` là HTML entity cho mũi tên →.

### Metadata helpers

```488:540:solidity
    function _certName(uint256 tokenId) internal view returns (string memory) { ... }
    function _certDesc(CertType t) internal pure returns (string memory) { ... }
    function _buildAttrs(uint256 tokenId) internal view returns (string memory) { ... }
    function _buildAttrsExtra(uint256 tokenId) internal view returns (string memory) { ... }
    function _certTypeStr(CertType t) internal pure returns (string memory) { ... }
```

| Hàm | Giải thích |
|-----|-----------|
| `_certName` | Tạo tên hiển thị cho NFT: "The Grind [Monthly] - DT-GRND-00001" |
| `_certDesc` | Mô tả ngắn cho từng loại cert (chuỗi tĩnh, không thay đổi) |
| `_buildAttrs` | Tạo mảng JSON `attributes` — chuẩn OpenSea metadata: trait_type + value |
| `_buildAttrsExtra` | Thêm attributes đặc thù cho từng loại cert (period, rank, streakDays, course...) |
| `_certTypeStr` | Convert enum → string: `THE_GRIND` → "The Grind" |

**JSON Attributes là gì?** Trong NFT, attributes là các "traits" hiển thị dạng badge/label trên marketplace:

```json
[
  {"trait_type": "Certificate", "value": "The Grind"},
  {"trait_type": "Cert ID", "value": "DT-GRND-00001"},
  {"trait_type": "Learner", "value": "Nguyen Van A"},
  {"trait_type": "Period", "value": "Weekly"},
  {"trait_type": "Study Hours", "value": "40"},
  {"trait_type": "Rank", "value": "5"}
]
```

### Timestamp helpers

```544:565:solidity
    function _tsToDateStr(uint64 ts) internal pure returns (string memory) {
        if (ts == 0) return "N/A";
        (uint256 d, uint256 m, uint256 y) = _tsToYMD(ts);
        return string(abi.encodePacked(
            d < 10 ? string(abi.encodePacked("0", d.toString())) : d.toString(), "/",
            m < 10 ? string(abi.encodePacked("0", m.toString())) : m.toString(), "/",
            y.toString()
        ));
    }

    function _tsToYMD(uint64 ts) internal pure returns (uint256 d, uint256 m, uint256 y) {
        uint256 day = uint256(ts) / 86400 + 719468;
        uint256 era = day / 146097;
        uint256 doe = day - era * 146097;
        uint256 yoe = (doe - doe/1460 + doe/36524 - doe/146096) / 365;
        y = yoe + era * 400;
        uint256 doy = doe - (365*yoe + yoe/4 - yoe/100);
        uint256 mp  = (5*doy + 2) / 153;
        d = doy - (153*mp + 2)/5 + 1;
        m = mp < 10 ? mp + 3 : mp - 9;
        if (m <= 2) y += 1;
    }
```

**Timestamp Unix** là số giây kể từ 00:00:00 UTC ngày 1/1/1970. Ví dụ: `1672531200` = 1/1/2023.

`_tsToYMD` là implementation **thuật toán ngày Julian** để convert timestamp → ngày/tháng/năm. Đây là thuật toán phức tạp nhưng:
- Không cần thư viện bên ngoài → tiết kiệm gas
- Không gọi external function (như `block.timestamp` không convert được)
- Tất cả `pure` → không đọc storage, chỉ tính toán

`_tsToDateStr` format kết quả thành `DD/MM/YYYY`, thêm số 0 cho ngày/tháng < 10.

### View Getters — Truy vấn dữ liệu

```569:605:solidity
    function getLearnerAchievements(address learner) external view returns (uint256[] memory) {
        return learnerAchievements[learner];
    }

    function totalSupply()   external view returns (uint256) { return _tokenCounter; }
    function grindCount()    external view returns (uint256) { return _grindCount; }
    function unbrokenCount() external view returns (uint256) { return _unbrokenCount; }
    function voyageCount()   external view returns (uint256) { return _voyageCount; }

    function getAchievementBase(uint256 id) external view returns (
        address learner, string memory learnerName, string memory learnerEmail,
        uint8 certType, string memory certId, uint256 issuedAt
    ) {
        Achievement storage a = achievements[id];
        return (a.learner, a.info.name, a.info.email, uint8(a.certType), a.certId, uint256(a.issuedAt));
    }

    function getGrindData(uint256 id) external view returns (
        uint8 periodType, string memory periodLabel, uint256 studyHours, uint256 rank
    ) { ... }

    function getUnbrokenData(uint256 id) external view returns (
        uint256 startDate, uint256 endDate, uint256 streakDays
    ) { ... }

    function getVoyageData(uint256 id) external view returns (
        string memory courseName, uint256 completedAt
    ) { ... }
```

| Từ khoá | Giải thích |
|---------|-----------|
| `view` | **Chỉ đọc** blockchain state, không thay đổi gì. Không tốn gas cho state writes, chỉ tốn gas cho computation. Có thể gọi free từ outside (off-chain read). |
| `returns (uint256[] memory)` | Trả về **mảng động** trong memory. Frontend/backend nhận được full array. |
| `returns (...)` tuple | Trả về **nhiều giá trị cùng lúc** — Solidity hỗ trợ return multiple values. |

### Soulbound — NFT không thể chuyển nhượng

```609:611:solidity
    function transferFrom(address, address, uint256) public pure override(ERC721) {
        revert NonTransferable();
    }
```

**Override** hàm `transferFrom` từ ERC721 để ngăn chặn mọi transfer:

| Thành phần | Giải thích |
|-----------|-----------|
| `address, address, uint256` | Signature giữ nguyên (from, to, tokenId) nhưng bỏ tên biến vì không dùng |
| `public pure override(ERC721)` | Ghi đè visibility từ `external` sang `public`. `pure` vì không đọc state. `override(ERC721)` chỉ rõ đang override hàm của ERC721. |
| `revert NonTransferable()` | Mọi nỗ lực transfer đều bị **revert** ngay lập tức |

**Tại sao cần Soulbound?** Chứng nhận học tập không nên được bán hay chuyển nhượng — nó gắn với danh tính người học. Kỹ thuật này gọi là **Soulbound Token (SBT)** — theo lý thuyết của Vitalik Buterin về "Soulbound NFTs".

### Admin — Cập nhật issuer

```615:619:solidity
    function setAuthorizedIssuer(address _issuer) external onlyOwner {
        if (_issuer == address(0)) revert ZeroAddress();
        authorizedIssuer = _issuer;
        emit IssuerUpdated(_issuer);
    }
```

Cho phép chủ sở hữu (owner) thay đổi issuer:
- `onlyOwner` modifier → chỉ owner gọi được
- Kiểm tra không cho phép set về `address(0)`
- Emit event `IssuerUpdated` để frontend/backend theo dõi thay đổi

---

## 4. Luồng hoạt động tổng quát

### Luồng mint một chứng nhận THE_GRIND

```
Frontend/Backend gọi: issueGrind(learner, "Nguyen Van A", "email@example.com", 
                                 WEEKLY, "Week 1", 40, 5)
  │
  ├─ modifier onlyIssuer() kiểm tra msg.sender == authorizedIssuer ✓
  ├─ Validation: learner != 0x0, learnerName != "", studyHours > 0 ✓
  │
  ├─ _issueGrindInner(...)
  │   ├─ _mintCore(learner, name, email, THE_GRIND, "DT-GRND-00001")
  │   │   ├─ id = ++_tokenCounter  (= 1)
  │   │   ├─ achievements[1] = Achievement{...}
  │   │   ├─ learnerAchievements[learner].push(1)
  │   │   ├─ _safeMint(learner, 1)  → NFT được mint!
  │   │   └─ emit AchievementIssued(1, learner, THE_GRIND, "DT-GRND-00001", "Nguyen Van A")
  │   └─ achievements[1].grind = GrindData{studyHours: 40, rank: 5, ...}
  │
  └─ return tokenId = 1
```

### Luồng đọc tokenURI

```
User/Marketplace gọi: tokenURI(1)
  │
  ├─ Kiểm tra: _ownerOf(1) != address(0) ✓
  ├─ _buildBodyLines(1)
  │   └─ Tạo SVG text: "40 Hours" + "Week 1 · Rank #5"
  │
  ├─ DolphintutorSVG.buildSVG(...)
  │   └─ Trả về chuỗi SVG hoàn chỉnh (680x300px, gradient, dolphin, text...)
  │
  ├─ _certName(1)  → "The Grind [Week 1] - DT-GRND-00001"
  ├─ _certDesc(THE_GRIND) → "Awarded for outstanding dedication..."
  ├─ _buildAttrs(1) → JSON attributes array
  │
  ├─ JSON = {name, description, attributes, image: "data:image/svg+xml;base64,..."}
  └─ return "data:application/json;base64," + Base64(JSON)
```

---

## Bảng tổng hợp các từ khoá quan trọng

| Từ khoá | Ý nghĩa |
|---------|---------|
| `external` | Gọi từ bên ngoài contract |
| `internal` | Gọi từ bên trong contract hoặc contract con kế thừa |
| `private` | Chỉ gọi được trong contract này |
| `public` | Gọi được từ bất kỳ đâu; Solidity auto-generate getter |
| `pure` | Không đọc hay ghi blockchain state |
| `view` | Chỉ đọc state, không ghi |
| `memory` | Vùng nhớ tạm thời (reset sau khi hàm kết thúc) |
| `storage` | Vùng nhớ persistent trên blockchain |
| `calldata` | Vùng read-only cho tham số đầu vào (tiết kiệm gas nhất) |
| `mapping(key => value)` | Dictionary/hashmap — truy vấn O(1) |
| `struct` | Kiểu dữ liệu tự định nghĩa (như class nhẹ) |
| `enum` | Kiểu liệt kê — đặt tên cho các số nguyên |
| `modifier` | Bộ lọc kiểm tra trước khi hàm chạy |
| `event` | Ghi log sự kiện vào blockchain |
| `emit` | Gọi/phát một event |
| `revert` | Huỷ transaction và hoàn tiền gas |
| `override` | Ghi đè hàm từ contract cha |
| `library` | Tập hợp hàm helper, không có state riêng |
| `abi.encodePacked(...)` | Ghép dữ liệu thành bytes không padding |
| `Base64.encode(...)` | Mã hoá Base64 |
| `block.timestamp` | Unix timestamp hiện tại của block |
| `msg.sender` | Địa chỉ ví người gọi hàm |
| `address(0)` | Null address (0x0000...0000) |
| `_safeMint()` | Mint NFT an toàn (kiểm tra receiver là contract hay EOA) |
