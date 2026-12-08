import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { dmy, pct } from '../../core/format.js';
import { BookCover } from '../../ui/common.jsx';
import Icon from '../../ui/Icon.jsx';
import { STATUS } from './data.js';

/** Chọn thể loại; mục cuối "+ Danh mục mới…" cho phép thêm ngay tại chỗ. */
export function CatPicker({ id, cats, value, onChange, onAdd }) {
  const [adding, setAdding] = useState(false);
  const [label, setLabel] = useState('');
  const save = () => {
    const newId = onAdd(label);
    if (newId) onChange(newId);
    setAdding(false); setLabel('');
  };
  if (adding) {
    return (
      <div style={{ display: 'flex', gap: 6 }}>
        <input id={id} className="input" autoFocus placeholder="Tên danh mục mới" value={label} onChange={(e) => setLabel(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') save(); if (e.key === 'Escape') setAdding(false); }} />
        <button type="button" className="btn sm" onClick={save} disabled={!label.trim()}>Lưu</button>
        <button type="button" className="icon-btn" aria-label="Huỷ" onClick={() => setAdding(false)}><Icon name="close" size={16} /></button>
      </div>
    );
  }
  return (
    <select id={id} className="input" value={value} onChange={(e) => (e.target.value === '__new' ? setAdding(true) : onChange(e.target.value))}>
      {cats.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
      <option value="__new">+ Danh mục mới…</option>
    </select>
  );
}

/**
 * Chỉnh tiến độ đọc: thanh kéo theo %, ô nhập số trang và ô nhập %.
 * Chỉ lưu khi thả thanh kéo hoặc rời ô nhập/Enter, để không ghi liên tục khi kéo.
 */
export function PageInput({ book, onCommit, compact }) {
  const [page, setPage] = useState(book.read);
  const [txt, setTxt] = useState({ page: String(book.read), pct: String(pct(book.read, book.pages)) });
  useEffect(() => { setPage(book.read); setTxt({ page: String(book.read), pct: String(pct(book.read, book.pages)) }); }, [book.read, book.pages]);

  const p = pct(page, book.pages);
  const commit = (n) => { const v = Math.min(book.pages, Math.max(0, Math.round(n))); setPage(v); if (v !== book.read) onCommit(v); else setTxt({ page: String(v), pct: String(pct(v, book.pages)) }); };
  const onKey = (e) => { if (e.key === 'Enter') e.currentTarget.blur(); };

  return (
    <div style={{ marginTop: compact ? 8 : 0 }}>
      <input
        type="range" className="bk-range" min={0} max={100} step={1} value={p}
        aria-label={`Tiến độ đọc ${book.title}`}
        onChange={(e) => { const v = Math.round((Number(e.target.value) / 100) * book.pages); setPage(v); setTxt({ page: String(v), pct: e.target.value }); }}
        onPointerUp={() => commit(page)} onKeyUp={() => commit(page)} onBlur={() => commit(page)}
      />
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', fontSize: 13 }} className="row-sub num">
        <span>Trang</span>
        <input className="input bk-num" inputMode="numeric" aria-label="Số trang đã đọc" value={txt.page}
          onChange={(e) => setTxt({ ...txt, page: e.target.value.replace(/\D/g, '') })}
          onBlur={() => commit(Number(txt.page) || 0)} onKeyDown={onKey} />
        <span>/ {book.pages} ·</span>
        <input className="input bk-num" inputMode="numeric" aria-label="Phần trăm đã đọc" value={txt.pct}
          onChange={(e) => setTxt({ ...txt, pct: e.target.value.replace(/\D/g, '').slice(0, 3) })}
          onBlur={() => commit(((Math.min(100, Number(txt.pct) || 0)) / 100) * book.pages)} onKeyDown={onKey} />
        <span>%</span>
      </div>
    </div>
  );
}

/** Bảng chi tiết một cuốn sách: thể loại, trạng thái, tiến độ, yêu thích, xoá. */
export function BookSheet({ book, cats, catLabel, onClose, onCat, onAddCat, onRead, onStatus, onPages, onFav, onDelete }) {
  const [confirmDel, setConfirmDel] = useState(false);
  const [pages, setPages] = useState(String(book.pages));
  useEffect(() => setPages(String(book.pages)), [book.pages]);
  useEffect(() => {
    const esc = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);

  // Gắn vào body: khung trang có hiệu ứng transform làm lệch vị trí "fixed".
  return createPortal(
    <>
      <div className="sheet-backdrop" onClick={onClose} />
      <div className="sheet bk-sheet" role="dialog" aria-label={book.title}>
        <div className="sheet-grip" />
        <div className="nt-head">
          <h3 style={{ fontSize: 17 }}>Chi tiết sách</h3>
          <button className="bare-btn" onClick={onClose} aria-label="Đóng"><Icon name="close" size={20} /></button>
        </div>
        <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
          <BookCover book={book} width={78} />
          <div className="row-main">
            <div className="row-title" style={{ fontSize: 16 }}>{book.title}</div>
            <div className="row-sub">{book.author}</div>
            <div style={{ display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
              <span className={`chip ${STATUS[book.status].chip}`}>{STATUS[book.status].label}</span>
              <span className="chip"><Icon name="tag" size={11} />{catLabel(book.cat)}</span>
              {book.finished && <span className="chip">Xong {dmy(book.finished)}</span>}
            </div>
          </div>
          <button className="icon-btn" style={{ color: book.fav ? 'var(--mint)' : 'var(--muted)' }} aria-label="Yêu thích" aria-pressed={!!book.fav} onClick={onFav}>
            <Icon name="star" size={18} style={{ fill: book.fav ? 'currentColor' : 'none' }} />
          </button>
        </div>

        <div style={{ display: 'grid', gap: 14, marginTop: 16 }}>
          <div className="field"><label htmlFor="bs-cat">Thể loại</label>
            <CatPicker id="bs-cat" cats={cats} value={book.cat} onChange={onCat} onAdd={onAddCat} /></div>

          <div className="field"><label>Trạng thái</label>
            <div className="tabs seg" style={{ margin: 0 }}>
              {['unread', 'reading', 'read'].map((k) => <button key={k} type="button" className={`tab ${book.status === k ? 'active' : ''}`} onClick={() => onStatus(k)}>{STATUS[k].label}</button>)}
            </div></div>

          <div className="field"><label>Tiến độ đọc</label>
            <PageInput book={book} onCommit={onRead} />
            <div className="muted" style={{ fontSize: 12.5, marginTop: 4 }}>Đạt 100% sẽ tự chuyển sang "Đã đọc".</div></div>

          <div className="form-row" style={{ alignItems: 'flex-end' }}>
            <div className="field" style={{ flex: '0 1 140px' }}><label htmlFor="bs-pages">Tổng số trang</label>
              <input id="bs-pages" className="input" inputMode="numeric" value={pages} onChange={(e) => setPages(e.target.value.replace(/\D/g, ''))} onBlur={() => onPages(pages)} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} /></div>
            {book.status !== 'read' && <button type="button" className="btn sm" style={{ height: 42 }} onClick={() => onStatus('read')}><Icon name="checkCircle" size={16} />Đánh dấu đã đọc xong</button>}
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, borderTop: '1px solid var(--line)', paddingTop: 12 }}>
            <button type="button" className="btn sm ghost" style={{ color: 'var(--rose)' }} onClick={() => (confirmDel ? onDelete() : setConfirmDel(true))}>
              <Icon name="trash" size={15} />{confirmDel ? 'Bấm lần nữa để xoá' : 'Xoá khỏi tủ sách'}
            </button>
            <button type="button" className="btn sm" onClick={onClose}>Xong</button>
          </div>
        </div>
      </div>
    </>,
    document.body,
  );
}
