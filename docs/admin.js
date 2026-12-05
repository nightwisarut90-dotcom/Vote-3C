// หน้าแอดมิน: ล็อกอิน + ดูผลโหวต
(function () {
  const cfg = window.APP_CONFIG || {};
  const app = document.getElementById('app');
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MO = ['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];
  const pad = n => String(n).padStart(2, '0');
  const fmt = iso => { const d = new Date(iso); return `${d.getDate()} ${MO[d.getMonth()]} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const DEMO = new URLSearchParams(location.search).has('demo');
  const voteUrl = new URL('index.html' + (DEMO ? '?demo' : ''), location.href).href;

  // ---------- การเชื่อมต่อ ----------
  let api;
  if (DEMO) {
    const d = window.DEMO_API();
    let inn = false;
    api = { session: async () => inn, login: async () => { inn = true; }, logout: async () => { inn = false; }, isAdmin: async () => true, loadAll: d.loadAll, setOpen: d.setOpen };
  } else {
    if (!cfg.SUPABASE_URL || cfg.SUPABASE_URL.includes('YOUR-') || !window.supabase) {
      app.innerHTML = '<div class="err">ยังไม่ได้ตั้งค่าการเชื่อมต่อฐานข้อมูล (แก้ไฟล์ config.js) หรือโหลดไลบรารีไม่สำเร็จ</div>';
      return;
    }
    const sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
    const all = async (table, cols, order) => { // ดึงครบทุกแถว (Supabase ให้ครั้งละ 1000)
      let out = [], from = 0;
      for (;;) {
        const { data, error } = await sb.from(table).select(cols).order(order).range(from, from + 999);
        if (error) throw error;
        out = out.concat(data); if (data.length < 1000) return out; from += 1000;
      }
    };
    api = {
      session: async () => { const { data } = await sb.auth.getSession(); return !!data.session; },
      login: async (email, pw) => { const { error } = await sb.auth.signInWithPassword({ email, password: pw }); if (error) throw error; },
      logout: () => sb.auth.signOut(),
      isAdmin: async () => { const { data, error } = await sb.rpc('is_admin'); if (error) throw error; return !!data; },
      loadAll: async () => {
        const [st, categories, employees, votes] = await Promise.all([
          sb.from('settings').select('*').eq('id', 1).single(),
          all('categories', 'code,title,subtitle,description,sort', 'sort'),
          all('employees', 'emp_code,first_name,last_name,nickname,department,position,vote_group,past_winner,can_vote', 'emp_code'),
          all('votes', 'voter_code,category_code,candidate_code,reason,created_at', 'created_at')]);
        if (st.error) throw st.error;
        return { settings: st.data, categories, employees, votes };
      },
      setOpen: async open => { const { error } = await sb.from('settings').update({ is_open: open }).eq('id', 1); if (error) throw error; }
    };
  }

  // ---------- ล็อกอิน ----------
  function vLogin(msg) {
    $('lo').hidden = true;
    app.innerHTML = `<form class="login" id="fl" novalidate><h2>เข้าสู่ระบบแอดมิน</h2>
      <p class="lead">สำหรับฝ่ายบุคคลและผู้ดูแลระบบเท่านั้น</p>
      ${DEMO ? '<p class="small">โหมดทดลอง: กดเข้าสู่ระบบได้เลย ไม่ต้องกรอก</p>' : `
      <label for="em">อีเมล</label><input id="em" type="email" autocomplete="username">
      <label for="pw">รหัสผ่าน</label><input id="pw" type="password" autocomplete="current-password">`}
      <div class="err" id="err" role="alert">${esc(msg || '')}</div>
      <button class="btn" id="go" type="submit">เข้าสู่ระบบ</button></form>`;
    $('fl').onsubmit = async e => {
      e.preventDefault();
      const go = $('go'), err = $('err');
      go.disabled = true; go.textContent = 'กำลังเข้าสู่ระบบ...'; err.textContent = '';
      try { await api.login(DEMO ? '' : $('em').value.trim(), DEMO ? '' : $('pw').value); await start(); }
      catch (ex) { console.error(ex); err.textContent = 'อีเมลหรือรหัสผ่านไม่ถูกต้อง'; go.disabled = false; go.textContent = 'เข้าสู่ระบบ'; }
    };
  }

  // ---------- แดชบอร์ด ----------
  let D = null, timer = null, openRows = new Set(), filter = '', grp = 'STAFF';
  const GL = cfg.GROUP_LABELS || { STAFF: 'หน่วยงานทั่วไป', MGMT: 'หน่วยบริหาร' };
  async function refresh() {
    try { D = await api.loadAll(); draw(); }
    catch (ex) { console.error(ex); app.innerHTML = `<div class="err">โหลดข้อมูลไม่สำเร็จ: ${esc(ex.message || ex)}</div>`; }
  }

  function draw() {
    const emp = Object.fromEntries(D.employees.map(e => [e.emp_code, e]));
    const P = c => emp[c] || { emp_code: c, first_name: c, last_name: '', nickname: '', department: '' };
    const nm = p => `${p.first_name} ${p.last_name}`.trim() + (p.nickname ? ` (${p.nickname})` : '');
    const nick = p => p.nickname || p.first_name;
    const sub = p => p.position || p.department || '';
    const grpOf = code => (emp[code] && emp[code].vote_group) || 'STAFF';
    // สถิติของแต่ละกลุ่ม (g = null คือรวมทั้งหมด)
    const stat = g => {
      const el = D.employees.filter(e => e.can_vote && (!g || e.vote_group === g));
      const vs = new Set(D.votes.filter(v => !g || grpOf(v.voter_code) === g).map(v => v.voter_code));
      const voted = el.filter(e => vs.has(e.emp_code)).length;
      return { el, voted, pct: el.length ? Math.round(voted / el.length * 100) : 0, miss: el.filter(e => !vs.has(e.emp_code)) };
    };
    const ALL = stat(null), groups = Object.keys(GL).map(g => ({ g, ...stat(g) }));
    const cur = groups.find(x => x.g === grp) || groups[0];
    const votes = D.votes.filter(v => grpOf(v.voter_code) === cur.g); // คะแนนของกลุ่มที่เลือก
    const ballots = {}; // ผู้โหวต -> {cat: vote}
    votes.forEach(v => { (ballots[v.voter_code] ??= { t: v.created_at, c: {} }).c[v.category_code] = v; });
    const voters = Object.keys(ballots);
    const voted = voters.length, miss = cur.miss;
    const last = D.votes.length ? fmt(D.votes[D.votes.length - 1].created_at) : '-';

    const boards = D.categories.map(c => {
      const g = {};
      votes.filter(v => v.category_code === c.code).forEach(v => (g[v.candidate_code] ??= []).push(v));
      const rows = Object.entries(g).sort((a, b) => b[1].length - a[1].length || P(a[0]).first_name.localeCompare(P(b[0]).first_name, 'th'));
      const max = rows.length ? rows[0][1].length : 1;
      const top = rows.filter(r => r[1].length === max);
      const lead = rows.length ? `<div class="lead-box"><small>${top.length > 1 ? `คะแนนเท่ากัน ${top.length} คน` : 'นำอยู่ตอนนี้'}</small>
          <div>${top.map(r => esc(nm(P(r[0])))).join('<br>')}</div><span>${max} คะแนน จาก ${voted} เสียง</span></div>`
        : '<p class="hint">ยังไม่มีคะแนน</p>';
      let rank = 0, prev = -1;
      return `<div class="bd"><div class="bd-h"><div class="cb">${esc(c.code)}</div><div><h3>${esc(c.title)}</h3><p>${esc(c.subtitle)}</p></div></div>${lead}
        ${rows.map(([id, vs], k) => { if (vs.length !== prev) { rank = k + 1; prev = vs.length; } const p = P(id), key = c.code + '|' + id;
          return `<details class="row" data-k="${esc(key)}" ${openRows.has(key) ? 'open' : ''}><summary><span class="rk">${rank}</span>
            <span class="nm">${esc(nm(p))}<small>${esc(sub(p))}</small><span class="bar"><i style="width:${vs.length / max * 100}%"></i></span></span>
            <span class="sc">${vs.length}<small>เหตุผล</small></span></summary>
            <ul class="rsn">${vs.map(v => `<li><b>จากคุณ${esc(nick(P(v.voter_code)))} · ${esc(sub(P(v.voter_code)))} · ${fmt(v.created_at)}</b>${esc(v.reason)}</li>`).join('')}</ul></details>`; }).join('')}</div>`;
    }).join('');

    $('lo').hidden = false;
    app.innerHTML = `<div class="adh"><div><h2>${esc(D.settings.title)}</h2>
        <p class="lead" style="margin:4px 0 0">โหวตล่าสุด ${last} · <span class="pill ${D.settings.is_open ? 'on' : 'off'}">${D.settings.is_open ? 'เปิดรับโหวตอยู่' : 'ปิดรับโหวตแล้ว'}</span></p></div>
        <div class="tools"><button class="btn-sm" id="rf">รีเฟรช</button><button class="btn-sm" id="csv">ดาวน์โหลด CSV</button>
        <button class="btn-sm" id="tg">${D.settings.is_open ? 'ปิดรับโหวต' : 'เปิดรับโหวต'}</button></div></div>
      <div class="kpi">
        <div class="k"><small>โหวตแล้ว (รวมทุกกลุ่ม)</small><b>${ALL.voted} / ${ALL.el.length} คน</b><div class="meter"><i style="width:${ALL.pct}%"></i></div></div>
        ${groups.map(x => `<div class="k"><small>${esc(GL[x.g])}</small><b>${x.voted} / ${x.el.length} คน</b><div class="meter"><i style="width:${x.pct}%"></i></div></div>`).join('')}
        <div class="k"><small>ถูกเลือกไม่ได้ (เคยได้รางวัล)</small><b>${D.employees.filter(e => e.past_winner).length} คน</b></div>
      </div>
      <div class="gtabs" role="tablist">${groups.map(x => `<button role="tab" data-g="${x.g}" aria-selected="${x.g === cur.g}">${esc(GL[x.g])}<small>${x.voted}/${x.el.length} คน · ${x.pct}%</small></button>`).join('')}</div>
      <p class="lead">ผลของกลุ่ม<b>${esc(GL[cur.g])}</b> · กดที่ชื่อเพื่อดูเหตุผลที่ถูกเลือก</p>
      <div class="boards">${boards}</div>
      <div class="tbl-h"><h2 style="font-size:26px">ใครโหวตใคร · ${esc(GL[cur.g])}</h2>
        <div style="flex:1;max-width:340px"><label for="fq" style="margin-top:0">ค้นหาชื่อ ชื่อเล่น หรือรหัส</label><input id="fq" type="search" value="${esc(filter)}"></div></div>
      <div class="scroll"><table class="stack"><thead><tr><th>ผู้โหวต</th><th>แผนก</th>${D.categories.map(c => `<th>${esc(c.code)}</th>`).join('')}<th style="text-align:right">เวลา</th></tr></thead><tbody id="tb"></tbody></table></div>
      <details class="fold"><summary>รายชื่อคนที่ยังไม่โหวต กลุ่ม${esc(GL[cur.g])} (${miss.length} คน)</summary>
        <div class="chips">${miss.map(p => `<span>${esc(nick(p))} · ${esc(sub(p))}</span>`).join('') || 'ครบทุกคนแล้ว'}</div></details>
      <details class="fold" id="qrd"><summary>QR Code สำหรับให้พนักงานสแกน</summary>
        <div class="qr"><div id="qrbox"></div><div><p>ลิงก์หน้าโหวต<br><code>${esc(voteUrl)}</code></p>
        <button class="btn-sm" id="qrdl">บันทึกรูป QR</button></div></div></details>`;

    const L = ['ผู้โหวต', 'แผนก', ...D.categories.map(c => c.code), 'เวลา'];
    const tb = $('tb'), fq = $('fq');
    const drawT = () => {
      filter = fq.value; const s = filter.trim().toLowerCase();
      const match = id => { const p = P(id); return [p.emp_code, p.first_name, p.last_name, p.nickname].some(t => (t || '').toLowerCase().includes(s)); };
      const rows = voters.slice().reverse().filter(v => !s || match(v) || Object.values(ballots[v].c).some(x => match(x.candidate_code)));
      tb.innerHTML = rows.length ? rows.map(v => { const p = P(v), b = ballots[v];
        const cells = [esc(nm(p)), esc(sub(p)), ...D.categories.map(c => b.c[c.code] ? esc(nick(P(b.c[c.code].candidate_code))) : '-'), fmt(b.t)];
        return `<tr>${cells.map((t, k) => `<td data-l="${esc(L[k])}"${k === cells.length - 1 ? ' class="t"' : ''}>${t}</td>`).join('')}</tr>`; }).join('')
        : `<tr><td colspan="${L.length}">${voters.length ? 'ไม่พบรายการที่ค้นหา' : 'ยังไม่มีคนโหวต'}</td></tr>`;
    };
    fq.oninput = drawT; drawT();
    app.querySelectorAll('details.row').forEach(d => d.ontoggle = () => d.open ? openRows.add(d.dataset.k) : openRows.delete(d.dataset.k));
    app.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { grp = b.dataset.g; filter = ''; draw(); });
    $('rf').onclick = refresh;
    $('tg').onclick = async () => {
      const b = $('tg'); b.disabled = true;
      try { await api.setOpen(!D.settings.is_open); await refresh(); } catch (ex) { console.error(ex); b.disabled = false; b.textContent = 'เปลี่ยนสถานะไม่สำเร็จ'; }
    };
    $('csv').onclick = () => {
      const q = x => `"${String(x ?? '').replace(/"/g, '""')}"`;
      const head = ['เวลา', 'กลุ่ม', 'รหัสผู้โหวต', 'ผู้โหวต', 'แผนกผู้โหวต', 'หัวข้อ', 'รหัสผู้ถูกเลือก', 'ผู้ถูกเลือก', 'แผนกผู้ถูกเลือก', 'เหตุผล'];
      const lines = D.votes.map(v => { const a = P(v.voter_code), b = P(v.candidate_code);
        return [fmt(v.created_at), GL[grpOf(v.voter_code)] || grpOf(v.voter_code), a.emp_code, nm(a), a.department, v.category_code, b.emp_code, nm(b), b.department, v.reason].map(q).join(','); });
      const blob = new Blob(['﻿' + [head.map(q).join(','), ...lines].join('\r\n')], { type: 'text/csv;charset=utf-8' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'ผลโหวต3C.csv'; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    };
    if (window.QRCode) {
      new window.QRCode($('qrbox'), { text: voteUrl, width: 220, height: 220, correctLevel: window.QRCode.CorrectLevel.M });
      $('qrdl').onclick = () => { const c = $('qrbox').querySelector('canvas'); if (!c) return;
        const a = document.createElement('a'); a.href = c.toDataURL('image/png'); a.download = 'qr-vote-3c.png'; a.click(); };
    } else { $('qrdl').hidden = true; }
  }

  // ---------- เริ่ม ----------
  async function start() {
    if (!(await api.session())) return vLogin();
    let ok = false;
    try { ok = await api.isAdmin(); } catch (ex) { console.error(ex); }
    if (!ok) { await api.logout(); return vLogin('บัญชีนี้ไม่มีสิทธิ์แอดมิน กรุณาติดต่อผู้ดูแลระบบ'); }
    await refresh();
    clearInterval(timer); timer = setInterval(() => { if (!document.hidden && document.activeElement?.id !== 'fq') refresh(); }, 60000);
  }
  $('lo').onclick = async () => { clearInterval(timer); await api.logout(); D = null; vLogin(); };
  start();
})();
