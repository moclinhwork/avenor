// Thể loại sách: danh mục gợi ý sẵn + đoán thể loại từ tên sách và tác giả.
// Không cần API ngoài: so khớp từ khóa (đã bỏ dấu) với tên sách, tác giả.
// Sách cũ chưa có `cat` vẫn hiển thị đúng vì thể loại được đoán khi đọc (catOf).

export const DEFAULT_CATS = [
  { id: 'kinh-te', label: 'Kinh tế – Tài chính' },
  { id: 'kinh-doanh', label: 'Kinh doanh – Khởi nghiệp' },
  { id: 'marketing', label: 'Marketing' },
  { id: 'ai', label: 'AI – Trí tuệ nhân tạo' },
  { id: 'cntt', label: 'Công nghệ thông tin' },
  { id: 'phat-trien', label: 'Phát triển bản thân' },
  { id: 'tam-ly', label: 'Tâm lý học' },
  { id: 'lich-su', label: 'Lịch sử – Xã hội' },
  { id: 'khoa-hoc', label: 'Khoa học' },
  { id: 'van-hoc', label: 'Văn học – Tiểu thuyết' },
  { id: 'vien-tuong', label: 'Khoa học viễn tưởng' },
  { id: 'triet-hoc', label: 'Triết học – Tâm linh' },
  { id: 'suc-khoe', label: 'Sức khỏe' },
  { id: 'other', label: 'Khác' },
];

// Từ khóa viết không dấu, chữ thường. Cụm càng dài càng được tính điểm cao.
const KEYWORDS = {
  ai: ['artificial intelligence', 'tri tue nhan tao', 'machine learning', 'hoc may', 'deep learning', 'neural network', 'mang no ron', 'chatgpt', 'gpt', 'llm', 'prompt', 'superintelligence', 'sieu tri tue', 'robot', 'generative', 'life 3 0', 'max tegmark', 'kai fu lee', 'nick bostrom', 'stuart russell', 'the coming wave', 'mustafa suleyman', 'co intelligence', 'ethan mollick', 'ai superpowers', 'human compatible'],
  cntt: ['lap trinh', 'lap trinh vien', 'programming', 'programmer', 'code', 'coding', 'software', 'phan mem', 'clean code', 'javascript', 'python', 'java', 'react', 'database', 'co so du lieu', 'du lieu', 'data', 'algorithm', 'algorithms', 'thuat toan', 'devops', 'cloud', 'linux', 'web', 'cong nghe thong tin', 'cntt', 'computer', 'may tinh', 'mang may tinh', 'bao mat', 'security', 'hacker', 'hackers', 'robert c martin', 'martin fowler', 'pragmatic programmer', 'system design', 'cong nghe'],
  marketing: ['marketing', 'tiep thi', 'thuong hieu', 'brand', 'branding', 'quang cao', 'advertising', 'content', 'seo', 'copywriting', 'khach hang', 'customer', 'customers', 'truyen thong', 'philip kotler', 'seth godin', 'al ries', 'jack trout', 'positioning', 'dinh vi', 'purple cow', 'con bo tim', 'contagious', 'hooked', 'storybrand', 'growth hacking'],
  'kinh-te': ['kinh te', 'kinh te hoc', 'economics', 'economy', 'economist', 'tai chinh', 'finance', 'financial', 'dau tu', 'investing', 'investor', 'nha dau tu', 'chung khoan', 'co phieu', 'stock', 'stocks', 'tien bac', 'money', 'wealth', 'giau', 'thinh vuong', 'warren buffett', 'benjamin graham', 'ray dalio', 'thomas piketty', 'robert kiyosaki', 'morgan housel', 'nassim nicholas taleb', 'nassim taleb', 'cha giau cha ngheo', 'rich dad', 'freakonomics', 'capital', 'tu ban', 'black swan', 'thien nga den', 'psychology of money', 'tam ly hoc ve tien'],
  'kinh-doanh': ['kinh doanh', 'business', 'khoi nghiep', 'startup', 'start up', 'lean', 'quan tri', 'quan ly', 'management', 'leadership', 'lanh dao', 'ceo', 'doanh nghiep', 'doanh nhan', 'company', 'zero to one', 'good to great', 'tu tot den vi dai', 'peter thiel', 'jim collins', 'simon sinek', 'start with why', 'ban hang', 'sales', 'shoe dog', 'gay dung', 'elon musk', 'steve jobs', 'jeff bezos', 'amazon', 'okr', 'chien luoc', 'strategy'],
  'phat-trien': ['habit', 'habits', 'thoi quen', 'ky luat', 'discipline', 'self help', 'thanh cong', 'success', 'dac nhan tam', 'how to win friends', 'giao tiep', 'tu duy', 'mindset', 'dong luc', 'motivation', 'nang suat', 'productivity', 'deep work', 'focus', 'tap trung', 'hanh phuc', 'happiness', 'atomic', 'ban than', 'dale carnegie', 'james clear', 'cal newport', 'stephen covey', 'tony robbins', 'brian tracy', 'mark manson', 'ikigai', 'grit', 'nghi giau lam giau', 'think and grow rich', 'napoleon hill', 'robin sharma', 'tuoi tre dang gia bao nhieu', 'rosie nguyen', 'subtle art', 'nghe thuat tinh te', 'lam chu', 'ky nang', 'tu hoc'],
  'tam-ly': ['tam ly', 'tam ly hoc', 'psychology', 'thinking fast', 'thinking fast and slow', 'tu duy nhanh va cham', 'nhan thuc', 'cam xuc', 'emotion', 'emotional', 'tri tue cam xuc', 'emotional intelligence', 'influence', 'thuyet phuc', 'daniel kahneman', 'robert cialdini', 'jordan peterson', 'adam grant', 'carl jung', 'freud', 'behavior', 'hanh vi', 'nudge', 'cu hich', 'predictably irrational', 'phi ly tri', 'dan ariely', 'quiet', 'huong noi'],
  'lich-su': ['lich su', 'history', 'sapiens', 'homo deus', 'chien tranh', 'war', 'the gioi', 'civilization', 'van minh', 'yuval noah harari', 'jared diamond', 'guns germs', 'sung vi trung va thep', 'xa hoi', 'society', 'chinh tri', 'politics', 'dai viet', 'viet nam su luoc', 'trieu dai', 'empire', 'de che'],
  'khoa-hoc': ['khoa hoc', 'science', 'vu tru', 'universe', 'cosmos', 'vat ly', 'physics', 'sinh hoc', 'biology', 'the gene', 'selfish gene', 'brief history of time', 'luoc su thoi gian', 'stephen hawking', 'carl sagan', 'richard dawkins', 'neil degrasse tyson', 'tien hoa', 'evolution', 'hoa hoc', 'chemistry', 'toan hoc', 'mathematics'],
  'van-hoc': ['tieu thuyet', 'novel', 'truyen ngan', 'truyen dai', 'van hoc', 'nha gia kim', 'alchemist', 'midnight library', 'thu vien nua dem', 'klara', 'tomorrow and tomorrow', 'paulo coelho', 'matt haig', 'kazuo ishiguro', 'gabrielle zevin', 'haruki murakami', 'rung na uy', 'nguyen nhat anh', 'to hoai', 'nam cao', 'nguyen du', 'truyen kieu', 'harry potter', 'rowling', 'tap tho', 'poetry', 'fiction', 'hoang tu be', 'little prince', 'ernest hemingway', 'gabriel garcia marquez', 'tram nam co don', 'agatha christie', 'sherlock holmes', 'conan doyle'],
  'vien-tuong': ['dune', 'hail mary', 'sci fi', 'vien tuong', 'science fiction', 'frank herbert', 'andy weir', 'isaac asimov', 'liu cixin', 'luu tu han', 'tam the', 'three body', 'foundation', 'martian', 'nguoi ve tu sao hoa', 'philip k dick', 'orson scott card', 'ender', 'neuromancer', 'william gibson', 'arthur c clarke'],
  'triet-hoc': ['triet', 'triet hoc', 'philosophy', 'meditations', 'suy tuong', 'marcus aurelius', 'seneca', 'stoic', 'stoicism', 'khac ky', 'nietzsche', 'plato', 'socrates', 'khong tu', 'lao tu', 'dao duc kinh', 'phat giao', 'duc phat', 'buddha', 'thien', 'zen', 'tam linh', 'spiritual', 'muon kiep nhan sinh', 'nguyen phong', 'hanh trinh ve phuong dong', 'thich nhat hanh', 'chanh niem', 'mindfulness', 'eckhart tolle', 'power of now', 'suc manh cua hien tai', 'tolstoy'],
  'suc-khoe': ['suc khoe', 'health', 'healthy', 'dinh duong', 'nutrition', 'an uong', 'diet', 'giac ngu', 'sleep', 'why we sleep', 'tap luyen', 'exercise', 'fitness', 'chay bo', 'running', 'born to run', 'yoga', 'outlive', 'peter attia', 'matthew walker', 'benh', 'y hoc', 'medicine', 'song tho', 'longevity', 'truong tho'],
};

/** Chuỗi chữ thường, bỏ dấu tiếng Việt, chỉ giữ chữ và số, cách nhau một dấu cách. */
export const norm = (s) => String(s || '')
  .toLowerCase()
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/đ/g, 'd')
  .replace(/[^a-z0-9]+/g, ' ')
  .trim();

const KW = Object.fromEntries(Object.entries(KEYWORDS).map(([k, list]) => [k, list.map(norm)]));

/** Danh mục đầy đủ: gợi ý sẵn + danh mục người dùng thêm (trước "Khác"). */
export function allCats(custom = []) {
  const base = DEFAULT_CATS.filter((c) => c.id !== 'other');
  return [...base, ...(custom || []), DEFAULT_CATS.find((c) => c.id === 'other')];
}

/**
 * Đoán thể loại của một cuốn sách.
 * - Danh mục người dùng tự thêm: khớp khi tên danh mục xuất hiện trong tên sách.
 * - Sách cùng tác giả mà người dùng đã chọn thể loại: theo thể loại đó.
 * - Còn lại: chấm điểm theo từ khóa; "AI" viết hoa đứng riêng cũng được tính.
 */
export function guessCat(title, author, { custom = [], books = [] } = {}) {
  const text = ` ${norm(`${title} ${author}`)} `;
  const has = (kw) => kw && text.includes(` ${kw} `);
  const score = {};
  const add = (id, n) => { score[id] = (score[id] || 0) + n; };

  for (const [id, list] of Object.entries(KW)) list.forEach((kw) => { if (has(kw)) add(id, kw.split(' ').length); });
  if (/(^|[^A-Za-z])A\.?I\.?([^A-Za-z]|$)/.test(String(title || ''))) add('ai', 2);
  (custom || []).forEach((c) => { if (has(norm(c.label))) add(c.id, 3); });

  const a = norm(author);
  if (a && a !== 'chua ro') {
    const same = books.find((b) => b.cat && norm(b.author) === a);
    if (same) add(same.cat, 3);
  }

  let best = 'other';
  let top = 0;
  allCats(custom).forEach((c) => { if ((score[c.id] || 0) > top) { top = score[c.id]; best = c.id; } });
  return best;
}

/** Thể loại hiển thị của một cuốn: thể loại đã chọn (nếu còn tồn tại) hoặc thể loại đoán. */
export function catOf(book, custom = [], books = []) {
  if (book.cat && allCats(custom).some((c) => c.id === book.cat)) return book.cat;
  return guessCat(book.title, book.author, { custom, books });
}
