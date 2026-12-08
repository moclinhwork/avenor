import { useState } from 'react';
import { useModule, useNotify } from '../../core/store.jsx';
import { dmy, pct, TODAY, todayIso, uid } from '../../core/format.js';
import { BookCover, Card, PageHead, Tabs } from '../../ui/common.jsx';
import { BarChart, Ring } from '../../ui/charts.jsx';
import Icon from '../../ui/Icon.jsx';
import { finishedIn, STATUS } from './data.js';
import { allCats, catOf, guessCat } from './categories.js';
import { BookSheet, CatPicker, PageInput } from './BookSheet.jsx';

const MONTHS = ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9', 'T10', 'T11', 'T12'];

export default function BooksPage() {
  const [d, set] = useModule('books');
  const notify = useNotify();
  const [tab, setTab] = useState('overview');
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const [note, setNote] = useState({ book: 'b9', text: '' });
  const [nb, setNb] = useState({ title: '', author: '', pages: '', cat: '' });
  const [cat, setCat] = useState('all');
  const [favOnly, setFavOnly] = useState(false);
  const [open, setOpen] = useState(null); // id sách đang mở chi tiết
  const [newCat, setNewCat] = useState('');

  const year = TODAY.getFullYear();
  const done = finishedIn(d.books, year);
  const shown = TODAY.getMonth() + 1;
  const weeksLeft = Math.max(0, Math.ceil((new Date(year, 11, 31) - TODAY) / 6048e5));
  const reading = d.books.filter((x) => x.status === 'reading');
  const perMonth = MONTHS.map((_, i) => done.filter((x) => Number(x.finished.slice(5, 7)) === i + 1).length);
  const counts = { read: d.books.filter((x) => x.status === 'read').length, reading: reading.length, unread: d.books.filter((x) => x.status === 'unread').length };
  const p = pct(done.length, d.yearGoal);
  const custom = d.categories || [];
  const cats = allCats(custom);
  const catLabel = (id) => cats.find((c) => c.id === id)?.label || 'Khác';
  const books = d.books.map((x) => ({ ...x, cat: catOf(x, custom, d.books) }));
  const favCount = d.books.filter((x) => x.fav).length;
  const catCounts = cats.map((c) => ({ ...c, n: books.filter((x) => x.cat === c.id).length }));
  const shelf = books.filter((x) => (filter === 'all' || x.status === filter)
    && (cat === 'all' || x.cat === cat)
    && (!favOnly || x.fav)
    && (`${x.title} ${x.author}`.toLowerCase().includes(q.toLowerCase())));
  const opened = books.find((x) => x.id === open);

  const upd = (id, fn) => set((s) => ({ ...s, books: s.books.map((x) => (x.id === id ? fn(x) : x)) }));
  // Đặt số trang đã đọc: đủ trang thì tự chuyển "Đã đọc", bớt lại thì về "Đang đọc".
  const setRead = (id, n) => {
    const b = d.books.find((x) => x.id === id);
    if (b && b.status !== 'read' && Number(n) >= b.pages) notify(`Đọc xong "${b.title}" · đã chuyển sang Đã đọc`);
    upd(id, (x) => {
    const read = Math.min(x.pages, Math.max(0, Math.round(Number(n) || 0)));
    if (read >= x.pages) return { ...x, read, status: 'read', finished: x.finished || todayIso };
    const { finished, ...rest } = x;
    return { ...rest, read, status: read > 0 || x.status !== 'unread' ? 'reading' : 'unread' };
    });
  };
  const setStatus = (id, st) => upd(id, (x) => {
    if (st === 'read') return { ...x, status: 'read', read: x.pages, finished: x.finished || todayIso };
    const { finished, ...rest } = x;
    if (st === 'unread') return { ...rest, status: 'unread', read: 0 };
    return { ...rest, status: 'reading', read: x.read >= x.pages ? 0 : x.read };
  });
  const finish = (id) => { setStatus(id, 'read'); notify('Đã chuyển sang Đã đọc'); };
  const addCat = (label) => {
    const l = label.trim();
    if (!l) return null;
    const hit = cats.find((c) => c.label.toLowerCase() === l.toLowerCase());
    if (hit) return hit.id;
    const id = `c-${uid()}`;
    set((s) => ({ ...s, categories: [...(s.categories || []), { id, label: l }] }));
    notify(`Đã thêm danh mục "${l}"`);
    return id;
  };
  const removeCat = (id) => {
    set((s) => ({ ...s, categories: (s.categories || []).filter((c) => c.id !== id), books: s.books.map(({ cat: c, ...x }) => (c === id ? x : { ...x, ...(c ? { cat: c } : {}) })) }));
    if (cat === id) setCat('all');
    notify('Đã xoá danh mục, sách được phân loại lại tự động');
  };
  // Mở Tủ sách với bộ lọc tương ứng (bấm từ số liệu ở Tổng quan).
  const goShelf = (f = {}) => {
    setFilter(f.status || 'all'); setCat(f.cat || 'all'); setFavOnly(!!f.fav); setQ('');
    setTab('shelf');
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const nbGuess = guessCat(nb.title, nb.author, { custom, books: d.books });

  return (
    <div className="fade-in">
      <PageHead title="Sách" subtitle="Đọc nhiều hơn, học nhiều hơn, lớn lên mỗi ngày." />
      <Tabs value={tab} onChange={setTab} tabs={[{ id: 'overview', label: 'Tổng quan' }, { id: 'shelf', label: 'Tủ sách' }, { id: 'goal', label: 'Mục tiêu năm' }, { id: 'notes', label: 'Ghi chú' }]} />

      {tab === 'overview' && (
        <div className="stack">
          <div className="grid g-main">
            <div className="stack">
              <section className="card" style={{ display: 'flex', alignItems: 'center', gap: 18, flexWrap: 'wrap' }}>
                <Ring value={p} size={150} thickness={14} color="var(--lav)">
                  <div style={{ textAlign: 'center' }}><div style={{ fontSize: 24, fontWeight: 800, letterSpacing: '-0.02em' }}>{done.length} / {d.yearGoal}</div><div style={{ fontSize: 13 }}>cuốn</div></div>
                </Ring>
                <div style={{ flex: 1, minWidth: 150, borderLeft: '1px solid var(--line)', paddingLeft: 18 }}>
                  <div style={{ fontSize: 14.5 }}>Mục tiêu đọc {year}</div>
                  <div className="big-num" style={{ fontSize: 34 }}>{done.length} / {d.yearGoal}</div>
                  <div style={{ color: 'var(--good)', fontWeight: 700, fontSize: 15 }}>Đạt {p}%</div>
                  <div className="muted" style={{ fontSize: 12.5, marginTop: 4 }}>Còn {Math.max(0, d.yearGoal - done.length)} cuốn · {weeksLeft} tuần</div>
                </div>
              </section>
              <Card title="Sách đã đọc" icon="chart" action={<span className="chip">Năm {year}</span>}>
                <BarChart labels={MONTHS} series={[{ name: 'Sách', color: 'var(--lav)', values: perMonth }]} height={170} />
              </Card>
              <div className="grid g3" style={{ gridTemplateColumns: 'repeat(3, minmax(0,1fr))', gap: 10 }}>
                {[['book', '', 'Tổng số sách', d.books.length, 'all'], ['checkCircle', 'good', 'Đã đọc', counts.read, 'read'], ['layers', '', 'Chưa đọc', counts.unread, 'unread']].map(([ic, tone, l, v, st]) => (
                  <button key={l} type="button" className="card bk-stat" style={{ padding: 14 }} onClick={() => goShelf({ status: st })} aria-label={`Xem danh sách: ${l}`}>
                    <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span className={`icon-tile ${tone}`} style={{ width: 34, height: 34 }}><Icon name={ic} size={18} /></span>
                      <Icon name="chevR" size={16} className="muted" />
                    </span>
                    <span style={{ display: 'block', fontSize: 13.5, marginTop: 10 }}>{l}</span>
                    <span className="stat-value" style={{ display: 'block', fontSize: 26 }}>{v}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="stack">
              <Card title="Phân loại tủ sách" icon="layers">
                <div className="grid g3" style={{ gridTemplateColumns: 'repeat(3, minmax(0,1fr))' }}>
                  {[['read', 'var(--mint)'], ['reading', 'var(--lav)'], ['unread', 'var(--faint)']].map(([k, c]) => (
                    <button key={k} type="button" className="bk-plain bk-link" onClick={() => goShelf({ status: k })}><div className="num" style={{ fontSize: 26, fontWeight: 600 }}><i style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 9, background: c, marginRight: 6, verticalAlign: 6 }} />{counts[k]}</div><div className="muted" style={{ fontSize: 12.5 }}>{STATUS[k].label}</div></button>
                  ))}
                </div>
                <div style={{ display: 'flex', height: 8, borderRadius: 9, overflow: 'hidden', marginTop: 12, gap: 2 }}>
                  <i style={{ flex: counts.read, background: 'var(--mint)' }} /><i style={{ flex: counts.reading, background: 'var(--lav)' }} /><i style={{ flex: counts.unread, background: 'var(--surface-3)' }} />
                </div>
              </Card>
              <Card title="Theo thể loại" icon="tag" action={<button className="chip mint" style={{ border: 0 }} onClick={() => goShelf({ fav: true })}><Icon name="star" size={12} />Yêu thích {favCount}</button>}>
                <div className="list">
                  {catCounts.filter((c) => c.n > 0).sort((a, b) => b.n - a.n).map((c) => (
                    <button key={c.id} type="button" className="row bk-plain bk-link" onClick={() => goShelf({ cat: c.id })}>
                      <div className="row-main"><div className="row-title" style={{ fontSize: 14 }}>{c.label}</div>
                        <div style={{ height: 6, borderRadius: 9, background: 'var(--surface-3)', marginTop: 6, overflow: 'hidden' }}><i style={{ display: 'block', height: '100%', width: `${pct(c.n, d.books.length)}%`, background: 'var(--lav)' }} /></div>
                      </div>
                      <span className="num" style={{ fontWeight: 700 }}>{c.n}</span>
                      <Icon name="chevR" size={15} className="muted" />
                    </button>
                  ))}
                </div>
              </Card>
              <Card title="Phút đọc 7 ngày" icon="clock">
                <BarChart labels={['T6', 'T7', 'CN', 'T2', 'T3', 'T4', 'T5']} series={[{ name: 'Phút', color: 'var(--mint)', values: d.sessions }]} height={130} highlight={6} />
              </Card>
            </div>
          </div>
          <Card title="Đang đọc" icon="book" action={<span className="muted" style={{ fontSize: 12.5 }}>Kéo thanh hoặc nhập số trang / %</span>}>
            {reading.length === 0 && <div className="muted">Chưa có cuốn nào đang đọc. Vào Tủ sách và bấm "Bắt đầu đọc".</div>}
            <div className="grid g2" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 320px), 1fr))' }}>
              {reading.map((x) => (
                <div key={x.id} style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
                  <button type="button" className="bk-plain" onClick={() => setOpen(x.id)} aria-label={`Chi tiết ${x.title}`}><BookCover book={x} width={70} /></button>
                  <div className="row-main">
                    <button type="button" className="bk-plain bk-link" onClick={() => setOpen(x.id)}><div className="row-title">{x.title}</div><div className="row-sub">{x.author} · {catLabel(catOf(x, custom, d.books))}</div></button>
                    <PageInput book={x} onCommit={(n) => setRead(x.id, n)} compact />
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
                      <button className="btn sm ghost" onClick={() => setRead(x.id, x.read + 20)}>+20 trang</button>
                      <button className="btn sm" onClick={() => finish(x.id)}><Icon name="check" size={15} />Đọc xong</button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {tab === 'shelf' && (
        <div className="stack">
          <div className="form-row">
            <div className="field" style={{ flex: '2 1 220px' }}><label htmlFor="b-q">Tìm sách</label><input id="b-q" className="input" placeholder="Tên sách hoặc tác giả" value={q} onChange={(e) => setQ(e.target.value)} /></div>
            <div className="tabs seg" style={{ margin: 0, flex: '1 1 260px' }}>{[['all', 'Tất cả'], ['reading', 'Đang đọc'], ['read', 'Đã đọc'], ['unread', 'Chưa đọc']].map(([k, l]) => <button key={k} className={`tab ${filter === k ? 'active' : ''}`} onClick={() => setFilter(k)}>{l}</button>)}</div>
          </div>
          <div className="form-row" style={{ alignItems: 'flex-end' }}>
            <div className="field" style={{ flex: '1 1 200px' }}><label htmlFor="b-cat">Thể loại</label>
              <select id="b-cat" className="input" value={cat} onChange={(e) => setCat(e.target.value)}>
                <option value="all">Tất cả thể loại</option>
                {catCounts.map((c) => <option key={c.id} value={c.id}>{c.label} ({c.n})</option>)}
              </select></div>
            <button type="button" className={`btn sm ${favOnly ? '' : 'ghost'}`} style={{ height: 42 }} aria-pressed={favOnly} onClick={() => setFavOnly(!favOnly)}>
              <Icon name="star" size={15} style={{ fill: favOnly ? 'currentColor' : 'none' }} />Yêu thích ({favCount})
            </button>
            {(filter !== 'all' || cat !== 'all' || favOnly || q) && <button type="button" className="btn sm ghost" style={{ height: 42 }} onClick={() => goShelf()}>Bỏ lọc</button>}
          </div>
          <div className="muted" style={{ fontSize: 13 }}>{shelf.length} cuốn{favOnly ? ' yêu thích' : ''}{filter !== 'all' ? ` · ${STATUS[filter].label}` : ''}{cat !== 'all' ? ` · ${catLabel(cat)}` : ''}</div>
          {shelf.length === 0 && <div className="card muted">Không có sách nào khớp bộ lọc.</div>}
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 300px), 1fr))' }}>
            {shelf.map((x) => (
              <section key={x.id} className="card" style={{ display: 'flex', gap: 12, padding: 12, cursor: 'pointer' }} onClick={() => setOpen(x.id)}>
                <BookCover book={x} width={62} />
                <div className="row-main">
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                    <div className="row-title">{x.title}</div>
                    <button className="icon-btn" style={{ width: 30, height: 30, color: x.fav ? 'var(--mint)' : 'var(--muted)' }} aria-label="Yêu thích" aria-pressed={!!x.fav} onClick={(e) => { e.stopPropagation(); upd(x.id, (y) => ({ ...y, fav: !y.fav })); }}><Icon name="star" size={15} style={{ fill: x.fav ? 'currentColor' : 'none' }} /></button>
                  </div>
                  <div className="row-sub">{x.author} · {x.pages} trang</div>
                  <div style={{ display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
                    <span className={`chip ${STATUS[x.status].chip}`}>{STATUS[x.status].label}{x.status === 'reading' ? ` (${pct(x.read, x.pages)}%)` : ''}</span>
                    <span className="chip"><Icon name="tag" size={11} />{catLabel(x.cat)}</span>
                    {x.finished && <span className="chip">Xong {dmy(x.finished)}</span>}
                    {x.status === 'unread' && <button className="chip mint" style={{ border: 0 }} onClick={(e) => { e.stopPropagation(); setStatus(x.id, 'reading'); }}>Bắt đầu đọc</button>}
                    {x.status === 'reading' && <button className="chip mint" style={{ border: 0 }} onClick={(e) => { e.stopPropagation(); finish(x.id); }}>Đọc xong</button>}
                  </div>
                </div>
              </section>
            ))}
          </div>
          <Card title="Thêm sách vào tủ" icon="plus">
            <div className="form-row">
              <div className="field" style={{ flex: '2 1 180px' }}><label htmlFor="nb-t">Tên sách</label><input id="nb-t" className="input" value={nb.title} onChange={(e) => setNb({ ...nb, title: e.target.value })} /></div>
              <div className="field" style={{ flex: '2 1 160px' }}><label htmlFor="nb-a">Tác giả</label><input id="nb-a" className="input" value={nb.author} onChange={(e) => setNb({ ...nb, author: e.target.value })} /></div>
              <div className="field"><label htmlFor="nb-p">Số trang</label><input id="nb-p" className="input" inputMode="numeric" value={nb.pages} onChange={(e) => setNb({ ...nb, pages: e.target.value })} /></div>
              <div className="field" style={{ flex: '2 1 200px' }}>
                <label htmlFor="nb-c">Thể loại {!nb.cat && nb.title.trim() && <span className="muted" style={{ fontWeight: 500 }}>· gợi ý tự động</span>}</label>
                <CatPicker id="nb-c" cats={cats} value={nb.cat || nbGuess} onChange={(c) => setNb({ ...nb, cat: c })} onAdd={addCat} />
              </div>
              <button className="btn sm" style={{ height: 42 }} onClick={() => {
                if (!nb.title.trim()) return notify('Nhập tên sách');
                set((s) => ({ ...s, books: [{ id: uid(), title: nb.title.trim(), author: nb.author.trim() || 'Chưa rõ', status: 'unread', pages: Number(nb.pages) || 300, read: 0, colors: ['#24433b', '#d9fff1'], fav: false, cat: nb.cat || nbGuess }, ...s.books] }));
                setNb({ title: '', author: '', pages: '', cat: '' }); notify(`Đã thêm vào tủ sách · ${catLabel(nb.cat || nbGuess)}`);
              }}><Icon name="plus" size={16} />Thêm</button>
            </div>
          </Card>
          <Card title="Danh mục thể loại" icon="tag">
            <div className="muted" style={{ fontSize: 13, marginBottom: 10 }}>Sách mới được tự gợi ý thể loại theo tên sách và tác giả; bấm vào một cuốn để đổi. Bấm danh mục để lọc.</div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {catCounts.map((c) => (
                <span key={c.id} className={`chip ${cat === c.id ? 'mint' : ''}`} style={{ paddingRight: c.id.startsWith('c-') ? 4 : 10 }}>
                  <button type="button" className="bk-plain" onClick={() => setCat(cat === c.id ? 'all' : c.id)}>{c.label} · {c.n}</button>
                  {c.id.startsWith('c-') && <button type="button" className="bk-plain" style={{ display: 'inline-flex' }} aria-label={`Xoá danh mục ${c.label}`} onClick={() => removeCat(c.id)}><Icon name="close" size={13} /></button>}
                </span>
              ))}
            </div>
            <div className="form-row" style={{ marginTop: 12 }}>
              <div className="field" style={{ flex: '2 1 200px' }}><label htmlFor="b-newcat">Thêm danh mục mới</label><input id="b-newcat" className="input" placeholder="Ví dụ: Nuôi dạy con, Nấu ăn" value={newCat} onChange={(e) => setNewCat(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { addCat(newCat); setNewCat(''); } }} /></div>
              <button className="btn sm ghost" style={{ height: 42 }} onClick={() => { if (!newCat.trim()) return notify('Nhập tên danh mục'); addCat(newCat); setNewCat(''); }}><Icon name="plus" size={16} />Thêm danh mục</button>
            </div>
          </Card>
        </div>
      )}

      {tab === 'goal' && (
        <div className="grid g-main">
          <Card title={`Mục tiêu năm ${year}`} icon="target" glow>
            <div style={{ display: 'flex', gap: 20, alignItems: 'center', flexWrap: 'wrap' }}>
              <Ring value={p} size={170} thickness={16} color="var(--mint)">
                <div><div className="num" style={{ fontSize: 34, fontWeight: 700 }}>{done.length}/{d.yearGoal}</div><div className="muted">cuốn</div></div>
              </Ring>
              <div style={{ display: 'grid', gap: 12 }}>
                <div><div className="num" style={{ fontSize: 30, fontWeight: 700 }}>{Math.max(0, d.yearGoal - done.length)}</div><div className="muted">cuốn còn lại</div></div>
                <div className="field"><label htmlFor="b-goal">Số sách mỗi năm</label>
                  <select id="b-goal" className="input" value={d.yearGoal} onChange={(e) => { set((s) => ({ ...s, yearGoal: Number(e.target.value) })); notify('Đã cập nhật mục tiêu'); }}>{[6, 8, 10, 12, 15, 18, 24, 30].map((n) => <option key={n} value={n}>{n} cuốn</option>)}</select></div>
              </div>
            </div>
          </Card>
          <Card title="Hoàn thành gần đây" icon="check">
            <div className="list">
              {[...done].sort((a, b) => b.finished.localeCompare(a.finished)).slice(0, 6).map((x) => (
                <div className="row" key={x.id}>
                  <BookCover book={x} width={38} />
                  <div className="row-main"><div className="row-title">{x.title}</div><div className="row-sub">{x.author}</div></div>
                  <span className="row-sub">{dmy(x.finished)}</span>
                  <span className="icon-tile" style={{ width: 24, height: 24, borderRadius: 99, background: 'var(--mint)', color: 'var(--on-accent)' }}><Icon name="check" size={14} stroke={2.6} /></span>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {tab === 'notes' && (
        <div className="grid g-main">
          <div className="stack">
            {[...d.notes].sort((a, b) => b.date.localeCompare(a.date)).map((n) => {
              const bk = d.books.find((x) => x.id === n.book);
              return (
                <section key={n.id} className="card" style={{ display: 'flex', gap: 14 }}>
                  <Icon name="pen" size={20} className="mint" />
                  <div className="row-main">
                    <p style={{ fontStyle: 'italic', fontSize: 15 }}>“{n.text}”</p>
                    <div className="row-sub" style={{ marginTop: 6 }}>{bk?.title} · {dmy(n.date)}</div>
                  </div>
                </section>
              );
            })}
          </div>
          <Card title="Ghi chú mới" icon="pen">
            <div style={{ display: 'grid', gap: 10 }}>
              <div className="field"><label htmlFor="n-book">Sách</label><select id="n-book" className="input" value={note.book} onChange={(e) => setNote({ ...note, book: e.target.value })}>{d.books.filter((x) => x.status !== 'unread').map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}</select></div>
              <div className="field"><label htmlFor="n-text">Ý tưởng, trích dẫn</label><textarea id="n-text" className="input" rows={4} value={note.text} onChange={(e) => setNote({ ...note, text: e.target.value })} /></div>
              <button className="btn" onClick={() => { if (!note.text.trim()) return; set((s) => ({ ...s, notes: [{ id: uid(), book: note.book, text: note.text.trim(), date: todayIso }, ...s.notes] })); setNote({ ...note, text: '' }); notify('Đã lưu ghi chú'); }}><Icon name="plus" size={18} />Lưu ghi chú</button>
            </div>
          </Card>
        </div>
      )}

      {opened && (
        <BookSheet
          book={opened} cats={cats} catLabel={catLabel}
          onClose={() => setOpen(null)}
          onCat={(c) => { upd(opened.id, (x) => ({ ...x, cat: c })); if (cats.some((k) => k.id === c)) notify(`Đã chuyển sang ${catLabel(c)}`); }}
          onAddCat={addCat}
          onRead={(n) => setRead(opened.id, n)}
          onStatus={(st) => setStatus(opened.id, st)}
          onPages={(n) => upd(opened.id, (x) => { const pages = Math.max(1, Math.round(Number(n) || x.pages)); return { ...x, pages, read: Math.min(x.read, pages) }; })}
          onFav={() => upd(opened.id, (x) => ({ ...x, fav: !x.fav }))}
          onDelete={() => { set((s) => ({ ...s, books: s.books.filter((x) => x.id !== opened.id) })); setOpen(null); notify('Đã xoá khỏi tủ sách'); }}
        />
      )}
    </div>
  );
}
