// SPDX-License-Identifier: MIT
// Giấy phép MIT — ai cũng có thể xem, sử dụng, sửa đổi code này

pragma solidity ^0.8.20;
// Yêu cầu Solidity phiên bản từ 0.8.20 trở lên để compile
// pragma = chỉ thị biên dịch, dấu ^ nghĩa là "0.8.20 hoặc cao hơn"

// ─── Import thư viện chuẩn từ OpenZeppelin ────────────────────────────────────
// OpenZeppelin là bộ thư viện blockchain được kiểm tra bảo mật kỹ lưỡng
// Giúp tiết kiệm thời gian, đảm bảo an toàn thay vì viết lại từ đầu

import "@openzeppelin/contracts/token/ERC721/ERC721.sol";
// ERC721 — lớp cha (base class) cho NFT. Cung cấp sẵn: balanceOf, ownerOf, transferFrom, _safeMint, tokenURI hook

import "@openzeppelin/contracts/token/ERC721/IERC721.sol";
// IERC721 — interface (giao diện) khai báo danh sách hàm mà mọi NFT contract phải có
// Dùng để type-checking và gọi đa hình (polymorphism)

import "@openzeppelin/contracts/access/Ownable.sol";
// Ownable — cơ chế sở hữu contract. Chỉ chủ sở hữu (owner) được thực hiện thao tác nhạy cảm
// Ví dụ: thay đổi authorizedIssuer

import "@openzeppelin/contracts/utils/Base64.sol";
// Base64 — mã hóa dữ liệu theo chuẩn Base64
// Dùng để đóng gói metadata NFT (JSON + SVG) thành một chuỗi duy nhất trong tokenURI

import "@openzeppelin/contracts/utils/Strings.sol";
// Strings — hàm tiện ích xử lý chuỗi
// Quan trọng vì Solidity không có kiểu string mạnh, cần thư viện để convert số sang chuỗi (.toString())

// ─── Thư viện SVG — Tạo hình ảnh chứng nhận dưới dạng SVG ─────────────────────
// SVG (Scalable Vector Graphics) — đồ họa vector có thể phóng to/thu nhỏ không mất chất lượng
// Lý do dùng thư viện riêng: nếu đặt SVG trong contract chính sẽ vượt quá giới hạn 24KB của contract Ethereum
// Tách ra thư viện giúp giảm kích thước deployment

library DolphintutorSVG {
    // Áp dụng thư viện Strings cho kiểu uint256
    // Sau dòng này: gọi được uint256(123).toString() thay vì Strings.toString(uint256(123))
    using Strings for uint256;

    // Enum — kiểu liệt kê: đặt tên cho các số nguyên để code dễ đọc hơn
    // THE_GRIND = 0, UNBROKEN = 1, VOYAGE_COMPLETE = 2
    enum CertType { THE_GRIND, UNBROKEN, VOYAGE_COMPLETE }

    // ── Hàm chính của thư viện — buildSVG ─────────────────────────────────────
    // external = chỉ gọi từ bên ngoài thư viện
    // pure = không đọc hay ghi blockchain state, hoàn toàn tính toán từ tham số đầu vào
    // returns string memory = trả về chuỗi SVG hoàn chỉnh (lưu vào memory tạm thời)

    function buildSVG(
        CertType    certType,     // Loại chứng nhận (THE_GRIND / UNBROKEN / VOYAGE_COMPLETE)
        string memory certId,      // Mã chứng nhận, ví dụ: "DT-GRND-00001"
        string memory learnerName, // Tên học viên
        string memory learnerEmail,// Email học viên
        string memory bodyLine1,   // Dòng nội dung thứ 1 (tạo sẵn từ contract chính)
        string memory bodyLine2,   // Dòng nội dung thứ 2 (tạo sẵn từ contract chính)
        uint256     tokenId       // Số thứ tự NFT trên blockchain
    ) external pure returns (string memory) {
        // Ghép 5 phần SVG lại: header, dolphin, titles, body, footer
        // abi.encodePacked ghép không có padding, hiệu quả về gas
        return string(abi.encodePacked(
            _header(certType),     // 1. Header: nền, gradient, viền
            _dolphin(),             // 2. Hình con cá heo
            _titles(certType, certId), // 3. Tiêu đề: brand name + tên loại cert + mã cert
            _body(certType, bodyLine1, bodyLine2), // 4. Body: số liệu thành tích
            _footer(learnerName, learnerEmail, tokenId) // 5. Footer: tên + email + token#
        ));
    }

    // ── Header — định nghĩa màu sắc và nền ────────────────────────────────────

    // Hàm điều phối header: gọi 2 hàm con rồi ghép kết quả
    function _header(CertType t) private pure returns (string memory) {
        return string(abi.encodePacked(_headerDefs(t), _headerBg(t)));
    }

    // Tạo phần <defs> của SVG — nơi khai báo linear gradients (chuyển màu tuyến tính)
    // 3 gradient: bg (nền chính), acc (viền accent), sh (shadow)
    // Mỗi gradient có id để tái sử dụng trong SVG bằng url(#id)
    function _headerDefs(CertType t) private pure returns (string memory) {
        // _colors trả về 4 màu: c1 (nền trên), c2 (nền dưới), acc0 (accent sáng), acc1 (accent mờ)
        (string memory c1, string memory c2,
         string memory acc0, string memory acc1) = _colors(t);
        // Bước 1: Mở thẻ SVG, viewBox 680x300px (tỷ lệ A4 ngang)
        // Bước 2: Khai báo defs chứa các gradient
        // Bước 3: Gradient bg: chuyển từ c1 (góc trên-trái) sang c2 (góc dưới-phải)
        // Bước 4: Gradient acc: chuyển ngang từ acc0 sáng đến acc1 mờ dần (opacity 0.4)
        // Bước 5: Gradient sh: chuyển dọc từ acc0 mờ (opacity 0.18) đến trong suốt — tạo hiệu ứng bóng mờ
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

    // Vẽ hình nền chính: hình chữ nhật bo góc, vòng glow, đường viền trang nhã
    // Mỗi loại chứng nhận có màu glow riêng tạo bầu không khí khác nhau
    function _headerBg(CertType t) private pure returns (string memory) {
        // Chọn màu glow theo loại cert
        // THE_GRIND: tím (#7c3aed) — năng động, mạnh mẽ
        // UNBROKEN: cam (#b45309) — kiên trì, bền bỉ
        // VOYAGE: xanh lá (#065f46) — thành công, hoàn thành
        string memory glow = t == CertType.THE_GRIND ? "#7c3aed"
            : t == CertType.UNBROKEN ? "#b45309" : "#065f46";
        return string(abi.encodePacked(
            // rect: hình chữ nhật 680x300, bo góc rx=16, fill=nền gradient bg
            '<rect width="680" height="300" rx="16" fill="url(#bg)"/>',
            // ellipse: vòng tròn glow mờ ở góc trái trên — tạo hiệu ứng ánh sáng ráng mặt trời
            '<ellipse cx="90" cy="60" rx="120" ry="80" fill="', glow, '" opacity="0.13"/>',
            // rect 2: viền ngoài cùng — đường viền dày 1.2px, màu gradient accent
            '<rect x="5" y="5" width="670" height="290" rx="13" fill="none" stroke="url(#acc)" stroke-width="1.2"/>',
            // rect 3: viền trong — đường viền mỏng 0.35px, tạo hiệu ứng đa lớp
            '<rect x="14" y="14" width="652" height="272" rx="9" fill="none" stroke="url(#acc)" stroke-width="0.35" opacity="0.2"/>'
        ));
    }

    // ── Dolphin — Hình con cá heo ──────────────────────────────────────────────
    // Vẽ con cá heo bằng các hình cơ bản của SVG: ellipse, path, circle
    // <ellipse>: hình bầu dục (cx/cy=tọa độ tâm, rx/ry=bán kính x/y)
    // <path>: hình tự do qua tọa độ, d chứa lệnh M(move), Q(đường cong), Z(đóng path)
    // <circle>: hình tròn (cx/cy=tâm, r=bán kính)
    // Màu: #4fc3f7 = xanh dương nhạt (thân), #81d4fa = xanh dương sáng hơn, #29b6f6 = xanh đậm (vây/đuôi)

    function _dolphin() private pure returns (string memory) {
        return string(abi.encodePacked(
            '<g transform="translate(38,58) scale(0.85)">',  // nhóm + di chuyển + phóng 85%
            // Thân cá heo: ellipse lớn ở giữa
            '<ellipse cx="32" cy="42" rx="28" ry="13" fill="#4fc3f7" opacity="0.88"/>',
            // Đầu: ellipse nhỏ hơn ở phía trước (bên phải)
            '<ellipse cx="52" cy="38" rx="13" ry="11" fill="#4fc3f7"/>',
            // Mũi/vây đuôi: path hình tam giác cong — Q là quadratic bezier (đường cong)
            '<path d="M63 38 Q77 34 75 40 Q70 46 63 42 Z" fill="#81d4fa"/>',
            // Vây lưng: path tam giác cong phía trên thân
            '<path d="M35 27 Q42 10 48 23 Z" fill="#29b6f6"/>',
            // Đuôi: path hình cánh quạt phía sau thân
            '<path d="M6 38 Q-3 29 2 43 Q-3 55 6 50 Z" fill="#29b6f6"/>',
            // Bụng sáng: ellipse mờ bên dưới thân — tạo hiệu ứng 3D
            '<ellipse cx="40" cy="47" rx="19" ry="6" fill="#81d4fa" opacity="0.35"/>',
            // Mắt: vòng tròn đen + highlight trắng nhỏ tạo hiệu ứng sáng
            '<circle cx="56" cy="35" r="2.2" fill="#0a2744"/>',        // con ngươi
            '<circle cx="57" cy="34" r="0.8" fill="#fff" opacity="0.9"/>', // ánh mắt
            // Bọt sóng: 3 vòng tròn ngày càng nhỏ phía trước mũi — tạo cảm giác bơi
            '<circle cx="82" cy="30" r="2.5" fill="none" stroke="#4fc3f7" stroke-width="0.9" opacity="0.5"/>',
            '<circle cx="86" cy="23" r="1.5" fill="none" stroke="#81d4fa" stroke-width="0.7" opacity="0.4"/>',
            '<circle cx="84" cy="16" r="1" fill="none" stroke="#81d4fa" stroke-width="0.6" opacity="0.3"/>',
            '</g>'
        ));
    }

    // ── Titles — Tiêu đề chứng nhận ────────────────────────────────────────────
    // Hiển thị: brand name "DOLPHINTUTOR", emoji + tên cert, mã chứng nhận

    function _titles(CertType t, string memory certId) private pure returns (string memory) {
        // Chọn màu accent và màu mã cert theo từng loại — đảm bảo độ tương phản đẹp
        // Dùng toán tử ba ngôi: a ? b : c — "nếu a đúng thì b, sai thì c"
        string memory accColor = t == CertType.THE_GRIND ? "#a78bfa"     // tím sáng
            : t == CertType.UNBROKEN ? "#fbbf24" : "#6ee7b7";            // vàng / xanh lá
        string memory idColor  = t == CertType.THE_GRIND ? "#d8b4fe"     // tím nhạt
            : t == CertType.UNBROKEN ? "#fde68a" : "#a7f3d0";            // vàng nhạt / xanh lá nhạt
        // Chọn emoji theo từng loại cert bằng HTML entity (&#code;)
        // &#128293; = 🔥, &#9889; = ⚡, &#127750; = 🌟
        string memory emoji    = t == CertType.THE_GRIND ? "&#128293;"
            : t == CertType.UNBROKEN ? "&#9889;" : "&#127750;";
        // Chọn nhãn hiển thị theo từng loại cert
        string memory label    = t == CertType.THE_GRIND ? "THE GRIND"
            : t == CertType.UNBROKEN ? "UNBROKEN" : "VOYAGE COMPLETE";

        return string(abi.encodePacked(
            // Dòng 1: "D O L P H I N T U T O R" — brand name, chữ đệm, căn giữa
            '<text x="400" y="34" font-family="Georgia,serif" font-size="9.5" fill="', accColor,
            '" text-anchor="middle" letter-spacing="4" opacity="0.9">D O L P H I N T U T O R</text>',
            // Dòng 2: Emoji + tên loại cert — to, đậm, màu trắng
            '<text x="400" y="70" font-family="Georgia,serif" font-size="26" fill="#ffffff"',
            ' text-anchor="middle" font-weight="bold">', emoji, '  ', label, '</text>',
            // Nền bo tròn phía sau mã cert — filled mờ + chỉ viền
            '<rect x="320" y="78" width="160" height="20" rx="10" fill="url(#acc)" opacity="0.1"/>',
            '<rect x="320" y="78" width="160" height="20" rx="10" fill="none" stroke="url(#acc)" stroke-width="0.6" opacity="0.5"/>',
            // Mã chứng nhận — Courier New (monospace), màu nhẹ, letter-spacing rộng
            '<text x="400" y="92" font-family="Courier New,monospace" font-size="10" fill="', idColor,
            '" text-anchor="middle" letter-spacing="1.5">', certId, '</text>'
        ));
    }

    // ── Body — Nội dung chính (thành tích học tập) ────────────────────────────
    // line1 và line2 là chuỗi SVG được tạo sẵn từ contract chính (_buildBodyLines)
    // Hàm này chỉ bọc chúng trong khung viền + shadow

    function _body(CertType t, string memory line1, string memory line2) private pure returns (string memory) {
        // VOYAGE_COMPLETE cần khung rộng hơn vì hiển thị tên khoá học (dài hơn số giờ/streak)
        bool wide = (t == CertType.VOYAGE_COMPLETE);
        // Nếu wide: x=178, width=264 (rộng 264px). Ngược lại: x=200, width=240 (hẹp hơn)
        string memory rx = wide ? 'x="178" y="108" width="264" height="70"'
                                : 'x="200" y="108" width="240" height="66"';
        return string(abi.encodePacked(
            // Nền shadow mờ phía dưới khung
            '<rect ', rx, ' rx="14" fill="url(#sh)"/>',
            // Viền trang nhã bao quanh
            '<rect ', rx, ' rx="14" fill="none" stroke="url(#acc)" stroke-width="0.8" opacity="0.55"/>',
            // Dòng nội dung 1 và 2 (tạo sẵn từ contract chính)
            line1, line2
        ));
    }

    // ── Footer — Thông tin học viên và chân trang ──────────────────────────────

    function _footer(
        string memory name,    // Tên học viên
        string memory email,   // Email học viên
        uint256 tokenId        // Số thứ tự NFT
    ) private pure returns (string memory) {
        return string(abi.encodePacked(
            // Đường kẻ trang trí bên trái (tượng trưng cho chữ ký)
            '<line x1="60" y1="198" x2="292" y2="198" stroke="url(#acc)" stroke-width="0.4" opacity="0.3"/>',
            // Chấm tròn ở giữa — điểm nối giữa 2 đường kẻ
            '<circle cx="320" cy="198" r="2.5" fill="url(#acc)" opacity="0.4"/>',
            // Đường kẻ trang trí bên phải
            '<line x1="348" y1="198" x2="620" y2="198" stroke="url(#acc)" stroke-width="0.4" opacity="0.3"/>',
            // Tên học viên — to, đậm, màu trắng sáng
            '<text x="320" y="222" font-family="Georgia,serif" font-size="15" fill="#f1f5f9"',
            ' text-anchor="middle" font-weight="bold">', name, '</text>',
            // Email — nhỏ hơn, màu xám
            '<text x="320" y="239" font-family="Georgia,serif" font-size="10.5" fill="#6b7280"',
            ' text-anchor="middle">', email, '</text>',
            // Dòng mô tả chứng nhận
            '<text x="320" y="267" font-family="Georgia,serif" font-size="8.5" fill="#374151"',
            ' text-anchor="middle">This certifies outstanding learning achievement</text>',
            // Dòng tính chất: verified on-chain, non-transferable (không chuyển nhượng được)
            '<text x="320" y="281" font-family="Georgia,serif" font-size="8" fill="#374151"',
            ' text-anchor="middle">&#183; Verified on-chain &#183; Non-transferable &#183;</text>',
            // Số token ở góc phải dưới — Courier New, màu accent, nhỏ và mờ
            // tokenId.toString() convert số thành chuỗi (dùng Strings library)
            '<text x="660" y="291" font-family="Courier New,monospace" font-size="8.5" fill="url(#acc)"',
            ' text-anchor="end" opacity="0.45">Token #', tokenId.toString(), '</text></svg>'
        ));
    }

    // ── Color helper — Bảng màu theo loại chứng nhận ──────────────────────────
    // Trả về 4 màu: c1 (nền trên), c2 (nền dưới), acc0 (accent sáng), acc1 (accent mờ)

    function _colors(CertType t) private pure returns (
        string memory c1, string memory c2,
        string memory acc0, string memory acc1
    ) {
        // THE_GRIND — Tím: năng động, mạnh mẽ, khát vọng
        if (t == CertType.THE_GRIND) return ("#120720","#241152","#d08ef8","#9333ea");
        // UNBROKEN — Vàng cam: kiên trì, bền bỉ, ngày nào cũng học
        if (t == CertType.UNBROKEN)  return ("#030d1a","#0a2240","#fcd34d","#d97706");
        // VOYAGE_COMPLETE — Xanh lá: thành công, hoàn thành, khám phá
        return ("#021410","#063d28","#6ee7b7","#059669");
    }
}

// ─── Hợp đồng chính — DolphintutorAchievement ─────────────────────────────────

/// @title  DolphintutorAchievement
/// @notice 3 loại chứng nhận: THE GRIND / UNBROKEN / VOYAGE COMPLETE
/// @dev    v4: custom errors + struct packing + batch mint + SVG library
///         Tính năng nổi bật:
///           - SVG on-chain: hình ảnh chứng nhận được generate trực tiếp trên blockchain
///           - Batch minting: phát hành nhiều chứng nhận cùng lúc (tối đa 50)
///           - Soulbound: NFT không thể chuyển nhượng (gắn với danh tính học viên)
///           - Struct packing: tiết kiệm gas bằng cách dùng uint32/uint64 thay vì uint256

// Kế thừa từ ERC721 (NFT) và Ownable (sở hữu)
// Multi-inheritance: contract có thể kế thừa từ nhiều contract cha
contract DolphintutorAchievement is ERC721, Ownable {

    // Áp dụng Strings cho uint256 ở cấp contract
    // Cho phép gọi uint256(123).toString() ở bất kỳ đâu trong contract
    using Strings for uint256;

    // ─── Custom Errors — Xử lý lỗi hiệu quả (Solidity 0.8+) ───────────────────
    // Custom errors thay thế cho require() messages truyền thống
    // Lợi ích: chỉ lưu 4 bytes (selector) thay vì chuỗi string → tiết kiệm gas đáng kể
    // Có thể truyền thêm tham số (index, giá trị) để frontend xác định lỗi chính xác

    error NotAuthorized();         // Người gọi không phải issuer hoặc owner
    error ZeroAddress();           // Địa chỉ ví bị rỗng (address(0))
    error ZeroIssuer();            // Issuer bị rỗng khi khởi tạo contract
    error EmptyName(uint256 index);              // Tên học viên bị rỗng (batch: có index)
    error EmptyCourseName(uint256 index);       // Tên khoá học bị rỗng (batch: có index)
    error ZeroStudyHours(uint256 index);        // Số giờ học bằng 0 (batch: có index)
    error ZeroStreakDays(uint256 index);       // Số ngày streak bằng 0 (batch: có index)
    error InvalidDateRange(uint256 index);     // Ngày kết thúc < ngày bắt đầu (batch: có index)
    error TokenNotExist(uint256 tokenId);      // Token ID chưa được mint
    error BatchTooLarge(uint256 got, uint256 max); // Batch vượt quá giới hạn MAX_BATCH
    error NonTransferable();          // Cố gắng transfer NFT (không được phép)

    // ─── Enums — Kiểu liệt kê ──────────────────────────────────────────────────
    // Enum gán tên cho số nguyên: giúp code dễ đọc, tránh magic numbers

    // CertType — Loại chứng nhận
    // THE_GRIND (0): Thưởng cho học viên tích lũy nhiều giờ học
    // UNBROKEN (1): Thưởng cho học viên duy trì streak học tập liên tục
    // VOYAGE_COMPLETE (2): Thưởng khi hoàn thành một khoá học
    enum CertType   { THE_GRIND, UNBROKEN, VOYAGE_COMPLETE }

    // PeriodType — Loại khoảng thời gian học tập (cho THE_GRIND)
    enum PeriodType { DAILY, WEEKLY, MONTHLY, CUSTOM }

    // ─── Structs — Cấu trúc dữ liệu tự định nghĩa ─────────────────────────────
    // Struct nhóm các biến liên quan lại thành một kiểu dữ liệu mới
    // Giúp code có tổ chức, dễ đọc, dễ bảo trì

    // LearnerInfo — Thông tin cơ bản của học viên
    struct LearnerInfo { string name; string email; }

    // GrindData — Dữ liệu cho chứng nhận THE_GRIND
    // Tại sao dùng uint32 cho studyHours/rank? — Struct packing: gom nhỏ vào cùng slot tiết kiệm gas
    struct GrindData {
        uint32     studyHours;   // Số giờ học (uint32 = 4 bytes, tối đa ~4 tỷ, đủ cho giờ học)
        uint32     rank;         // Thứ hạng (uint32 đủ lớn)
        PeriodType periodType;   // Loại khoảng thời gian (enum)
        string     periodLabel;  // Nhãn khoảng thời gian, ví dụ: "Week 1", "January"
    }

    // UnbrokenData — Dữ liệu cho chứng nhận UNBROKEN
    struct UnbrokenData {
        uint64 startDate;    // Timestamp ngày bắt đầu streak (uint64 = 8 bytes, đủ lớn cho Unix timestamp)
        uint64 endDate;      // Timestamp ngày kết thúc streak
        uint32 streakDays;   // Số ngày học liên tục
    }

    // VoyageData — Dữ liệu cho chứng nhận VOYAGE_COMPLETE
    struct VoyageData {
        uint64 completedAt;      // Timestamp hoàn thành khoá học
        string courseName;       // Tên khoá học đã hoàn thành
    }

    // Achievement — Struct TỔNG HỢP chứa TẤT CẢ dữ liệu cho cả 3 loại chứng nhận
    // Tuỳ loại chứng nhận, chỉ một số struct con được sử dụng
    struct Achievement {
        address      learner;       // Địa chỉ ví nhận chứng nhận
        CertType     certType;      // Loại chứng nhận nào
        uint64       issuedAt;      // Timestamp khi được phát hành
        LearnerInfo  info;          // Thông tin học viên (name, email)
        string       certId;        // Mã chứng nhận, ví dụ: "DT-GRND-00001"
        GrindData    grind;         // Dữ liệu THE_GRIND (chỉ dùng nếu certType == THE_GRIND)
        UnbrokenData unbroken;     // Dữ liệu UNBROKEN (chỉ dùng nếu certType == UNBROKEN)
        VoyageData   voyage;        // Dữ liệu VOYAGE (chỉ dùng nếu certType == VOYAGE_COMPLETE)
    }

    // ─── State Variables — Biến trạng thái (lưu trữ trên blockchain) ──────────
    // State variables tồn tại vĩnh viễn trên blockchain, tốn gas để đọc/ghi

    // achievements — Map từ token ID → Achievement
    // Mapping = dictionary/hashtable. O(1) lookup. achievements[5] trả về achievement của token #5
    // Đây là nơi lưu trữ toàn bộ dữ liệu chứng nhận
    mapping(uint256 => Achievement) public achievements;

    // learnerAchievements — Map từ địa chỉ ví → danh sách token IDs
    // Dùng để truy vấn: "Học viên A có những chứng nhận gì?"
    // Frontend có thể gọi learnerAchievements(0x123...) để lấy danh sách
    mapping(address => uint256[])   public learnerAchievements;

    // _grindCount — Bộ đếm số lượng chứng nhận THE_GRIND đã phát hành
    // Dùng để tạo mã tuần tự: GRND-00001, GRND-00002...
    // private = không gọi trực tiếp từ bên ngoài, cần qua getter grindCount()
    uint64 private _grindCount;

    // _unbrokenCount — Bộ đếm chứng nhận UNBROKEN
    uint64 private _unbrokenCount;

    // _voyageCount — Bộ đếm chứng nhận VOYAGE_COMPLETE
    uint64 private _voyageCount;

    // _tokenCounter — Bộ đếm tổng số NFT đã mint
    // Tăng 1 mỗi khi mint thành công, dùng làm token ID tiếp theo
    uint64 private _tokenCounter;

    // authorizedIssuer — Địa chỉ ví được ủy quyền phát hành chứng nhận
    // Thường là contract backend/server hoặc oracle
    // public = Solidity tự tạo getter function authorizedIssuer()
    address public authorizedIssuer;

    // MAX_BATCH — Hằng số: giới hạn số lượng học viên trong một batch mint
    // constant = không lưu vào storage, được embed trực tiếp vào bytecode khi compile
    // 50 là con số an toàn để không vượt block gas limit
    uint256 public constant MAX_BATCH = 50;

    // ─── Events — Ghi nhận sự kiện trên blockchain ───────────────────────────
    // Event là cách contract "ghi log" — dữ liệu được lưu trong transaction receipt
    // Frontend/backend đọc được bằng Web3 (ethers.js, web3.js)
    // indexed = tham số được đánh index → cho phép lọc/logic khi subscribe event

    // AchievementIssued — Phát hành chứng nhận thành công
    event AchievementIssued(
        uint256 indexed tokenId,      // tokenId được index → filter theo token
        address indexed learner,       // learner được index → filter theo học viên
        CertType        certType,      // CertType không index nhưng vẫn lưu trong log
        string          certId,        // Mã chứng nhận
        string          learnerName    // Tên học viên
    );

    // IssuerUpdated — Chủ sở hữu thay đổi authorized issuer
    event IssuerUpdated(address indexed newIssuer);  // newIssuer được index

    // ─── Modifier — Bộ lọc kiểm tra quyền truy cập ─────────────────────────
    // Modifier chạy TRƯỚC khi hàm được thực thi
    // Cú pháp: kiểm tra điều kiện → _; (placeholder cho code hàm chính)

    modifier onlyIssuer() {
        // Kiểm tra: msg.sender phải là authorizedIssuer HOẶC owner của contract
        // msg.sender = biến global, địa chỉ ví người gọi hàm
        // owner() = hàm từ contract Ownable, trả về địa chỉ chủ sở hữu
        // && = AND, != = khác. Cả hai điều kiện đều sai → mới revert
        if (msg.sender != authorizedIssuer && msg.sender != owner())
            revert NotAuthorized();
        _; // Placeholder — chỗ code hàm chính sẽ được chèn vào
    }

    // ─── Constructor — Hàm khởi tạo, chạy MỘT LẦN DUY NHẤT khi deploy ───────

    constructor(address initialOwner, address _issuer)
        ERC721("Dolphintutor Achievement", "DTACH")  // Token name + symbol cho ERC721
        Ownable(initialOwner)                         // Thiết lập chủ sở hữu
    {
        // Kiểm tra issuer không được rỗng — address(0) là null address
        if (_issuer == address(0)) revert ZeroIssuer();
        // Lưu địa chỉ issuer được phép mint
        authorizedIssuer = _issuer;
    }

    // ─── Hàm phát hành đơn lẻ (Single Issue) ─────────────────────────────────

    // issueGrind — Phát hành chứng nhận THE_GRIND cho một học viên
    // external = chỉ gọi từ bên ngoài contract
    // onlyIssuer = chỉ issuer hoặc owner mới được gọi
    // returns uint256 = trả về token ID đã mint
    function issueGrind(
        address learner,            // Địa chỉ ví nhận chứng nhận
        string calldata learnerName, // Tên học viên
        string calldata learnerEmail,// Email học viên
        PeriodType periodType,       // Loại khoảng thời gian: DAILY/WEEKLY/MONTHLY/CUSTOM
        string calldata periodLabel, // Nhãn: "Week 1", "January 2024", v.v.
        uint256 studyHours,          // Số giờ học
        uint256 rank                // Thứ hạng (0 = không có rank)
    ) external onlyIssuer returns (uint256) {
        if (learner == address(0))          revert ZeroAddress();      // Kiểm tra địa chỉ rỗng
        if (bytes(learnerName).length == 0) revert EmptyName(0);      // Kiểm tra tên rỗng
        if (studyHours == 0)                revert ZeroStudyHours(0); // Kiểm tra giờ học > 0
        // Gọi hàm internal để mint và lưu dữ liệu
        // uint32(...) downcast: chuyển uint256 (mặc định) sang uint32 để fit struct packing
        return _issueGrindInner(learner, learnerName, learnerEmail,
            periodType, periodLabel, uint32(studyHours), uint32(rank));
    }

    // issueUnbroken — Phát hành chứng nhận UNBROKEN cho một học viên
    function issueUnbroken(
        address learner,            // Địa chỉ ví nhận chứng nhận
        string calldata learnerName, // Tên học viên
        string calldata learnerEmail,// Email học viên
        uint256 startDate,          // Timestamp ngày bắt đầu streak
        uint256 endDate,            // Timestamp ngày kết thúc streak
        uint256 streakDays          // Số ngày học liên tục
    ) external onlyIssuer returns (uint256) {
        if (learner == address(0))          revert ZeroAddress();
        if (bytes(learnerName).length == 0) revert EmptyName(0);
        if (streakDays == 0)                revert ZeroStreakDays(0);
        if (endDate < startDate)            revert InvalidDateRange(0); // Ngày kết thúc phải >= ngày bắt đầu
        // uint64 downcast cho timestamp (8 bytes), uint32 cho streakDays (4 bytes)
        return _issueUnbrokenInner(learner, learnerName, learnerEmail,
            uint64(startDate), uint64(endDate), uint32(streakDays));
    }

    // issueVoyage — Phát hành chứng nhận VOYAGE_COMPLETE cho một học viên
    function issueVoyage(
        address learner,             // Địa chỉ ví nhận chứng nhận
        string calldata learnerName,  // Tên học viên
        string calldata learnerEmail,// Email học viên
        string calldata courseName,   // Tên khoá học đã hoàn thành
        uint256 completedAt          // Timestamp hoàn thành (0 = dùng thời gian hiện tại)
    ) external onlyIssuer returns (uint256) {
        if (learner == address(0))           revert ZeroAddress();
        if (bytes(learnerName).length == 0) revert EmptyName(0);
        if (bytes(courseName).length == 0)   revert EmptyCourseName(0);
        // Nếu completedAt == 0 → dùng block.timestamp (thời gian blockchain hiện tại)
        // block.timestamp là biến global — Unix timestamp của block hiện tại
        return _issueVoyageInner(learner, learnerName, learnerEmail, courseName,
            uint64(completedAt > 0 ? completedAt : block.timestamp));
    }

    // ─── Hàm phát hành hàng loạt (Batch Issue) ───────────────────────────────
    // Batch minting tiết kiệm gas hơn gọi nhiều lần single mint riêng biệt

    // issueGrindBatch — Phát hành nhiều chứng nhận THE_GRIND cùng lúc
    // address[] calldata = mảng địa chỉ truyền vào từ bên ngoài (calldata = read-only, tiết kiệm gas)
    function issueGrindBatch(
        address[] calldata learners,    // Danh sách địa chỉ ví nhận chứng nhận
        string[] calldata names,         // Danh sách tên học viên
        string[] calldata emails,        // Danh sách email học viên
        PeriodType periodType,          // Loại khoảng thời gian (chung cho tất cả)
        string[] calldata labels,       // Danh sách nhãn khoảng thời gian
        uint256[] calldata hoursArr,    // Danh sách số giờ học
        uint256[] calldata rankArr      // Danh sách thứ hạng
    ) external onlyIssuer returns (uint256[] memory ids) {
        uint256 n = learners.length;   // Lấy số lượng phần tử trong mảng
        // Kiểm tra không vượt quá giới hạn MAX_BATCH = 50
        if (n > MAX_BATCH) revert BatchTooLarge(n, MAX_BATCH);
        // Cấp phát mảng memory động với n phần tử — để lưu kết quả trả về
        ids = new uint256[](n);
        // Vòng lặp for: i++ là post-increment (tăng sau khi dùng)
        // ++i là pre-increment (tăng trước khi dùng, thường gas efficient hơn trong loop)
        for (uint256 i; i < n; ++i) {
            // Validation cho từng phần tử trong batch
            if (learners[i] == address(0))       revert ZeroAddress();
            if (bytes(names[i]).length == 0)     revert EmptyName(i);     // Truyền index để frontend xác định lỗi
            if (hoursArr[i] == 0)                revert ZeroStudyHours(i);
            // Mint chứng nhận thứ i, lưu token ID vào mảng kết quả
            ids[i] = _issueGrindInner(learners[i], names[i], emails[i],
                periodType, labels[i], uint32(hoursArr[i]), uint32(rankArr[i]));
        }
    }

    // issueUnbrokenBatch — Phát hành hàng loạt chứng nhận UNBROKEN
    function issueUnbrokenBatch(
        address[] calldata learners,
        string[] calldata names,
        string[] calldata emails,
        uint256[] calldata starts,   // Danh sách ngày bắt đầu streak
        uint256[] calldata ends,     // Danh sách ngày kết thúc streak
        uint256[] calldata streaks   // Danh sách số ngày streak
    ) external onlyIssuer returns (uint256[] memory ids) {
        uint256 n = learners.length;
        if (n > MAX_BATCH) revert BatchTooLarge(n, MAX_BATCH);
        ids = new uint256[](n);
        for (uint256 i; i < n; ++i) {
            if (learners[i] == address(0))      revert ZeroAddress();
            if (bytes(names[i]).length == 0)   revert EmptyName(i);
            if (streaks[i] == 0)               revert ZeroStreakDays(i);
            if (ends[i] < starts[i])           revert InvalidDateRange(i);
            ids[i] = _issueUnbrokenInner(learners[i], names[i], emails[i],
                uint64(starts[i]), uint64(ends[i]), uint32(streaks[i]));
        }
    }

    // issueVoyageBatch — Phát hành hàng loạt chứng nhận VOYAGE_COMPLETE
    function issueVoyageBatch(
        address[] calldata learners,
        string[] calldata names,
        string[] calldata emails,
        string[]  calldata courses,        // Danh sách tên khoá học
        uint256[] calldata completedAts     // Danh sách timestamp hoàn thành
    ) external onlyIssuer returns (uint256[] memory ids) {
        uint256 n = learners.length;
        if (n > MAX_BATCH) revert BatchTooLarge(n, MAX_BATCH);
        ids = new uint256[](n);
        for (uint256 i; i < n; ++i) {
            if (learners[i] == address(0))      revert ZeroAddress();
            if (bytes(names[i]).length == 0)    revert EmptyName(i);
            if (bytes(courses[i]).length == 0)  revert EmptyCourseName(i);
            // Nếu completedAts[i] == 0 → dùng block.timestamp, ngược lại dùng giá trị truyền vào
            uint64 ts = completedAts[i] > 0 ? uint64(completedAts[i]) : uint64(block.timestamp);
            ids[i] = _issueVoyageInner(learners[i], names[i], emails[i], courses[i], ts);
        }
    }

    // ─── Hàm nội bộ minting — Internal Helpers ───────────────────────────────

    // _issueGrindInner — Hàm internal (chỉ gọi trong contract này và contract con kế thừa)
    // Internal vs Private: internal = có thể gọi từ contract kế thừa, private = không
    function _issueGrindInner(
        address learner, string memory name, string memory email,
        PeriodType pType, string memory pLabel, uint32 studyHours_, uint32 rank
    ) internal returns (uint256 id) {
        // Gọi _mintCore — hạt nhân minting chung cho tất cả loại cert
        // _makeCertId tạo mã: "DT-GRND-" + số pad 5 chữ số → "DT-GRND-00001"
        // ++_grindCount: pre-increment — tăng rồi trả về giá trị mới
        id = _mintCore(learner, name, email, CertType.THE_GRIND,
            _makeCertId("GRND", ++_grindCount));
        // Gán dữ liệu đặc thù của THE_GRIND vào struct GrindData trong achievements[id]
        // storage: tham chiếu trực tiếp đến storage (lưu vĩnh viễn)
        // so với memory: chỉ là bản copy tạm thời
        GrindData storage g = achievements[id].grind;
        g.studyHours = studyHours_; g.rank = rank;
        g.periodType = pType; g.periodLabel = pLabel;
    }

    // _issueUnbrokenInner — Hàm internal mint UNBROKEN
    function _issueUnbrokenInner(
        address learner, string memory name, string memory email,
        uint64 start, uint64 end, uint32 days_
    ) internal returns (uint256 id) {
        id = _mintCore(learner, name, email, CertType.UNBROKEN,
            _makeCertId("UNBR", ++_unbrokenCount));
        UnbrokenData storage u = achievements[id].unbroken;
        u.startDate = start; u.endDate = end; u.streakDays = days_;
    }

    // _issueVoyageInner — Hàm internal mint VOYAGE_COMPLETE
    function _issueVoyageInner(
        address learner, string memory name, string memory email,
        string memory course, uint64 ts
    ) internal returns (uint256 id) {
        id = _mintCore(learner, name, email, CertType.VOYAGE_COMPLETE,
            _makeCertId("VOYG", ++_voyageCount));
        // Gán trực tiếp struct bằng syntax struct literal
        achievements[id].voyage = VoyageData({completedAt: ts, courseName: course});
    }

    // _mintCore — HẠT NHÂN MINTING — Logic chung cho tất cả 3 loại chứng nhận
    // Đây là nơi NFT thực sự được tạo ra trên blockchain
    function _mintCore(
        address learner, string memory name, string memory email,
        CertType ctype, string memory certId
    ) internal returns (uint256 id) {
        // Bước 1: Tăng counter và gán token ID tiếp theo
        // ++_tokenCounter: pre-increment, trả về giá trị sau khi tăng
        id = ++_tokenCounter;

        // Bước 2: Lấy tham chiếu storage đến achievement mới
        // Khi gán: achievements[id] = Achievement{...}
        // Solidity tự động tạo entry mới trong mapping
        Achievement storage a = achievements[id];

        // Bước 3: Gán dữ liệu cơ bản vào achievement
        a.learner = learner;      // Địa chỉ nhận
        a.certType = ctype;       // Loại chứng nhận
        a.certId  = certId;       // Mã chứng nhận
        a.issuedAt = uint64(block.timestamp); // Timestamp phát hành
        a.info.name = name;       // Tên học viên
        a.info.email = email;     // Email học viên

        // Bước 4: Cập nhật learnerAchievements[learner] — thêm token ID vào danh sách
        // .push(id) thêm phần tử vào cuối mảng dynamic
        learnerAchievements[learner].push(id);

        // Bước 5: Mint NFT bằng ERC721
        // _safeMint: mint an toàn. Nếu learner là contract, kiểm tra nó implement onERC721Received
        // Điều này tránh NFT bị gửi đến contract không hỗ trợ NFT (sẽ bị "mắc kẹt" vĩnh viễn)
        _safeMint(learner, id);

        // Bước 6: Emit event — ghi log phát hành thành công
        // Frontend/backend lắng nghe event này để cập nhật UI
        emit AchievementIssued(id, learner, ctype, certId, name);
    }

    // ─── Cert ID — Tạo mã chứng nhận ─────────────────────────────────────────

    // _makeCertId — Tạo mã chứng nhận theo format: "DT-{CODE}-{SEQUENCE}"
    // Ví dụ: "DT-GRND-00001", "DT-UNBR-00042", "DT-VOYG-00100"
    function _makeCertId(string memory code, uint64 seq) internal pure returns (string memory) {
        // abi.encodePacked: ghép chuỗi hiệu quả, không padding
        // "DT-" + code (GRND/UNBR/VOYG) + "-" + số đã pad 5 chữ số
        return string(abi.encodePacked("DT-", code, "-", _pad5(uint256(seq))));
    }

    // _pad5 — Đệm số thành 5 chữ số bằng số 0 phía trước
    // Ví dụ: 1 → "00001", 42 → "00042", 123 → "00123", 12345 → "12345"
    // Đảm bảo tất cả certId có cùng độ dài, thẩm mỹ hơn
    function _pad5(uint256 n) internal pure returns (string memory) {
        bytes memory b = bytes(n.toString()); // Convert số sang bytes string
        if (b.length >= 5) return string(b);  // Nếu đã đủ 5 chữ số → trả về luôn
        bytes memory p = new bytes(5);         // Tạo mảng bytes 5 phần tử
        uint256 off = 5 - b.length;            // offset = số chữ số 0 cần thêm phía trước
        // Vòng for: i < off → gán '0'. i >= off → gán chữ số thực (b[i-off])
        for (uint256 i = 0; i < 5; i++) p[i] = i < off ? bytes1("0") : b[i - off];
        return string(p);
    }

    // ─── tokenURI — Hàm quan trọng nhất — Metadata NFT ───────────────────────
    // Mỗi NFT phải có tokenURI để marketplace (OpenSea, Blur...) và ứng dụng đọc được metadata
    // ERC721 yêu cầu: function tokenURI(uint256 tokenId) public view returns (string)
    // override: ghi đè hàm từ ERC721

    function tokenURI(uint256 tokenId) public view override returns (string memory) {
        // Bước 1: Kiểm tra token tồn tại
        // _ownerOf từ ERC721 — trả về chủ sở hữu. address(0) = chưa mint
        if (_ownerOf(tokenId) == address(0)) revert TokenNotExist(tokenId);

        // Bước 2: Lấy achievement data
        Achievement storage a = achievements[tokenId];

        // Bước 3: Tạo body lines — SVG text cho phần nội dung chính
        // Tùy loại cert mà nội dung khác nhau (số giờ, streak, tên khoá học)
        (string memory line1, string memory line2) = _buildBodyLines(tokenId);

        // Bước 4: Build SVG — gọi thư viện bên ngoài để tạo hình ảnh chứng nhận
        // uint8(a.certType) convert enum sang số: CertType(0) = THE_GRIND, CertType(1) = UNBROKEN...
        string memory svg = DolphintutorSVG.buildSVG(
            DolphintutorSVG.CertType(uint8(a.certType)),
            a.certId, a.info.name, a.info.email,
            line1, line2, tokenId
        );

        // Bước 5: Build JSON metadata — chuẩn ERC721 Metadata
        // Ghép chuỗi JSON thủ công (Solidity không có JSON library)
        string memory json = string(abi.encodePacked(
            '{"name":"',         _certName(tokenId), '",',              // Tên NFT hiển thị
            '"description":"',   _certDesc(a.certType), '",',         // Mô tả
            '"cert_id":"',       a.certId, '",',                       // Mã chứng nhận
            '"learner_name":"',  a.info.name, '",',                    // Tên học viên
            '"learner_email":"', a.info.email, '",',                   // Email học viên
            '"attributes":',     _buildAttrs(tokenId), ',',            // Attributes (traits)
            // image: SVG được encode Base64, đặt trong data URI scheme
            '"image":"data:image/svg+xml;base64,', Base64.encode(bytes(svg)), '"}'
        ));

        // Bước 6: Wrap JSON vào Base64 data URI
        // data:application/json;base64, = prefix cho browser hiểu đây là JSON encoded
        return string(abi.encodePacked(
            "data:application/json;base64,",
            Base64.encode(bytes(json))
        ));
    }

    /// @dev Build body text lines — tạo SVG text cho phần nội dung chính
    /// Tuỳ loại cert mà nội dung khác nhau. Kết quả là 2 chuỗi SVG text
    /// Các chuỗi này sẽ được truyền vào DolphintutorSVG.buildSVG()
    function _buildBodyLines(uint256 tokenId) internal view returns (
        string memory line1, string memory line2
    ) {
        Achievement storage a = achievements[tokenId];
        if (a.certType == CertType.THE_GRIND) {
            // THE_GRIND: "X Hours" + "Period Label · Rank #N"
            GrindData storage g = a.grind;
            // rankStr: nếu rank > 0 thì hiển thị ", Rank #N", ngược lại rỗng
            string memory rankStr = g.rank > 0
                ? string(abi.encodePacked(" &#183; Rank #", uint256(g.rank).toString())) : "";
            // line1: số giờ học, to, đậm, màu gradient accent
            line1 = string(abi.encodePacked(
                '<text x="320" y="136" font-family="Georgia,serif" font-size="28" fill="url(#acc)"',
                ' text-anchor="middle" font-weight="bold">', uint256(g.studyHours).toString(), ' Hours</text>'
            ));
            // line2: nhãn khoảng thời gian + rank (nếu có), nhỏ, màu xám
            line2 = string(abi.encodePacked(
                '<text x="320" y="158" font-family="Georgia,serif" font-size="10" fill="#94a3b8"',
                ' text-anchor="middle">', g.periodLabel, rankStr, '</text>'
            ));
        } else if (a.certType == CertType.UNBROKEN) {
            // UNBROKEN: "N Day Streak" + "DD/MM/YYYY → DD/MM/YYYY"
            UnbrokenData storage u = a.unbroken;
            // line1: số ngày streak, to, đậm
            line1 = string(abi.encodePacked(
                '<text x="320" y="136" font-family="Georgia,serif" font-size="28" fill="url(#acc)"',
                ' text-anchor="middle" font-weight="bold">', uint256(u.streakDays).toString(), ' Day Streak</text>'
            ));
            // line2: date range với mũi tên →, dùng _tsToDateStr convert timestamp → DD/MM/YYYY
            line2 = string(abi.encodePacked(
                '<text x="320" y="158" font-family="Georgia,serif" font-size="10" fill="#94a3b8"',
                ' text-anchor="middle">', _tsToDateStr(u.startDate), ' &#8594; ', _tsToDateStr(u.endDate), '</text>'
            ));
        } else {
            // VOYAGE_COMPLETE: "SUCCESSFULLY COMPLETED" + Tên khoá học + "Completed: DD/MM/YYYY"
            VoyageData storage v = a.voyage;
            // line1: dòng "SUCCESSFULLY COMPLETED" (nhỏ, thưa) + tên khoá học (to, đậm)
            line1 = string(abi.encodePacked(
                '<text x="310" y="129" font-family="Georgia,serif" font-size="9.5" fill="#94a3b8"',
                ' text-anchor="middle" letter-spacing="1">SUCCESSFULLY COMPLETED</text>',
                '<text x="310" y="152" font-family="Georgia,serif" font-size="16" fill="url(#acc)"',
                ' text-anchor="middle" font-weight="bold">', v.courseName, '</text>'
            ));
            // line2: ngày hoàn thành
            line2 = string(abi.encodePacked(
                '<text x="310" y="168" font-family="Georgia,serif" font-size="9.5" fill="#6b7280"',
                ' text-anchor="middle">Completed: ', _tsToDateStr(v.completedAt), '</text>'
            ));
        }
    }

    // ─── Metadata helpers — Hàm tạo metadata bổ sung ─────────────────────────

    // _certName — Tạo tên hiển thị cho NFT trên marketplace
    // Ví dụ: "The Grind [Week 1] - DT-GRND-00001"
    function _certName(uint256 tokenId) internal view returns (string memory) {
        Achievement storage a = achievements[tokenId];
        if (a.certType == CertType.THE_GRIND)
            return string(abi.encodePacked("The Grind [", a.grind.periodLabel, "] - ", a.certId));
        if (a.certType == CertType.UNBROKEN)
            return string(abi.encodePacked("Unbroken ", uint256(a.unbroken.streakDays).toString(), " Days - ", a.certId));
        return string(abi.encodePacked("Voyage Complete: ", a.voyage.courseName, " - ", a.certId));
    }

    // _certDesc — Mô tả ngắn cho từng loại chứng nhận (chuỗi tĩnh)
    function _certDesc(CertType t) internal pure returns (string memory) {
        if (t == CertType.THE_GRIND) return "Awarded for outstanding dedication and study hours. Keep grinding!";
        if (t == CertType.UNBROKEN)  return "Awarded for maintaining an unbroken learning streak. Never stop!";
        return "Awarded for successfully completing a full learning voyage. Well sailed!";
    }

    // _buildAttrs — Tạo mảng JSON attributes — chuẩn OpenSea NFT metadata
    // Attributes hiển thị dạng badge/traits trên marketplace
    // Ví dụ: {trait_type: "Certificate", value: "The Grind"}
    function _buildAttrs(uint256 tokenId) internal view returns (string memory) {
        Achievement storage a = achievements[tokenId];
        return string(abi.encodePacked(
            '[{"trait_type":"Certificate","value":"', _certTypeStr(a.certType), '"},',  // Loại cert
            '{"trait_type":"Cert ID","value":"',      a.certId, '"},',                  // Mã cert
            '{"trait_type":"Learner","value":"',      a.info.name, '"},',               // Tên học viên
            '{"trait_type":"Issued At","value":',     uint256(a.issuedAt).toString(), '}', // Timestamp
            _buildAttrsExtra(tokenId), "]"                                          // Attributes đặc thù + đóng mảng
        ));
    }

    // _buildAttrsExtra — Thêm attributes đặc thù theo từng loại cert
    function _buildAttrsExtra(uint256 tokenId) internal view returns (string memory) {
        Achievement storage a = achievements[tokenId];
        if (a.certType == CertType.THE_GRIND) {
            // THE_GRIND: Period, Study Hours, Rank
            return string(abi.encodePacked(
                ',{"trait_type":"Period","value":"',     a.grind.periodLabel, '"}',
                ',{"trait_type":"Study Hours","value":', uint256(a.grind.studyHours).toString(), '}',
                ',{"trait_type":"Rank","value":',        uint256(a.grind.rank).toString(), '}'
            ));
        }
        if (a.certType == CertType.UNBROKEN) {
            // UNBROKEN: Streak Days, Start Date, End Date
            return string(abi.encodePacked(
                ',{"trait_type":"Streak Days","value":', uint256(a.unbroken.streakDays).toString(), '}',
                ',{"trait_type":"Start Date","value":',  uint256(a.unbroken.startDate).toString(), '}',
                ',{"trait_type":"End Date","value":',    uint256(a.unbroken.endDate).toString(), '}'
            ));
        }
        // VOYAGE_COMPLETE: Course, Completed At
        return string(abi.encodePacked(
            ',{"trait_type":"Course","value":"',       a.voyage.courseName, '"}',
            ',{"trait_type":"Completed At","value":', uint256(a.voyage.completedAt).toString(), '}'
        ));
    }

    // _certTypeStr — Convert enum CertType sang string
    // Ví dụ: CertType.THE_GRIND → "The Grind"
    function _certTypeStr(CertType t) internal pure returns (string memory) {
        if (t == CertType.THE_GRIND) return "The Grind";
        if (t == CertType.UNBROKEN)  return "Unbroken";
        return "Voyage Complete";
    }

    // ─── Timestamp helpers — Chuyển đổi Unix timestamp ─────────────────────

    // _tsToDateStr — Convert Unix timestamp → chuỗi "DD/MM/YYYY"
    // Ví dụ: 1672531200 → "01/01/2023"
    function _tsToDateStr(uint64 ts) internal pure returns (string memory) {
        if (ts == 0) return "N/A"; // Timestamp 0 = không có ngày
        // _tsToYMD: thuật toán chuyển đổi timestamp → ngày/tháng/năm
        (uint256 d, uint256 m, uint256 y) = _tsToYMD(ts);
        // Format: thêm "0" phía trước nếu ngày/tháng < 10
        return string(abi.encodePacked(
            d < 10 ? string(abi.encodePacked("0", d.toString())) : d.toString(), "/",
            m < 10 ? string(abi.encodePacked("0", m.toString())) : m.toString(), "/",
            y.toString()
        ));
    }

    // _tsToYMD — Thuật toán Julian date conversion: timestamp Unix → ngày/tháng/năm
    // Unix timestamp = số giây kể từ 00:00:00 UTC ngày 1/1/1970
    // Không dùng thư viện bên ngoài → tiết kiệm gas
    // Không gọi external function → pure function
    // Thuật toán: chia timestamp cho 86400 (giây/ngày) + offset 719468 (Julian Day Number)
    // Rồi áp dụng công thức chuyển đổi Julian Day → Gregorian calendar
    function _tsToYMD(uint64 ts) internal pure returns (uint256 d, uint256 m, uint256 y) {
        uint256 day = uint256(ts) / 86400 + 719468;  // Chuyển timestamp → số ngày Julian
        uint256 era = day / 146097;                   // Era = chu kỳ 400 năm (146097 ngày)
        uint256 doe = day - era * 146097;            // Day of era = ngày trong era hiện tại
        uint256 yoe = (doe - doe/1460 + doe/36524 - doe/146096) / 365; // Year of era
        y = yoe + era * 400;                         // Năm tuyệt đối
        uint256 doy = doe - (365*yoe + yoe/4 - yoe/100); // Day of year
        uint256 mp  = (5*doy + 2) / 153;             // Month position (March-based)
        d = doy - (153*mp + 2)/5 + 1;               // Ngày trong tháng
        m = mp < 10 ? mp + 3 : mp - 9;              // Tháng (1-12)
        if (m <= 2) y += 1;                         // Nếu tháng Jan/Feb → thuộc năm trước
    }

    // ─── View Getters — Hàm truy vấn dữ liệu (chỉ đọc, không tốn gas ghi) ─────
    // view = chỉ đọc blockchain state, không thay đổi gì
    // Gọi được free từ outside (off-chain read) hoặc từ other contracts (cross-contract call)

    // getLearnerAchievements — Lấy danh sách token IDs của một học viên
    // Frontend gọi: contract.getLearnerAchievements("0x123...")
    function getLearnerAchievements(address learner) external view returns (uint256[] memory) {
        return learnerAchievements[learner];
    }

    // Các hàm đếm — trả về số lượng cert đã phát hành theo từng loại
    function totalSupply()   external view returns (uint256) { return _tokenCounter; }    // Tổng NFT mint
    function grindCount()    external view returns (uint256) { return _grindCount; }     // Tổng THE_GRIND
    function unbrokenCount() external view returns (uint256) { return _unbrokenCount; }  // Tổng UNBROKEN
    function voyageCount()   external view returns (uint256) { return _voyageCount; }    // Tổng VOYAGE

    // getAchievementBase — Lấy thông tin cơ bản của một achievement
    // Trả về nhiều giá trị cùng lúc (tuple) — Solidity hỗ trợ return multiple values
    function getAchievementBase(uint256 id) external view returns (
        address learner,              // Địa chỉ ví nhận
        string memory learnerName,    // Tên học viên
        string memory learnerEmail,   // Email
        uint8 certType,               // Loại cert (uint8 vì enum chỉ có 3 giá trị)
        string memory certId,          // Mã chứng nhận
        uint256 issuedAt               // Timestamp phát hành
    ) {
        Achievement storage a = achievements[id];
        return (a.learner, a.info.name, a.info.email, uint8(a.certType), a.certId, uint256(a.issuedAt));
    }

    // getGrindData — Lấy dữ liệu grind của một achievement
    function getGrindData(uint256 id) external view returns (
        uint8 periodType,             // PeriodType enum → uint8
        string memory periodLabel,    // Nhãn khoảng thời gian
        uint256 studyHours,           // Số giờ học
        uint256 rank                  // Thứ hạng
    ) {
        GrindData storage g = achievements[id].grind;
        return (uint8(g.periodType), g.periodLabel, uint256(g.studyHours), uint256(g.rank));
    }

    // getUnbrokenData — Lấy dữ liệu unbroken của một achievement
    function getUnbrokenData(uint256 id) external view returns (
        uint256 startDate,    // Timestamp bắt đầu streak
        uint256 endDate,      // Timestamp kết thúc streak
        uint256 streakDays    // Số ngày streak
    ) {
        UnbrokenData storage u = achievements[id].unbroken;
        return (uint256(u.startDate), uint256(u.endDate), uint256(u.streakDays));
    }

    // getVoyageData — Lấy dữ liệu voyage của một achievement
    function getVoyageData(uint256 id) external view returns (
        string memory courseName,  // Tên khoá học
        uint256 completedAt        // Timestamp hoàn thành
    ) {
        VoyageData storage v = achievements[id].voyage;
        return (v.courseName, uint256(v.completedAt));
    }

    // ─── Soulbound — NFT không thể chuyển nhượng ──────────────────────────────
    // Soulbound Token (SBT): NFT gắn vĩnh viễn với danh tính người nhận, không thể bán hay chuyển
    // Theo lý thuyết của Vitalik Buterin về "Soulbound NFTs"
    // Đây là chứng nhận học tập — không nên được thương mại hoá

    // override(ERC721): ghi đè hàm transferFrom từ ERC721
    // public: gọi được từ bất kỳ đâu (nhưng luôn revert)
    // pure: không đọc state vì revert ngay lập tức
    // Signature giữ nguyên (from, to, tokenId) nhưng bỏ tên biến vì không dùng đến
    function transferFrom(address, address, uint256) public pure override(ERC721) {
        // Mọi nỗ lực transfer đều revert với lỗi NonTransferable
        // NFT sẽ luôn thuộc về người được mint — không bao giờ thay đổi chủ sở hữu
        revert NonTransferable();
    }

    // ─── Admin — Quản trị contract ───────────────────────────────────────────

    // setAuthorizedIssuer — Cho phép owner thay đổi issuer
    // Dùng khi: thay đổi backend server, upgrade issuer contract, emergency
    // onlyOwner: chỉ chủ sở hữu contract mới được gọi
    function setAuthorizedIssuer(address _issuer) external onlyOwner {
        if (_issuer == address(0)) revert ZeroAddress(); // Không cho phép set về null
        authorizedIssuer = _issuer;        // Cập nhật issuer mới
        emit IssuerUpdated(_issuer);       // Emit event để frontend/backend theo dõi thay đổi
    }
}
