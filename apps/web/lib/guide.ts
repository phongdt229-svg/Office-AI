// Nội dung hướng dẫn. Đổi tên nút hay ô nhập ở trang nào thì sửa cả ở đây.
import type { IconName } from "@/components/icons";

export type Role = "viewer" | "editor" | "admin" | "owner";
const RANK: Record<string, number> = { viewer: 0, editor: 1, admin: 2, owner: 3 };
export const allows = (role: string, minimum: Role = "viewer") => RANK[role] >= RANK[minimum];

export const ROLE_NAMES: Record<Role, string> = {
  viewer: "Người xem",
  editor: "Biên tập",
  admin: "Quản trị",
  owner: "Chủ sở hữu",
};

export type Step = {
  id: string;
  title: string;
  body: string;
  tips: string[];
  href?: string;
  role?: Role;
  // Đọc dữ liệu thật để biết bước này đã làm chưa
  check?: { path: string; done: (data: unknown) => boolean };
};

const any = (data: unknown) => Array.isArray(data) && data.length > 0;

export const STEPS: Step[] = [
  {
    id: "welcome",
    title: "Chào mừng bạn đến AI Marketing Office",
    body: "Đây là văn phòng marketing mà nhân viên là AI: họ viết kịch bản, làm giọng đọc, hình và dựng video ngắn bán hàng. Bạn là người duyệt cuối cùng. Các bước sau giúp bạn làm được video đầu tiên.",
    tips: ["Bấm “Tiếp theo” để đi từng bước, làm tới đâu hệ thống tự đánh dấu tới đó.", "Tắt lúc nào cũng được, mở lại ở trang Hướng dẫn."],
  },
  {
    id: "brand",
    title: "Khai báo thương hiệu",
    body: "AI viết theo giọng văn và tên thương hiệu bạn khai ở đây.",
    tips: ["Điền “Tên thương hiệu”, giọng văn (ví dụ: thân thiện, ngắn gọn) rồi bấm “Lưu”.", "Lưu xong mới tải được logo và nhạc nền MP3."],
    href: "/brand",
    role: "editor",
    check: { path: "/brand-kit", done: (data) => data !== null },
  },
  {
    id: "products",
    title: "Thêm sản phẩm",
    body: "Giá, điểm mạnh, ưu đãi của sản phẩm được đưa vào kịch bản và câu trả lời bình luận.",
    tips: ["Bấm “Thêm sản phẩm”, điền thông tin rồi lưu.", "Mở lại sản phẩm để tải ảnh hoặc video MP4 quay thật."],
    href: "/products",
    role: "editor",
    check: { path: "/products", done: any },
  },
  {
    id: "staff",
    title: "Lập phòng ban và tuyển nhân viên AI",
    body: "Mỗi nhân viên có chức danh, tính cách và một vai trong dây chuyền làm video.",
    tips: ["Nhập tên phòng ban mới ở cuối trang, rồi bấm “+ Thêm nhân viên” trong phòng đó.", "Chọn “Vai trong dây chuyền”: quản lý, viết kịch bản, làm hình và giọng đọc, dựng video.", "Chưa có nhân viên vẫn làm được video, nhưng không ai mang phong cách riêng."],
    href: "/staff",
    role: "admin",
    check: { path: "/agents", done: any },
  },
  {
    id: "budget",
    title: "Đặt hạn mức chi phí",
    body: "Gọi AI thật là tốn tiền. Đặt trần theo ngày và tháng trước khi làm nhiều video.",
    tips: ["Mức dùng AI: “Giả lập” không tốn tiền, nên dùng để làm quen.", "Chạm 80% hạn mức sẽ có cảnh báo, vượt thì việc làm video tạm dừng."],
    href: "/costs",
    role: "admin",
  },
  {
    id: "create",
    title: "Làm video đầu tiên",
    body: "Gõ một chủ đề, chọn sản phẩm nếu muốn, rồi để nhân viên AI làm.",
    tips: ["Ở trang Duyệt bài, nhập “Chủ đề hoặc từ khoá” rồi bấm nút tạo video.", "Trong lúc chờ, mở trang Văn phòng để xem ai đang làm gì."],
    href: "/review",
    role: "editor",
    check: { path: "/content", done: any },
  },
  {
    id: "approve",
    title: "Xem và duyệt video",
    body: "Không có gì được đăng nếu bạn chưa duyệt.",
    tips: ["Chọn bài ở mục “Chờ duyệt”, xem video, bấm “Duyệt” hoặc “Từ chối”.", "Chưa ưng một cảnh: mở “Lời thoại”, bấm “Sửa” để dựng lại riêng cảnh đó."],
    href: "/review",
    role: "editor",
    check: {
      path: "/content",
      done: (data) => Array.isArray(data) && data.some((item) => item.approval_status === "approved"),
    },
  },
  {
    id: "channels",
    title: "Kết nối kênh và lịch tự động",
    body: "Kết nối Facebook Page hoặc TikTok để đăng, và đặt giờ để AI tự làm video mỗi ngày.",
    tips: ["Cần Page ID hoặc Open ID và access token của kênh.", "Video tự động vẫn nằm chờ bạn duyệt."],
    href: "/settings",
    role: "admin",
    check: { path: "/social-accounts", done: any },
  },
  {
    id: "watch",
    title: "Xem văn phòng làm việc",
    body: "Trang Văn phòng cho thấy nhân viên nào đang bận và việc đang chuyển qua ai.",
    tips: ["Bấm “Xem 3D” để vào văn phòng ba chiều, bấm vào một người để xem họ đang làm gì."],
    href: "/office",
  },
  {
    id: "finish",
    title: "Xong rồi, chúc bạn bán đắt hàng",
    body: "Trang Hướng dẫn giải thích chi tiết từng mục và cách xử lý khi gặp lỗi.",
    tips: ["Chuông ở góc màn hình báo khi có video cần duyệt."],
    href: "/guide",
  },
];

export type Section = {
  title: string;
  icon: IconName;
  href: string;
  intro: string;
  items: { q: string; a: string; role?: Role }[];
};

export const SECTIONS: Section[] = [
  {
    title: "Tổng quan",
    icon: "home",
    href: "/",
    intro: "Toàn cảnh công việc: bài chờ duyệt, đang làm, lượt xem, chi phí, bình luận chưa xử lý.",
    items: [
      { q: "Các thẻ số liệu dùng để làm gì?", a: "Bấm vào thẻ để mở đúng trang chi tiết của con số đó." },
      { q: "Đăng xuất ở đâu?", a: "Nút “Đăng xuất” trong khung chào ở đầu trang Tổng quan." },
    ],
  },
  {
    title: "Văn phòng",
    icon: "office",
    href: "/office",
    intro: "Nhân viên AI theo thời gian thực, dạng thẻ 2D hoặc văn phòng 3D.",
    items: [
      { q: "Chuyển 2D và 3D", a: "Bấm “Xem 3D” hoặc “Xem 2D” ở góc trên. Lựa chọn được nhớ cho lần sau. Máy yếu nên dùng 2D." },
      { q: "Xem một nhân viên đang làm gì", a: "Bấm vào nhân viên. Nếu họ đang chờ duyệt hoặc tạm dừng vì ngân sách, bảng hiện ra có nút đi tới đúng trang cần xử lý." },
      { q: "Đổi khung cảnh 3D", a: "Nút “Ban đêm” hoặc “Ban ngày” để đổi nhanh. Nút “Khung cảnh” để chọn dịp lễ, thời tiết, hoặc để giờ tự chạy theo giờ thật (tối từ 18h đến 6h). Nút “Công ty” để xem bảng thông tin. Kéo chuột để xoay, cuộn để phóng to." },
      { q: "Các trạng thái của nhân viên", a: "Đang rảnh, Đang làm việc, Chờ duyệt, Tạm dừng vì ngân sách, Gặp lỗi." },
    ],
  },
  {
    title: "Duyệt bài",
    icon: "review",
    href: "/review",
    intro: "Tạo video, xem kết quả, duyệt và đăng.",
    items: [
      { q: "Tạo video mới", a: "Nhập chủ đề (ít nhất 3 ký tự), chọn sản phẩm nếu muốn, bấm “Tạo video”. Con số trên nút là chi phí ước tính.", role: "editor" },
      { q: "Duyệt hoặc từ chối", a: "Mở bài đang chờ, xem video rồi bấm “Duyệt” hoặc “Từ chối”. Trên điện thoại có thể vuốt phải để duyệt, vuốt trái để từ chối.", role: "editor" },
      { q: "Sửa một cảnh", a: "Mở “Lời thoại … cảnh”, bấm “Sửa”, đổi lời thoại hoặc mô tả hình ảnh rồi bấm “Dựng lại cảnh này”. Chỉ cảnh đó được làm lại.", role: "editor" },
      { q: "Đăng bài", a: "Bài đã duyệt có mục “Đăng lên tài khoản”: chọn một hoặc nhiều kênh rồi xác nhận. Chưa kết nối kênh thì mục này không hiện.", role: "editor" },
      { q: "Tải video về máy", a: "Bấm “Tải MP4” dưới video." },
      { q: "Ý nghĩa trạng thái", a: "Đang sản xuất: AI đang làm. Chờ duyệt: cần bạn xem. Đã duyệt: đăng được. Lỗi hoặc Tạm dừng vì ngân sách: xử lý nguyên nhân rồi bấm “Chạy lại”." },
    ],
  },
  {
    title: "Lịch nội dung",
    icon: "calendar",
    href: "/calendar",
    intro: "Bài theo ngày, xem theo tuần hoặc tháng.",
    items: [
      { q: "Đổi tuần, tháng", a: "Dùng nút ‹ và ›. Bấm nút ở giữa để đổi giữa xem theo tuần và theo tháng." },
      { q: "Hẹn ngày đăng", a: "Chọn ngày giờ ở ô dưới tên bài.", role: "editor" },
      { q: "Xem đã đăng được chưa", a: "Dưới mỗi bài ghi trạng thái đăng của từng kênh." },
    ],
  },
  {
    title: "Hiệu quả",
    icon: "chart",
    href: "/analytics",
    intro: "Lượt xem, tương tác và chi phí trên 1000 lượt xem của từng video.",
    items: [
      { q: "Nhập số liệu", a: "Bấm “Cập nhật số liệu” ở video, chọn nền tảng, điền views, likes, comments, shares rồi lưu. Hiện chưa tự kéo từ TikTok, Facebook.", role: "editor" },
      { q: "Số liệu dùng làm gì?", a: "Video nhiều lượt xem nhất trong 7 ngày được dùng làm tham khảo khi viết kịch bản mới." },
    ],
  },
  {
    title: "Bình luận",
    icon: "chat",
    href: "/community",
    intro: "Phân loại bình luận và soạn sẵn câu trả lời. Hệ thống không tự trả lời trên mạng xã hội.",
    items: [
      { q: "Phân tích một bình luận", a: "Chọn video, nền tảng, dán nội dung rồi bấm “Phân tích”. AI phân loại (hỏi giá, khen, khiếu nại, spam) và gợi ý câu trả lời; giá lấy từ danh mục sản phẩm.", role: "editor" },
      { q: "Đánh dấu đã xử lý", a: "Sau khi tự trả lời trên Facebook hay TikTok, bấm một trong các nút: Đã trả lời, Đã ẩn, Tự xử lý, Bỏ qua.", role: "editor" },
    ],
  },
  {
    title: "Chi phí",
    icon: "money",
    href: "/costs",
    intro: "Đã tiêu bao nhiêu, ai tiêu, và trần chi tiêu.",
    items: [
      { q: "Chọn mức dùng AI", a: "Giả lập: không tốn tiền, video nền màu không tiếng. Tiết kiệm: AI viết kịch bản thật, giọng và hình giả lập. Đầy đủ: làm thật cả ba, tốn nhất.", role: "admin" },
      { q: "Đặt hạn mức", a: "Nhập USD mỗi ngày và mỗi tháng rồi bấm “Lưu hạn mức”. Vượt trần thì việc làm video tạm dừng, không tốn thêm.", role: "admin" },
      { q: "Giảm chi phí", a: "Giao việc đơn giản cho nhân viên dùng mức “Nhanh, tiết kiệm” (chọn trong hồ sơ nhân viên). Xem thêm gợi ý hiện trên trang này." },
    ],
  },
  {
    title: "Nhân sự",
    icon: "users",
    href: "/staff",
    intro: "Phòng ban và nhân viên AI.",
    items: [
      { q: "Thêm phòng ban, nhân viên", a: "Nhập tên phòng ở cuối trang rồi bấm “Thêm”. Trong phòng, bấm “+ Thêm nhân viên”, điền tên, chức danh, kỹ năng và tính cách.", role: "admin" },
      { q: "Vai trong dây chuyền", a: "Quản lý đọc chủ đề và giao việc; biên kịch viết; người làm hình và giọng; người dựng video. “Không phân vai” thì không tự nhận bước nào.", role: "admin" },
      { q: "Chat thử và khôi phục kỹ năng", a: "Mở hồ sơ nhân viên: ô “Chat thử” để kiểm tra cách trả lời, “Lịch sử kỹ năng” để khôi phục bản cũ.", role: "admin" },
    ],
  },
  {
    title: "Thương hiệu",
    icon: "brand",
    href: "/brand",
    intro: "Quy tắc chung mọi video phải theo.",
    items: [
      { q: "Từ khoá cấm", a: "Mỗi dòng một từ. Được kiểm tra cả khi làm video lẫn khi bạn sửa cảnh.", role: "editor" },
      { q: "Cách đọc", a: "Mỗi dòng dạng “Shopee = Sóp-pi” để giọng đọc phát âm đúng.", role: "editor" },
      { q: "Logo và nhạc nền", a: "Logo (PNG, JPG, WEBP) chèn ở góc video. Nhạc MP3 phải là nhạc bạn có quyền dùng.", role: "editor" },
    ],
  },
  {
    title: "Sản phẩm",
    icon: "box",
    href: "/products",
    intro: "Danh mục hàng để AI viết đúng thông tin.",
    items: [
      { q: "Thêm, sửa, xoá", a: "“Thêm sản phẩm” để tạo mới; bấm vào thẻ sản phẩm để sửa hoặc xoá.", role: "editor" },
      { q: "Dùng ảnh, video thật", a: "Mở sản phẩm đã lưu, tải ảnh hoặc video MP4 (tối đa 50MB). Khi tạo video nhớ chọn sản phẩm đó.", role: "editor" },
    ],
  },
  {
    title: "Tự động hoá",
    icon: "bolt",
    href: "/settings",
    intro: "Lịch tạo video hằng ngày và kênh đăng bài.",
    items: [
      { q: "Đặt lịch", a: "Chọn giờ, nhập từ khoá mỗi dòng một chủ đề (hệ thống xoay vòng theo ngày) hoặc để trống cho AI tự đề xuất, bấm “Thêm lịch”.", role: "admin" },
      { q: "Kết nối kênh", a: "Chọn Facebook Page hoặc TikTok, điền tên hiển thị, Page ID hoặc Open ID và access token. Bấm “Ngắt” để gỡ.", role: "admin" },
    ],
  },
  {
    title: "Nhật ký",
    icon: "log",
    href: "/audit",
    intro: "Ai đã làm gì, lúc nào. Chỉ quản trị viên xem được.",
    items: [{ q: "Tìm một thao tác", a: "Gõ tên thao tác hoặc người làm, lọc theo ngày.", role: "admin" }],
  },
  {
    title: "Tài khoản và thành viên",
    icon: "user",
    href: "/account",
    intro: "Mật khẩu, người cùng làm và quyền của họ.",
    items: [
      { q: "Đổi mật khẩu", a: "Nhập mật khẩu hiện tại và mật khẩu mới (ít nhất 8 ký tự). Các thiết bị khác bị đăng xuất." },
      { q: "Mời người làm cùng", a: "Nhập email và vai trò. Email chưa có tài khoản thì điền thêm họ tên và mật khẩu tạm. Người đã có tài khoản phải bấm “Đồng ý” lời mời mới vào được.", role: "admin" },
      { q: "Bốn vai trò", a: "Người xem: chỉ xem. Biên tập: tạo, sửa, duyệt, đăng. Quản trị: thêm nhân sự, ngân sách, kênh, thành viên. Chủ sở hữu: như quản trị và được trao quyền chủ sở hữu." },
      { q: "Nhiều workspace", a: "Chọn ở ô “Workspace đang làm việc”." },
    ],
  },
  {
    title: "Khi gặp sự cố",
    icon: "spark",
    href: "/guide",
    intro: "Những lỗi hay gặp và cách xử lý.",
    items: [
      { q: "Video chỉ có nền màu, không tiếng", a: "Đang ở chế độ giả lập. Quản trị viên đổi mức dùng AI ở trang Chi phí; máy chủ cũng cần có khoá Gemini." },
      { q: "Video “Tạm dừng vì ngân sách”", a: "Tăng hạn mức ở trang Chi phí (hoặc chờ sang ngày mới), rồi bấm “Chạy lại”." },
      { q: "Video đứng mãi ở “Đang sản xuất”", a: "Máy chủ chạy việc nền (Celery worker) có thể đang tắt, hãy báo người quản lý hệ thống." },
      { q: "“Thử quá nhiều lần” khi đăng nhập", a: "Sai mật khẩu quá 5 lần. Chờ 15 phút rồi thử lại." },
      { q: "Không thấy nút như trong hướng dẫn", a: "Vai trò của bạn không đủ quyền. Hãy nhờ quản trị viên." },
    ],
  },
];
