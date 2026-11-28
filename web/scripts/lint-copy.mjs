#!/usr/bin/env node
// Quét chữ tiếng Việt tìm dấu hiệu AI slop và sáo ngữ. Không cần thư viện ngoài.
// Chuyển từ công cụ của dự án Sắc Hương, luật viết lại cho dịch vụ xe chia sẻ UEH (13/11/2026).
// Bản trong web/ (28/11/2026): "chúng tôi" và chữ tiếng Anh là lỗi chặn build; bỏ qua tệp test
// và tệp kiểu sinh tự động. Chạy trong `npm run lint` và trước `npm run build`.
// Dùng: node lint-copy.mjs <file|thư mục> [--json] [--max-sentence 28]
// Bỏ qua một dòng: thêm chú thích "copy-ok: <lý do>" trên chính dòng đó.
// Thoát với mã 1 khi có error. Script chỉ bắt phần cơ học, không thay được việc đọc to.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';

const args = process.argv.slice(2);
const asJson = args.includes('--json');
const msIdx = args.indexOf('--max-sentence');
const maxSentence = msIdx >= 0 ? Number(args[msIdx + 1]) : 28;
const targets = args.filter((a, i) => !a.startsWith('--') && (msIdx < 0 || i !== msIdx + 1));
if (!targets.length) {
  console.error('Dùng: node lint-copy.mjs <file|thư mục> [--json] [--max-sentence 28]');
  process.exit(2);
}

const EXTS = new Set(['.html', '.htm', '.tsx', '.jsx', '.ts', '.js', '.mjs', '.json', '.md', '.mdx', '.txt']);
const SKIP = new Set(['node_modules', 'dist', 'build', '.git', '.next', 'public', 'shots', 'scene', 'tools']);
const L = '\\p{L}';
const w = (t) => new RegExp(`(?<![${L}])(?:${t})(?![${L}])`, 'iu');

// Nhóm khớp mục trong .claude/skills/design-hybrid/references/copy-vi.md (gốc repo).
// Bằng chứng cho từng nhóm: .claude/skills/design-hybrid/references/copy-study-vi.md
const RULES = [
  // 1. Kể lại hình, chữ tự giải thích
  ['ke-lai-hinh', 'warn', /(?<![\p{L}])(?:người thuê|người dùng|sinh viên|khách) (?:đứng|nhìn|ngắm|quét|giơ|cầm|bước|chụp|dựng)(?![\p{L}])/iu, 'Kể lại thứ hình đang chiếu. Nói điều hình không nói được, hoặc xóa'],
  ['tu-giai-thich', 'warn', w('bấm vào|nhấn vào|chạm vào|bấm nút|nhấn nút|click vào|kéo để|cuộn để|cuộn xuống|di chuột'), 'Hướng dẫn thao tác. Để giao diện tự nói, hoặc gợi ý một lần thật ngắn'],
  ['tu-giai-thich', 'error', w('bên dưới|bên trên|phía dưới đây|dưới đây|sau đây|phần này|mục này|trang này'), 'Câu đang nói về trang, không nói về dịch vụ'],
  ['tu-giai-thich', 'warn', w('đây là|hình ảnh tham khảo'), 'Khung tự giới thiệu. Nói thẳng sự vật'],
  // 2. Chú thích phòng thủ
  ['phong-thu', 'warn', w('chỉ là minh họa|mang tính minh họa|chỉ mang tính|chưa phải|để dựng trang'), 'Lời rào đón. Nói một lần, một chỗ, thật ngắn'],
  // 3. Từ nội bộ của đồ án
  ['tu-noi-bo', 'error', /(?<![\p{L}])N?FR-\d+|(?<![\p{L}])UJ-\d+/u, 'Số hiệu yêu cầu lộ ra giao diện'],
  ['tu-noi-bo', 'error', w('trình giả lập|thiết bị iot|lệnh xe|cờ vi phạm|sự kiện lái|nhóm hành vi|nguy cơ hỏng|sandbox|pwa|use case|landing page'), 'Từ của PRD hoặc của người làm đồ án. Người thuê không nói vậy'],
  ['tu-noi-bo', 'warn', w('sa bàn|chặng|người thuê|vùng hoạt động|vùng cấm đỗ|tuyến gợi ý|cước tạm tính'), 'Thuật ngữ PRD. Trên trang quảng cáo hãy thử nói bằng lời thường'],
  // 4. Sáo ngữ kiểu AI
  ['sao-ngu-ai', 'error', w('không chỉ'), 'Khuôn "không chỉ... mà còn". Nói thẳng ý chính'],
  ['sao-ngu-ai', 'error', w('trong bối cảnh|trong thời đại|trong xu thế|có thể nói|có thể thấy|đáng chú ý là|tóm lại|nhìn chung|kết luận lại'), 'Khuôn câu rỗng, cắt đi'],
  ['sao-ngu-ai', 'warn', w('đồng thời|bên cạnh đó|hơn nữa|mặt khác|ngoài ra|từ đó|qua đó|nhờ đó|nhằm|đặc biệt là'), 'Từ nối kiểu văn bản. Tách câu'],
  ['sao-ngu-ai', 'error', w('góp phần|đóng vai trò|đóng góp không nhỏ|mang lại giá trị|giá trị đáng kể|một cách toàn diện|một cách bền vững'), 'Vị ngữ rỗng. Nói việc xảy ra'],
  ['sao-ngu-ai', 'warn', w('mang lại|mang đến|tạo nên|tạo dựng|giúp bạn có thể'), 'Động từ rỗng. Dùng động từ cụ thể'],
  // 5. Sáo ngữ ngành di chuyển và app (chính các nhãn thật cũng dùng: xem copy-study-vi.md)
  ['sao-ngu-nganh', 'error', w('giải pháp di chuyển|di chuyển xanh|hành trình xanh|sống xanh|mọi lúc,? mọi nơi|thân thiện với môi trường|mọi hành trình|trải nghiệm tuyệt vời|siêu ứng dụng|hệ sinh thái|vạn tiện ích|chưa bao giờ'), 'Sáo ngữ ngành. Thay bằng con số hoặc một tình huống cụ thể'],
  ['sao-ngu-nganh', 'warn', w('hành trình|trải nghiệm|tiện lợi|nhanh chóng|dễ dàng|linh hoạt|thông minh|tiện ích|hấp dẫn|tuyệt đối|khám phá|đơn giản'), 'Từ mòn, nhãn nào cũng dùng. Nói thẳng nhanh bao nhiêu, dễ ở chỗ nào'],
  ['sao-ngu-marketing', 'error', w('hàng đầu|đẳng cấp|tuyệt vời|hoàn hảo|vượt trội|đột phá|nâng tầm|kiến tạo|khơi nguồn|lan tỏa|lan toả|đồng hành cùng|dẫn đầu'), 'Lời khoe rỗng'],
  ['sao-ngu-marketing', 'warn', w('giải pháp|tối ưu|toàn diện|hiện đại|chuyên nghiệp|thỏa sức'), 'Từ marketing chung'],
  // 6. Giọng giả: nhân hóa, giả trẻ, hứa dễ
  ['nhan-hoa', 'error', /(?<![\p{L}])(?:app|ứng dụng|hệ thống|ai|xe|ví|bản đồ) (?:lắc đầu|gật đầu|ngó|thì thầm|mỉm cười|hiểu bạn|lo cho bạn|chờ bạn|nhớ bạn|biết bạn)(?![\p{L}])/iu, 'Nhân hóa rẻ. Người Việt nói "app không cho", "app báo"'],
  ['gia-tre', 'error', w('nhảy lung tung|khỏi móc|xịn sò|cực chill|quẩy|bung lụa|cháy phố|phá đảo|auto|đỉnh của chóp|hết nước chấm'), 'Giả trẻ. Vui nằm ở xưng hô, không nằm ở mẹo chữ'],
  ['hua-de', 'warn', w('là xong|là lên xe|là đi|chỉ cần|chỉ với|chỉ mất|trong tích tắc|trong nháy mắt|vài giây'), 'Hứa dễ. Cả trang dùng tối đa một lần, và phải đúng với số thao tác thật'],
  // 7. Cấu trúc câu
  ['cau-truc', 'error', /(?<![\p{L}])không phải (?:là )?[^,.]{1,40}[,;] ?(?:mà|đó) (?:là)?/iu, 'Đối lập giả. Nói thẳng vế sau'],
  ['cau-truc', 'warn', /(?<![\p{L}])được [^,.]{1,40}(?<![\p{L}])bởi(?![\p{L}])/iu, 'Bị động Tây hóa "được... bởi". Viết chủ động'],
  ['cau-truc', 'warn', w('được thiết kế|được thực hiện|được tạo ra|được xây dựng|được phát triển|được tích hợp'), 'Bị động Tây hóa'],
  ['cau-truc', 'warn', w('một cách'), '"Một cách + tính từ" thường thừa'],
  ['cau-truc', 'warn', /(?<![\p{L}])(?:việc|sự) (?:sử dụng|thuê|thanh toán|di chuyển|kết hợp|thực hiện|trả xe)(?![\p{L}])/iu, 'Danh hóa. Dùng thẳng động từ'],
  ['cau-truc', 'warn', /(?<![\p{L}])là một(?![\p{L}])/iu, 'Khung "là một". Thường bỏ được'],
  ['cau-truc', 'warn', /[,] (?:góp phần|mang lại|tạo nên|giúp|thúc đẩy|nâng cao|tăng cường)(?![\p{L}])[^.]*\.?$/iu, 'Đuôi ý nghĩa sau dấu phẩy. Cắt đi'],
  // 8. Xưng hô
  ['xung-ho', 'warn', w('quý khách|khách hàng|người dùng'), 'Trên trang quảng cáo gọi "bạn". "Quý khách" chỉ có ở điều khoản'],
  ['xung-ho', 'error', w('chúng tôi|chúng mình|tụi mình'), 'Dịch vụ chưa có đơn vị vận hành thật. Bỏ chủ ngữ hoặc gọi tên dịch vụ'],
  // 9. Nút
  ['nut', 'error', w('tìm hiểu thêm|xem thêm|đọc thêm|khám phá ngay|bắt đầu ngay|trải nghiệm ngay|tìm hiểu ngay|nhấn vào đây|bấm vào đây|xem ngay'), 'Nút rỗng. Động từ + vật, bấm xong được gì'],
  // 10. Dấu câu
  ['dau-cau', 'error', /—|–(?=\s)|\s–/u, 'Gạch dài. Dùng dấu phẩy, hai chấm hoặc tách câu'],
  ['dau-cau', 'error', /[\p{L}\d]!(?:\s|$)/u, 'Chấm than'],
  ['dau-cau', 'error', /\p{Extended_Pictographic}/u, 'Emoji'],
  ['tieng-anh', 'error', /^\s*(?:Cancel|Submit|Loading|Settings|Login|Logout|Save|Delete|Edit|Close|Back|Next|Search|Home|Dashboard|Welcome|Error|Success|Confirm|Continue|Yes|No|OK|Ok|Done)[.!]?\s*$/, 'Nhãn tiếng Anh. Viết bằng tiếng Việt'],
  // Chữ tiếng Anh lọt lên giao diện (từ hay gặp trên nút, nhãn, thông báo).
  ['tieng-anh', 'error', w('the|and|click|here|please|login|log in|logout|sign in|sign up|submit|cancel|loading|welcome|settings|dashboard|password|username|success|your|you'), 'Chữ tiếng Anh trên giao diện. Viết bằng tiếng Việt'],
  ['dau-cau', 'warn', /\.{3}|…/u, 'Ba chấm'],
  // 11. Tiền và số
  ['tien', 'warn', /\d\s?(?:VNĐ|VND|vnđ|₫|đồng)(?![\p{L}])/u, 'Viết tiền kiểu 12.500đ: dấu chấm ngăn nghìn, chữ đ dính liền'],
  ['tien', 'warn', /\d{1,3},\d{3}(?:,\d{3})*\s?đ/u, 'Ngăn nghìn bằng dấu chấm, không dùng dấu phẩy'],
  ['tien', 'warn', /(?<![\p{L}\d])\d+\s?[kK](?![\p{L}])/u, '"k" chỉ hợp tin khuyến mãi. Viết đủ số'],
];

const VI = /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/iu;
const PROPER = /UEH|Việt Nam|TP\.?HCM|VNPay|VNPAY|QR|OTP|GPS|Cơ sở [ABN]/g;

function clean(s) {
  return s
    .replace(/\$\{[^}]*\}/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\\n/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Lớp Tailwind ("mx-auto flex md:px-8") và dữ liệu đường vẽ SVG không phải chữ cho người đọc.
const CLASS_WORD = /^(?:flex|grid|block|inline|hidden|relative|absolute|fixed|sticky|uppercase|lowercase|truncate|italic|underline|group|peer|contents|num|border|rounded|grow|shrink|static|isolate|transition|container|invisible|visible)$/;
function looksLikeClasses(s) {
  if (VI.test(s)) return false;
  const tokens = s.trim().split(/\s+/);
  return tokens.every((t) => /[-:[\]/]/.test(t) || CLASS_WORD.test(t));
}
const SVG_PATH = /^[MLHVCSQTAZmlhvcsqtaz0-9.,\s-]+$/;
// Nhãn tiếng Anh một từ viết hoa (nút, tiêu đề). Chỉ xét từ viết hoa đầu, để giá trị trong mã
// như "success", "loading" không bị bắt nhầm.
const ENGLISH_ONE = /^(?:Cancel|Submit|Loading|Settings|Login|Logout|Save|Delete|Edit|Close|Back|Next|Search|Home|Dashboard|Welcome|Error|Success|Confirm|Continue|Yes|No|OK|Ok|Done)[.!]?$/;

function looksLikeText(s) {
  if (s.length < 3 || !/\p{L}/u.test(s)) return false;
  if (ENGLISH_ONE.test(s.trim())) return true;
  if (looksLikeClasses(s) || SVG_PATH.test(s)) return false;
  if (/===|!==|\$\{|=>/.test(s)) return false; // mã nguồn lọt vào, không phải chữ cho người đọc
  if (!VI.test(s) && s.split(' ').length < 2) return false;
  if (/^(?:https?:|data:|#|\.|\/)/.test(s)) return false;
  if (/[{};=]|=>|\w+\(/.test(s) && !VI.test(s)) return false;
  return true;
}

// Trả về các đoạn chữ của một dòng, theo loại file
function segments(line, ext, state) {
  if (ext === '.md' || ext === '.mdx' || ext === '.txt') return [line];
  const out = [];
  if (ext === '.html' || ext === '.htm') {
    if (/<style/i.test(line)) state.style = true;
    if (state.style) {
      if (/<\/style>/i.test(line)) state.style = false;
      return out;
    }
  }
  for (const m of line.matchAll(/"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|`((?:[^`\\]|\\.)*)`/g)) {
    out.push(m[1] ?? m[2] ?? m[3] ?? '');
  }
  for (const m of line.matchAll(/>([^<>]+)</g)) out.push(m[1]);
  // Chữ JSX nằm riêng một dòng (Biome xuống dòng khi chữ dài): dòng không có ký tự mã nào.
  if (ext === '.tsx' || ext === '.jsx') {
    const t = line.trim();
    const code = /^(?:\/\/|\/\*|\*|[?:&|+.-])/.test(t) || /[<>{}()=;:"'`]/.test(t) || /\w\.\w/.test(t);
    if (t && !code) out.push(t);
  }
  return out;
}

function lintText(text, file, lineNo, findings) {
  const add = (rule, sev, msg, match) =>
    findings.push({ file, line: lineNo, rule, severity: sev, message: msg, match, text: text.slice(0, 110) });
  for (const [rule, sev, re, msg] of RULES) {
    const m = text.match(re);
    if (m) add(rule, sev, msg, m[0]);
  }
  for (const s of text.split(/(?<=[.?!])\s+/)) {
    const n = s.trim().split(/\s+/).length;
    if (n > maxSentence) add('cau-dai', 'warn', `Câu ${n} tiếng. Tách câu`, s.slice(0, 40));
  }
  const sents = text.split(/(?<=[.?!])\s+/).map((s) => s.trim()).filter(Boolean);
  if (sents.length >= 2) {
    const lens = sents.map((s) => s.split(/\s+/).length);
    if (Math.max(...lens) <= 7) add('manh-cau', 'error', 'Mảnh câu nối mảnh câu, văn điện tín. Viết thành câu nói thật, giữ hư từ', text.slice(0, 40));
  }
  const words = text.replace(PROPER, 'x').split(/\s+/).filter((t) => /\p{L}/u.test(t));
  const caps = words.filter((t) => /^\p{Lu}/u.test(t)).length;
  if (words.length >= 3 && words.length <= 12 && caps === words.length) {
    add('title-case', 'warn', 'Viết Hoa Mọi Chữ. Dùng kiểu câu', text.slice(0, 40));
  }
  const upper = text.replace(PROPER, '').match(/(?:\p{Lu}{2,}\s+){3,}\p{Lu}{2,}/u);
  if (upper) add('chu-hoa', 'warn', 'Chữ hoa quá 3 tiếng', upper[0].slice(0, 40));
  const triad = text.match(/(?<![\p{L}])(\p{L}+(?: \p{L}+)?), (\p{L}+(?: \p{L}+)?) và (\p{L}+(?: \p{L}+)?)(?![\p{L}])/u);
  if (triad) add('bo-ba', 'warn', 'Bộ ba đều. Kiểm tra cả ba có thật cần không', triad[0]);
  // Hỏi rồi tự đáp cụt: "Dắt xe mà không có chuyến? Hùng thấy đó."
  for (let i = 0; i < sents.length - 1; i++) {
    if (sents[i].endsWith('?') && sents[i + 1].split(/\s+/).length <= 6) add('hoi-tu-dap', 'warn', 'Hỏi rồi tự đáp cụt. Nói thẳng điều muốn nói', `${sents[i]} ${sents[i + 1]}`.slice(0, 60));
  }
  // Hai vế cùng khuôn ngăn bằng dấu phẩy hoặc dấu chấm: "Chạy êm hơn, chăm ít hơn"
  const halves = text.split(/[,.]\s+/).map((s) => s.trim()).filter(Boolean);
  if (halves.length === 2) {
    const [p, q] = halves.map((s) => s.split(/\s+/));
    if (p.length >= 2 && p.length <= 5 && Math.abs(p.length - q.length) <= 1 && (p[0].toLowerCase() === q[0].toLowerCase() || p[p.length - 1].toLowerCase() === q[q.length - 1].toLowerCase())) {
      add('hai-ve', 'warn', 'Hai vế đối xứng cùng khuôn. Cả trang dùng tối đa một lần', text.slice(0, 60));
    }
  }
  // Nút kết bằng "ngay"
  if (words.length >= 2 && words.length <= 4 && /(?<![\p{L}])ngay$/iu.test(text)) add('nut-ngay', 'warn', 'Nút kết bằng "ngay". Bỏ "ngay", nói thứ nhận được', text);
}

function lintFile(file, findings) {
  const ext = extname(file).toLowerCase();
  const state = {};
  const seen = new Set();
  readFileSync(file, 'utf8').split(/\r?\n/).forEach((raw, i) => {
    if (raw.includes('copy-ok:')) return;
    const head = raw.match(/<h[1-3][^>]*>(.*?)<\/h[1-3]>/);
    if (head && /\.\s*(?:<\/span>)?\s*$/.test(head[1])) {
      findings.push({ file, line: i + 1, rule: 'tieu-de-cham', severity: 'error', message: 'Tiêu đề có dấu chấm cuối', match: '.', text: clean(head[1]).slice(0, 110) });
    }
    const line = raw.length > 20000 ? raw.replace(/data:[^"')\s]+/g, '') : raw;
    for (const seg of segments(line, ext, state)) {
      const text = clean(seg);
      if (!looksLikeText(text)) continue;
      const key = `${i}:${text}`;
      if (seen.has(key)) continue;
      seen.add(key);
      lintText(text, file, i + 1, findings);
    }
  });
}

function walk(p, files) {
  if (statSync(p).isDirectory()) {
    for (const n of readdirSync(p)) if (!SKIP.has(n)) walk(join(p, n), files);
  } else if (EXTS.has(extname(p).toLowerCase()) && !/\.(test|spec)\.[jt]sx?$|\.d\.ts$/.test(p)) files.push(p);
}

const files = [];
for (const t of targets) walk(t, files);
const findings = [];
for (const f of files) lintFile(f, findings);

const errors = findings.filter((f) => f.severity === 'error').length;
const warns = findings.length - errors;
if (asJson) {
  console.log(JSON.stringify({ errors, warns, findings }, null, 2));
} else {
  for (const f of findings) {
    console.log(`${f.severity === 'error' ? 'ERROR' : 'warn '} ${f.file}:${f.line} [${f.rule}] "${f.match}" ${f.message}`);
    console.log(`      ${f.text}`);
  }
  const byRule = {};
  for (const f of findings) byRule[f.rule] = (byRule[f.rule] || 0) + 1;
  console.log(`\n${files.length} file, ${errors} error, ${warns} warn`);
  console.log(Object.entries(byRule).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}: ${v}`).join(' | '));
}
process.exit(errors ? 1 : 0);
