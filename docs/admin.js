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
    api = { session: async () => inn, login: async () => { inn = true; }, logout: async () => { inn = false; }, isAdmin: async () => true,
      loadAll: d.loadAll, setOpen: d.setOpen, updateVote: d.updateVote, deleteBallot: d.deleteBallot };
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
      setOpen: async open => { const { error } = await sb.from('settings').update({ is_open: open }).eq('id', 1); if (error) throw error; },
      // แก้ไข/ลบ ต้องรัน supabase/admin_edit.sql ก่อน ถ้าไม่มีสิทธิ์จะได้ 0 แถว หรือ permission denied
      updateVote: async (voter, cat, cand, reason) => {
        const { data, error } = await sb.from('votes').update({ candidate_code: cand, reason }).eq('voter_code', voter).eq('category_code', cat).select('voter_code');
        if (error) throw error; if (!data.length) throw new Error('no_permission');
      },
      deleteBallot: async voter => {
        const { data, error } = await sb.from('votes').delete().eq('voter_code', voter).select('voter_code');
        if (error) throw error; if (!data.length) throw new Error('no_permission');
      }
    };
  }

  // ---------- ล็อกอิน ----------
  function vLogin(msg) {
    $('lo').hidden = true;
    app.innerHTML = `<form class="login" id="fl" novalidate>
      <div class="login-ic" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg></div>
      <h2>เข้าสู่ระบบแอดมิน</h2>
      <p class="lead">สำหรับฝ่ายบุคคลและผู้ดูแลระบบเท่านั้น</p>
      ${DEMO ? '<p class="small">โหมดทดลอง: กดเข้าสู่ระบบได้เลย ไม่ต้องกรอก</p>' : `
      <label for="pw">รหัสผ่านแอดมิน</label><input id="pw" type="password" autocomplete="current-password" autofocus>`}
      <div class="err" id="err" role="alert">${esc(msg || '')}</div>
      <button class="btn" id="go" type="submit">เข้าสู่ระบบ</button>
      <a class="back" href="index.html${DEMO ? '?demo' : ''}">← กลับหน้าโหวต</a></form>`;
    setHero();
    $('fl').onsubmit = async e => {
      e.preventDefault();
      const go = $('go'), err = $('err');
      go.disabled = true; go.textContent = 'กำลังเข้าสู่ระบบ...'; err.textContent = '';
      try { await api.login(DEMO ? '' : (cfg.ADMIN_EMAIL || ''), DEMO ? '' : $('pw').value); await start(); }
      catch (ex) { console.error(ex); err.textContent = 'รหัสผ่านไม่ถูกต้อง'; go.disabled = false; go.textContent = 'เข้าสู่ระบบ'; }
    };
  }

  // ความสูงแถบน้ำเงินด้านบน: ยืดลงไปใต้หัวข้อ ให้การ์ดตัวเลขลอยทับขอบแถบ (ปรับตามจอ)
  const setHero = () => {
    const a = app.querySelector('.adh');
    if (a) document.body.style.setProperty('--hero', Math.round(a.getBoundingClientRect().bottom + window.scrollY + 110) + 'px');
    else document.body.style.removeProperty('--hero');
  };
  window.addEventListener('resize', setHero);

  // ---------- กล่องแก้ไข / ยืนยันลบ ----------
  const dlg = document.createElement('dialog');
  dlg.className = 'dlg';
  document.body.appendChild(dlg);
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); }); // กดพื้นหลังเพื่อปิด
  const errText = ex => /no_permission|permission denied|42501/i.test(String((ex && (ex.message || ex.code)) || ex))
    ? 'ยังไม่มีสิทธิ์แก้ไข/ลบ กรุณารันไฟล์ supabase/admin_edit.sql ใน Supabase ก่อน'
    : 'บันทึกไม่สำเร็จ: ' + ((ex && ex.message) || ex);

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
    const ini = p => esc((p.nickname || p.first_name || '?').slice(0, 2));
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
    const last = D.votes.length ? fmt(D.votes.reduce((a, v) => v.created_at > a ? v.created_at : a, D.votes[0].created_at)) : '-';

    const boards = D.categories.map((c, ci) => {
      const g = {};
      votes.filter(v => v.category_code === c.code).forEach(v => (g[v.candidate_code] ??= []).push(v));
      const rows = Object.entries(g).sort((a, b) => b[1].length - a[1].length || P(a[0]).first_name.localeCompare(P(b[0]).first_name, 'th'));
      const max = rows.length ? rows[0][1].length : 1;
      const top = rows.filter(r => r[1].length === max);
      const lead = rows.length ? `<div class="lead-box"><small>${top.length > 1 ? `คะแนนเท่ากัน ${top.length} คน` : 'นำอยู่ตอนนี้'}</small>
          <div>${top.map(r => esc(nm(P(r[0])))).join('<br>')}</div><span>${max} คะแนน จาก ${voted} เสียง</span></div>`
        : '<p class="hint">ยังไม่มีคะแนน</p>';
      let rank = 0, prev = -1;
      return `<div class="bd t${ci % 3 + 1}"><div class="bd-h"><div class="cb">${esc(c.code)}</div><div><h3>${esc(c.title)}</h3><p>${esc(c.subtitle)}</p></div></div>${lead}
        ${rows.map(([id, vs], k) => { if (vs.length !== prev) { rank = k + 1; prev = vs.length; } const p = P(id), key = c.code + '|' + id;
          return `<details class="row" data-k="${esc(key)}" ${openRows.has(key) ? 'open' : ''}><summary><span class="rk">${rank}</span>
            <span class="nm">${esc(nm(p))}<small>${esc(sub(p))}</small><span class="bar"><i style="width:${vs.length / max * 100}%"></i></span></span>
            <span class="sc">${vs.length}<small>เหตุผล</small></span></summary>
            <ul class="rsn">${vs.map(v => `<li><b>จากคุณ${esc(nick(P(v.voter_code)))} · ${esc(sub(P(v.voter_code)))} · ${fmt(v.created_at)}</b>${esc(v.reason)}</li>`).join('')}</ul></details>`; }).join('')}</div>`;
    }).join('');

    const kpi = (label, x, n, pct) => `<div class="k"><small>${esc(label)}</small><b>${x}<span> / ${n} คน</span></b>
      ${pct == null ? '' : `<div class="meter"><i style="width:${pct}%"></i></div><em>${pct}%</em>`}</div>`;

    $('lo').hidden = false;
    app.innerHTML = `<div class="adh"><div><h2>${esc(D.settings.title)}</h2>
        <p class="meta"><span class="pill ${D.settings.is_open ? 'on' : 'off'}">${D.settings.is_open ? 'เปิดรับโหวตอยู่' : 'ปิดรับโหวตแล้ว'}</span>โหวตล่าสุด ${last}</p></div>
        <div class="tools"><button class="btn-sm" id="rf">รีเฟรช</button><button class="btn-sm" id="csv">ดาวน์โหลด CSV</button>
        <button class="btn-sm ${D.settings.is_open ? 'danger' : 'pri'}" id="tg">${D.settings.is_open ? 'ปิดรับโหวต' : 'เปิดรับโหวต'}</button></div></div>
      <div class="kpi">
        ${kpi('โหวตแล้ว (รวมทุกกลุ่ม)', ALL.voted, ALL.el.length, ALL.pct)}
        ${groups.map(x => kpi(GL[x.g], x.voted, x.el.length, x.pct)).join('')}
        <div class="k"><small>ถูกเลือกไม่ได้ (เคยได้รางวัล)</small><b>${D.employees.filter(e => e.past_winner).length}<span> คน</span></b></div>
      </div>
      <div class="sec-h"><h2>ผลคะแนน</h2>
        <div class="gtabs" role="tablist">${groups.map(x => `<button role="tab" data-g="${x.g}" aria-selected="${x.g === cur.g}">${esc(GL[x.g])}<small>${x.voted}/${x.el.length}</small></button>`).join('')}</div></div>
      <p class="hint" style="margin:0 0 14px">กลุ่ม${esc(GL[cur.g])} · กดที่ชื่อเพื่อดูเหตุผลที่ถูกเลือก</p>
      <div class="boards">${boards}</div>
      <section class="panel">
        <div class="tbl-h"><div><h2>ใครโหวตใคร</h2><p class="hint" style="margin:2px 0 0">กลุ่ม${esc(GL[cur.g])} · ${voted} คน</p></div>
          <input id="fq" type="search" class="search" placeholder="ค้นหาชื่อ ชื่อเล่น หรือรหัส" aria-label="ค้นหาชื่อ ชื่อเล่น หรือรหัส" value="${esc(filter)}"></div>
        <div class="scroll"><table class="stack"><thead><tr><th>ผู้โหวต</th>${D.categories.map(c => `<th>${esc(c.code)}</th>`).join('')}<th>เวลา</th><th class="act"><span class="sr">จัดการ</span></th></tr></thead><tbody id="tb"></tbody></table></div>
      </section>
      <details class="fold"><summary>ยังไม่โหวต · กลุ่ม${esc(GL[cur.g])} <span class="badge">${miss.length}</span></summary>
        <div class="chips">${miss.map(p => `<span>${esc(nick(p))} · ${esc(sub(p))}</span>`).join('') || 'ครบทุกคนแล้ว'}</div></details>
      <details class="fold" id="qrd"><summary>QR Code สำหรับให้พนักงานสแกน</summary>
        <div class="qr"><div id="qrbox"></div><div><p>ลิงก์หน้าโหวต<br><code>${esc(voteUrl)}</code></p>
        <button class="btn-sm" id="qrdl">บันทึกรูป QR</button></div></div></details>`;

    setHero();
    const L = ['ผู้โหวต', ...D.categories.map(c => c.code), 'เวลา', ''];
    const tb = $('tb'), fq = $('fq');
    const drawT = () => {
      filter = fq.value; const s = filter.trim().toLowerCase();
      const match = id => { const p = P(id); return [p.emp_code, p.first_name, p.last_name, p.nickname].some(t => (t || '').toLowerCase().includes(s)); };
      const rows = voters.slice().sort((a, b) => ballots[b].t.localeCompare(ballots[a].t)).filter(v => !s || match(v) || Object.values(ballots[v].c).some(x => match(x.candidate_code)));
      tb.innerHTML = rows.length ? rows.map(v => { const p = P(v), b = ballots[v];
        const cells = [`<span class="pp"><span class="av">${ini(p)}</span><span>${esc(nm(p))}<small>${esc(sub(p))}</small></span></span>`,
          ...D.categories.map(c => b.c[c.code] ? esc(nick(P(b.c[c.code].candidate_code))) : '<span class="dim">-</span>'), `<span class="dim">${fmt(b.t)}</span>`,
          `<span class="rowact"><button class="ic" data-act="edit" data-v="${esc(v)}" title="แก้ไข" aria-label="แก้ไขคะแนนของ ${esc(nick(p))}">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg><span>แก้ไข</span></button>
            <button class="ic del" data-act="del" data-v="${esc(v)}" title="ลบ" aria-label="ลบคะแนนของ ${esc(nick(p))}">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/></svg><span>ลบ</span></button></span>`];
        return `<tr>${cells.map((t, k) => `<td data-l="${esc(L[k])}"${k === cells.length - 1 ? ' class="act"' : ''}>${t}</td>`).join('')}</tr>`; }).join('')
        : `<tr><td colspan="${L.length}" class="empty">${voters.length ? 'ไม่พบรายการที่ค้นหา' : 'ยังไม่มีคนโหวต'}</td></tr>`;
    };
    fq.oninput = drawT; drawT();

    // ----- แก้ไข -----
    const editBallot = vc => {
      const p = P(vc), b = ballots[vc]; if (!b) return;
      const pool = D.employees.filter(e => e.vote_group === grpOf(vc) && e.emp_code !== vc)
        .sort((a, z) => a.first_name.localeCompare(z.first_name, 'th'));
      const cats = D.categories.filter(c => b.c[c.code]);
      dlg.innerHTML = `<form id="fe" novalidate>
        <div class="dlg-h"><div><h3>แก้ไขคะแนนโหวต</h3><p>${esc(nm(p))} · ${esc(sub(p))}</p></div>
          <button type="button" class="x" id="dx" aria-label="ปิด">×</button></div>
        <div class="dlg-b">${cats.map(c => { const v = b.c[c.code]; return `<fieldset class="ed"><legend><span class="tag">${esc(c.code)}</span>${esc(c.title)}</legend>
          <label for="ec-${esc(c.code)}">ผู้ถูกเลือก</label>
          <select id="ec-${esc(c.code)}">${pool.map(e => { const on = e.emp_code === v.candidate_code;
            return `<option value="${esc(e.emp_code)}" ${on ? 'selected' : ''} ${e.past_winner && !on ? 'disabled' : ''}>${esc(nm(e))}${e.past_winner ? ' · เคยได้รางวัล' : ''}</option>`; }).join('')}</select>
          <label for="er-${esc(c.code)}">เหตุผล</label><textarea id="er-${esc(c.code)}" maxlength="1000">${esc(v.reason)}</textarea></fieldset>`; }).join('')}
          <div class="err" id="ee" role="alert"></div></div>
        <div class="dlg-f"><button type="button" class="btn-sm" id="dc">ยกเลิก</button><button type="submit" class="btn-sm pri" id="ds">บันทึกการแก้ไข</button></div></form>`;
      $('dx').onclick = $('dc').onclick = () => dlg.close();
      $('fe').onsubmit = async e => {
        e.preventDefault();
        const ee = $('ee'), ds = $('ds'); ee.textContent = '';
        const ch = [];
        for (const c of cats) {
          const v = b.c[c.code], cand = $('ec-' + c.code).value, reason = $('er-' + c.code).value.trim();
          if (!reason) { ee.textContent = `กรุณาใส่เหตุผลของ ${c.code}`; return; }
          if (cand !== v.candidate_code || reason !== v.reason) ch.push([c.code, cand, reason]);
        }
        if (!ch.length) { dlg.close(); return; }
        ds.disabled = true; ds.textContent = 'กำลังบันทึก...';
        try { for (const [cat, cand, reason] of ch) await api.updateVote(vc, cat, cand, reason); dlg.close(); await refresh(); }
        catch (ex) { console.error(ex); ee.textContent = errText(ex); ds.disabled = false; ds.textContent = 'บันทึกการแก้ไข'; }
      };
      dlg.showModal();
    };

    // ----- ลบ -----
    const delBallot = vc => {
      const p = P(vc), n = Object.keys(ballots[vc].c).length;
      dlg.innerHTML = `<div class="dlg-h"><div><h3>ลบคะแนนโหวตนี้?</h3></div><button type="button" class="x" id="dx" aria-label="ปิด">×</button></div>
        <div class="dlg-b"><p>จะลบคะแนนของ <b>${esc(nm(p))}</b> ทั้ง ${n} หัวข้อ</p>
          <ul class="note"><li>ลบแล้ว<b>กู้คืนไม่ได้</b></li><li>คนนี้จะกลับไปโหวตใหม่ได้อีกครั้ง</li></ul>
          <div class="err" id="ee" role="alert"></div></div>
        <div class="dlg-f"><button type="button" class="btn-sm" id="dc">ยกเลิก</button><button type="button" class="btn-sm danger-solid" id="dd">ลบคะแนน</button></div>`;
      $('dx').onclick = $('dc').onclick = () => dlg.close();
      $('dd').onclick = async () => {
        const dd = $('dd'), ee = $('ee'); dd.disabled = true; dd.textContent = 'กำลังลบ...'; ee.textContent = '';
        try { await api.deleteBallot(vc); dlg.close(); await refresh(); }
        catch (ex) { console.error(ex); ee.textContent = errText(ex); dd.disabled = false; dd.textContent = 'ลบคะแนน'; }
      };
      dlg.showModal();
    };
    tb.onclick = e => { const b = e.target.closest('[data-act]'); if (!b) return; (b.dataset.act === 'edit' ? editBallot : delBallot)(b.dataset.v); };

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
      new window.QRCode($('qrbox'), { text: voteUrl, width: 200, height: 200, correctLevel: window.QRCode.CorrectLevel.M });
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
    clearInterval(timer); timer = setInterval(() => { if (!document.hidden && !dlg.open && document.activeElement?.id !== 'fq') refresh(); }, 60000);
  }
  $('lo').onclick = async () => { clearInterval(timer); if (dlg.open) dlg.close(); await api.logout(); D = null; vLogin(); };
  start();
})();
