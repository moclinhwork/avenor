// IP thật của người gọi, dùng cho giới hạn đăng nhập sai.
// App chỉ nhận kết nối qua Caddy (cổng 127.0.0.1 hoặc mạng Docker nội bộ). Caddy ghi IP mà nó thấy vào
// CUỐI header X-Forwarded-For; các giá trị phía trước do trình duyệt tự gửi nên giả được, không tin.
// Kết nối không đi qua proxy nội bộ thì bỏ qua header, dùng IP của kết nối.
const strip = (ip) => String(ip || '').trim().replace(/^::ffff:/i, '');
const isProxy = (ip) => /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1$|f[cd][0-9a-f]{2}:)/i.test(ip);

export function clientIp(req) {
  const peer = strip(req.socket?.remoteAddress);
  if (!isProxy(peer)) return peer;
  const hops = String(req.headers['x-forwarded-for'] || '').split(',').map(strip).filter(Boolean);
  return hops.length ? hops[hops.length - 1] : peer;
}
