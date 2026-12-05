// หน้าโหวตสำหรับพนักงาน
(function () {
  const cfg = window.APP_CONFIG || {};
  const app = document.getElementById('app');
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MO = ['มกราคม','กุมภาพันธ์','มีนาคม','เมษายน','พฤษภาคม','มิถุนายน','กรกฎาคม','สิงหาคม','กันยายน','ตุลาคม','พฤศจิกายน','ธันวาคม'];
  const pad = n => String(n).padStart(2, '0');
  const DEMO = new URLSearchParams(location.search).has('demo');

  // ---------- การเชื่อมต่อข้อมูล ----------
  let api;
  if (DEMO) {
    api = window.DEMO_API();
  } else {
    if (!cfg.SUPABASE_URL || cfg.SUPABASE_URL.includes('YOUR-') || !window.supabase) {
      app.innerHTML = '<div class="err">ยังไม่ได้ตั้งค่าการเชื่อมต่อฐานข้อมูล (แก้ไฟล์ config.js) หรือโหลดไลบรารีไม่สำเร็จ</div>';
      return;
    }
    const sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, { auth: { persistSession: false } });
    const call = async (fn, args) => { const { data, error } = await sb.rpc(fn, args); if (error) throw error; return data; };
    api = {
      info: () => call('get_info'),
      ballot: (code, birth) => call('get_ballot', { p_code: code, p_birth: birth }),
      submit: (code, birth, votes) => call('submit_votes', { p_code: code, p_birth: birth, p_votes: votes })
    };
  }

  const MSG = {
    not_found: 'ไม่พบข้อมูลที่ตรงกัน กรุณาตรวจสอบรหัสพนักงานและวันเกิดอีกครั้ง หากยังไม่ได้ กรุณาติดต่อฝ่ายบุคคล',
    closed: 'ขณะนี้ปิดรับการโหวตแล้ว ขอบคุณที่ให้ความสนใจ',
    past_winner: 'มีคนที่เลือกไว้เคยได้รับรางวัลแล้ว กรุณาเปลี่ยนคน',
    self: 'ไม่สามารถเลือกตัวเองได้ กรุณาเปลี่ยนคน',
    wrong_group: 'มีคนที่เลือกไว้อยู่นอกกลุ่มของคุณ กรุณาเริ่มใหม่อีกครั้ง',
    reason: 'กรุณาเขียนเหตุผลให้ครบทุกข้อ',
    invalid: 'ข้อมูลไม่ครบถ้วน กรุณาเริ่มใหม่อีกครั้ง',
    network: 'เชื่อมต่อระบบไม่ได้ กรุณาตรวจสอบอินเทอร์เน็ต แล้วลองใหม่อีกครั้ง'
  };
  const fmtTime = iso => { const d = new Date(iso); return `${d.getDate()} ${MO[d.getMonth()]} เวลา ${pad(d.getHours())}:${pad(d.getMinutes())} น.`; };

  // ---------- สถานะ ----------
  let S;
  const reset = () => { S = { step: 0, cred: null, data: null, picks: [], reasons: [], edit: false, form: {} }; };
  reset();
  const nCat = () => S.data ? S.data.categories.length : 3;
  const total = () => nCat() + 2;
  const byCode = code => S.data.candidates.find(c => c.code === code);
  const fullName = p => `${p.first_name} ${p.last_name}`.trim();
  const nameNick = p => fullName(p) + (p.nickname ? ` (${p.nickname})` : '');
  const sub = p => p.position || p.department || '';
  const ini = p => esc((p.nickname || p.first_name || '?').slice(0, 2));

  function stepper(i) {
    const n = total();
    const labels = ['ยืนยันตัวตน', ...(S.data ? S.data.categories.map(c => 'เลือก ' + c.code) : ['เลือก C1','เลือก C2','เลือก C3']), 'ตรวจทานคำตอบ'];
    // หลังยืนยันตัวตนผ่าน: แสดงคำทักทายเหนือแถบความคืบหน้า
    const me = S.data && S.data.me;
    const hi = me && i > 0 ? `<div class="hello"><span class="hello-av" aria-hidden="true">${esc((me.first_name || '?').slice(0, 1))}</span>
      <div><b>สวัสดี คุณ${esc(me.first_name)}</b><small>รหัสพนักงาน ${esc(me.code)} · ขอบคุณที่มาร่วมโหวต</small></div></div>` : '';
    return `${hi}<div class="steps" style="grid-template-columns:repeat(${n},minmax(0,1fr))">${labels.map((_, k) => `<i class="${k <= i ? 'on' : ''}"></i>`).join('')}</div>
      <div class="steplbl">ขั้นที่ ${i + 1} จาก ${n} · ${labels[i]}</div>`;
  }

  function render() {
    $('who').textContent = cfg.COMPANY_NAME || (S.data ? `สวัสดี คุณ${S.data.me.nickname || S.data.me.first_name}` : 'โหวตพนักงานดีเด่น');
    window.scrollTo(0, 0);
    if (S.step === 0) return vVerify();
    if (S.step <= nCat()) return vCat(S.step - 1);
    if (S.step === nCat() + 1) return vReview();
    vDone();
  }

  // ---------- ขั้นที่ 1: ยืนยันตัวตน ----------
  function vVerify() {
    const yNow = new Date().getFullYear() + 543;
    const f = S.form;
    const num = !!cfg.EMP_CODE_NUMERIC;
    app.innerHTML = `<form class="scr" id="fv" novalidate>${stepper(0)}
      <h2>ยืนยันตัวตน</h2>
      <p class="lead">กรอกรหัสพนักงานและวันเกิดของคุณ เพื่อยืนยันว่าเป็นพนักงานจริง</p>
      <label for="code">รหัสพนักงาน</label>
      <input id="code" autocomplete="off" autocapitalize="characters" spellcheck="false"
        ${num ? 'inputmode="numeric" pattern="[0-9]*"' : ''} placeholder="${esc(cfg.EMP_CODE_EXAMPLE || '')}" value="${esc(f.code || '')}">
      <fieldset><legend>วันเกิด</legend>
        <div class="dob">
          <select id="dd" aria-label="วัน"><option value="">วัน</option>${Array.from({ length: 31 }, (_, i) => `<option ${f.d == i + 1 ? 'selected' : ''}>${i + 1}</option>`).join('')}</select>
          <select id="mm" aria-label="เดือน"><option value="">เดือน</option>${MO.map((m, i) => `<option value="${i + 1}" ${f.m == i + 1 ? 'selected' : ''}>${m}</option>`).join('')}</select>
          <select id="yy" aria-label="ปี พ.ศ."><option value="">ปี พ.ศ.</option>${Array.from({ length: 65 }, (_, i) => yNow - 15 - i).map(y => `<option ${f.y == y ? 'selected' : ''}>${y}</option>`).join('')}</select>
        </div></fieldset>
      <div id="err" class="err" role="alert"></div>
      <button class="btn" id="go" type="submit">ยืนยันตัวตน</button>
      <p class="small">ข้อมูลนี้ใช้เพื่อยืนยันตัวตนเท่านั้น โหวตได้คนละ 1 ครั้ง และฝ่ายบุคคลจะเห็นว่าคุณเลือกใคร เพื่อใช้ประกอบการพิจารณารางวัล</p>
    </form>
    <div class="adm-entry"><span>สำหรับฝ่ายบุคคล / ผู้ดูแลระบบ</span>
      <a class="btn-sm" href="admin.html${DEMO ? '?demo' : ''}">เข้าสู่ระบบแอดมิน</a></div>`;
    $('fv').onsubmit = async e => {
      e.preventDefault();
      const code = $('code').value.trim(), d = +$('dd').value, m = +$('mm').value, y = +$('yy').value;
      S.form = { code, d, m, y };
      const err = $('err'), go = $('go');
      err.textContent = '';
      if (!code || !d || !m || !y) { err.textContent = 'กรุณากรอกรหัสพนักงานและเลือกวันเกิดให้ครบทุกช่อง'; return; }
      const dt = new Date(y - 543, m - 1, d);
      if (dt.getMonth() !== m - 1) { err.textContent = 'วันที่ไม่ถูกต้อง กรุณาตรวจสอบวันเกิดอีกครั้ง'; return; }
      const birth = `${y - 543}-${pad(m)}-${pad(d)}`;
      go.disabled = true; go.textContent = 'กำลังตรวจสอบ...';
      try {
        const r = await api.ballot(code, birth);
        if (r && r.reason === 'voted') { vVoted(r); return; }
        if (!r || !r.ok) {
          err.textContent = MSG[r && r.reason] || MSG.invalid;
        } else {
          S.cred = { code, birth }; S.data = r;
          if (r.title && !cfg.VOTE_HEADER) $('title').textContent = r.title;
          S.picks = r.categories.map(() => null); S.reasons = r.categories.map(() => '');
          S.step = 1; render(); return;
        }
      } catch (ex) { console.error(ex); err.textContent = MSG.network; }
      go.disabled = false; go.textContent = 'ยืนยันตัวตน';
    };
  }

  // ---------- ขั้นที่ 2..: เลือกแต่ละ C ----------
  function personBtn(p) {
    let why = '';
    if (p.past_winner) why = 'เคยได้รับรางวัลแล้ว ไม่สามารถเลือกได้';
    else if (p.code === S.data.me.code) why = 'ไม่สามารถเลือกตัวเองได้';
    return `<li><button type="button" data-id="${esc(p.code)}" ${why ? 'disabled aria-disabled="true"' : ''}>
      <span class="av">${ini(p)}</span>
      <span><span class="who">${esc(nameNick(p))}</span><span class="sub">${esc(sub(p))}</span>${why ? `<span class="why">${why}</span>` : ''}</span>
    </button></li>`;
  }

  function vCat(i) {
    const c = S.data.categories[i], pk = S.picks[i] ? byCode(S.picks[i]) : null;
    const min = S.data.min_reason || 10;
    const last = i === nCat() - 1;
    const next = S.edit ? 'บันทึก แล้วกลับไปตรวจทาน' : (last ? 'ยืนยัน แล้วไปตรวจทาน' : `ยืนยัน แล้วไป ${esc(S.data.categories[i + 1].code)}`);
    app.innerHTML = `<div class="scr">${stepper(i + 1)}
      <div class="cc"><div class="cb">${esc(c.code)}</div><div><h2>${esc(c.title)}</h2>${c.subtitle ? `<p class="th">${esc(c.subtitle)}</p>` : ''}${c.description ? `<p>${esc(c.description)}</p>` : ''}</div></div>
      ${pk ? `<label>คนที่คุณเลือก</label>
        <div class="pick"><span class="av">${ini(pk)}</span><div><span class="who">${esc(nameNick(pk))}</span><span class="sub">${esc(sub(pk))}</span></div>
        <button type="button" class="link" id="chg">เปลี่ยน</button></div>
        <label for="rs">ทำไมถึงเลือกคนนี้</label>
        <textarea id="rs" maxlength="1000" placeholder="เล่าสั้นๆ ว่าเขาทำอะไรที่ตรงกับหัวข้อนี้">${esc(S.reasons[i])}</textarea>
        <div class="cnt" id="cnt"></div>`
      : `<label for="q">ค้นหาพนักงานที่คุณอยากเลือก</label>
        <input id="q" type="search" autocomplete="off" placeholder="พิมพ์ชื่อจริง หรือชื่อเล่น">
        <ul class="res" id="res"></ul>`}
      <button class="btn" id="nx" ${pk ? '' : 'disabled'}>${next}</button>
      <button class="btn2" id="bk">ย้อนกลับ</button></div>`;
    if (pk) {
      const rs = $('rs'), nx = $('nx'), cnt = $('cnt');
      const upd = () => {
        S.reasons[i] = rs.value; const L = rs.value.trim().length; nx.disabled = L < min;
        cnt.textContent = L < min ? `พิมพ์อีกอย่างน้อย ${min - L} ตัวอักษร` : `${L} ตัวอักษร · เรียบร้อย`;
      };
      rs.oninput = upd; upd(); rs.focus();
      $('chg').onclick = () => { S.picks[i] = null; render(); };
    } else {
      const q = $('q'), res = $('res');
      const draw = () => {
        const s = q.value.trim().toLowerCase();
        if (!s) { res.innerHTML = '<li class="hint">เริ่มพิมพ์ แล้วรายชื่อจะขึ้นด้านล่าง</li>'; return; }
        const m = S.data.candidates.filter(p => [p.first_name, p.last_name, p.nickname, fullName(p)].some(x => (x || '').toLowerCase().includes(s))).slice(0, 10);
        res.innerHTML = m.length ? m.map(personBtn).join('') : `<li class="hint">ไม่พบชื่อ "${esc(q.value)}" ลองพิมพ์ให้สั้นลง</li>`;
      };
      q.oninput = draw; draw(); q.focus();
      res.onclick = e => { const b = e.target.closest('button[data-id]'); if (!b || b.disabled) return; S.picks[i] = b.dataset.id; render(); };
    }
    $('nx').onclick = () => { S.step = S.edit ? nCat() + 1 : S.step + 1; S.edit = false; render(); };
    $('bk').onclick = () => {
      if (S.edit) { S.edit = false; S.step = nCat() + 1; }
      else if (S.step === 1) { S.data = null; S.cred = null; S.step = 0; }
      else S.step--;
      render();
    };
  }

  // ---------- ตรวจทาน ----------
  function vReview() {
    app.innerHTML = `<div class="scr">${stepper(nCat() + 1)}
      <h2>ตรวจทานคำตอบ</h2><p class="lead">ตรวจสอบให้ถูกต้องก่อนส่ง เมื่อส่งแล้วจะแก้ไขไม่ได้</p>
      ${S.data.categories.map((c, i) => { const p = byCode(S.picks[i]); return `<div class="rv"><div class="rv-h"><b>${esc(c.code)} · ${esc(c.subtitle || c.title)}</b><button class="link" data-e="${i}">แก้ไข</button></div>
        <div class="who">${esc(nameNick(p))}</div><p>${esc(S.reasons[i].trim())}</p></div>`; }).join('')}
      <div id="err" class="err" role="alert"></div>
      <button class="btn" id="send">ส่งคำตอบ</button>
      <button class="btn2" id="bk">ย้อนกลับ</button></div>`;
    app.querySelectorAll('[data-e]').forEach(b => b.onclick = () => { S.edit = true; S.step = +b.dataset.e + 1; render(); });
    $('bk').onclick = () => { S.step = nCat(); render(); };
    $('send').onclick = async () => {
      const send = $('send'), err = $('err');
      send.disabled = true; send.textContent = 'กำลังส่ง...'; err.textContent = '';
      const votes = S.data.categories.map((c, i) => ({ category: c.code, candidate: S.picks[i], reason: S.reasons[i].trim() }));
      try {
        const r = await api.submit(S.cred.code, S.cred.birth, votes);
        if (r && r.ok) { S.step = nCat() + 2; render(); return; }
        err.textContent = r && r.reason === 'voted' ? 'รหัสนี้ได้ส่งคำตอบไปแล้ว' : (MSG[r && r.reason] || MSG.invalid);
      } catch (ex) { console.error(ex); err.textContent = MSG.network; }
      send.disabled = false; send.textContent = 'ส่งคำตอบ';
    };
  }

  // เข้ามาใหม่หลังจากโหวตไปแล้ว
  function vVoted(r) {
    const name = r.nickname || r.first_name || '';
    S.form = {};
    window.scrollTo(0, 0);
    app.innerHTML = `<div class="scr done">
      <div class="tick"><svg width="52" height="52" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div>
      <h2>คุณโหวตเรียบร้อยแล้ว</h2>
      <p class="lead">${name ? `คุณ${esc(name)} ` : ''}ได้ส่งคำตอบไปแล้ว${r.voted_at ? `เมื่อ ${esc(fmtTime(r.voted_at))}` : ''}<br>
        โหวตได้คนละ 1 ครั้ง จึงไม่สามารถโหวตซ้ำหรือแก้ไขได้ ขอบคุณที่ร่วมโหวตครับ</p>
      <button class="btn2" id="bk">กลับหน้าแรก</button></div>`;
    $('bk').onclick = () => { reset(); render(); };
  }

  function vDone() {
    const me = S.data.me;
    app.innerHTML = `<div class="scr done">
      <div class="tick"><svg width="52" height="52" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div>
      <h2>ส่งคำตอบเรียบร้อย</h2>
      <p class="lead">ขอบคุณ คุณ${esc(me.nickname || me.first_name)} ที่ร่วมโหวต${esc(S.data.title ? ' ' + S.data.title : '')}<br>ปิดหน้านี้ได้เลย</p></div>`;
    S.cred = null;
  }

  // ---------- เริ่ม ----------
  (async () => {
    try {
      const info = await api.info();
      if (cfg.VOTE_HEADER) { const parts = cfg.VOTE_HEADER.split('|').map(s => s.trim());
        $('title').innerHTML = parts.map(s => `<span>${esc(s)}</span>`).join(' '); document.title = parts.join(' '); }
      else if (info && info.title) { $('title').textContent = info.title; document.title = 'โหวต' + info.title; }
      if (info && info.is_open === false) { app.innerHTML = `<div class="scr done"><h2>ปิดรับการโหวตแล้ว</h2><p class="lead">ขอบคุณที่ให้ความสนใจ</p></div>`; return; }
    } catch (ex) { console.error(ex); }
    render();
  })();
})();
