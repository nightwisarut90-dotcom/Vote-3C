// โหมดทดลอง: เปิดหน้าเว็บด้วย ?demo ต่อท้าย URL (เช่น index.html?demo)
// ใช้ข้อมูลสมมติในเครื่อง ไม่เชื่อมต่อฐานข้อมูลจริง
window.DEMO_API = function () {
  const KEY = 'demo3c_votes';
  const E = [
    ['1001','สมชาย','ใจดี','ต้น','ฝ่ายขาย','1985-03-12',0],['1002','วิภาวดี','รักษ์ไทย','ฝน','บัญชี','1990-07-21',0],
    ['1003','ประเสริฐ','มั่นคง','เอก','คลังสินค้า','1978-11-02',1],['1004','กนกพร','แสงทอง','แพร','บุคคล','1995-01-30',0],
    ['1005','ธนากร','ศรีสุข','บอย','ไอที','1992-05-17',0],['1006','สุนันทา','พึ่งบุญ','แดง','แม่บ้าน','1968-09-09',0],
    ['1007','อนุชา','วงศ์ใหญ่','นุ','ขนส่ง','1980-12-25',1],['1008','ณัฐธิดา','บุญมา','มิ้นท์','การตลาด','1997-04-04',0],
    ['1009','วีระพงษ์','ทองคำ','ต้น','ผลิต','1988-06-15',0],['1010','รัชนี','ชื่นชม','นี','บริการลูกค้า','1983-05-05',0],
    ['8001','อำไพ','สุขใจ','ไพ','หน่วยบริหาร','1979-08-01',0,'ผู้จัดการฝ่ายบุคคล'],['8002','ชาญ','เก่งกล้า','ชาญ','หน่วยบริหาร','1984-02-02',0,'หัวหน้าฝ่ายบัญชี'],
    ['8003','ดารุณี','ใฝ่ดี','ดา','หน่วยบริหาร','1990-10-10',1,'เจ้าหน้าที่จัดซื้อ'],['8004','เมธี','ปัญญาดี','เมธ','หน่วยบริหาร','1987-06-06',0,'ผู้จัดการฝ่ายผลิต']
  ].map(([emp_code, first_name, last_name, nickname, department, birth_date, w, position]) =>
    ({ emp_code, first_name, last_name, nickname, department, position: position || '', birth_date, past_winner: !!w, can_vote: true,
       vote_group: department === 'หน่วยบริหาร' ? 'MGMT' : 'STAFF' }));
  const categories = [
    { code: 'C1', title: 'Customer Focus', subtitle: 'ใส่ใจลูกค้า', description: 'คนที่ทำให้ลูกค้า ทั้งภายในและภายนอก รู้สึกได้รับการดูแลอย่างดี', sort: 1 },
    { code: 'C2', title: 'Collaboration', subtitle: 'ร่วมมือร่วมใจ', description: 'คนที่พร้อมช่วยเหลือเพื่อนร่วมงาน และทำงานเป็นทีม', sort: 2 },
    { code: 'C3', title: 'Commitment', subtitle: 'ทุ่มเท รับผิดชอบ', description: 'คนที่รับผิดชอบงานจนสำเร็จ ไว้ใจได้เสมอ', sort: 3 }];
  const settings = { title: 'รางวัล 3C ประจำปี 2569 (ทดลอง)', is_open: true, min_reason: 10 };
  const seed = [
    ['1002','C1','1010','พี่นีรับสายลูกค้าใจเย็นมาก'],['1002','C2','1005','บอยช่วยแก้ระบบตอนล่มกลางดึก'],['1002','C3','1009','ทำงานละเอียดไม่เคยพลาด'],
    ['1004','C1','1010','ลูกค้าโทรมาชมหลายครั้ง'],['1004','C2','1006','ช่วยทุกแผนกเวลามีงาน'],['1004','C3','1009','อยู่ดูไลน์ผลิตจนเสร็จ'],
    ['1008','C1','1001','ดูแลลูกค้าหลังการขายดีมาก'],['1008','C2','1005','สอนงานน้องใหม่ทุกคน'],['1008','C3','1006','มาเช้าทุกวันไม่เคยขาด'],
    ['8001','C1','8002','ตอบคำถามเรื่องบัญชีให้ทุกฝ่ายอย่างใจเย็น'],['8001','C2','8004','ประสานงานระหว่างฝ่ายได้ดีมาก'],['8001','C3','8004','รับผิดชอบไลน์ผลิตจนงานเสร็จทุกครั้ง']
  ].map(([voter_code, category_code, candidate_code, reason], i) =>
    ({ voter_code, category_code, candidate_code, reason, created_at: new Date(Date.now() - (13 - i) * 3600e3).toISOString() }));
  const load = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); if (Array.isArray(v)) return v; } catch (e) {} return seed.slice(); };
  const save = v => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {} };
  const find = (code, birth) => E.find(e => e.emp_code === String(code).trim().toUpperCase() && e.birth_date === birth);
  const wait = v => new Promise(r => setTimeout(() => r(v), 300));
  return {
    demo: true,
    info: () => wait({ title: settings.title, is_open: settings.is_open }),
    ballot: (code, birth) => {
      const me = find(code, birth); if (!me) return wait({ ok: false, reason: 'not_found' });
      const mine = load().filter(v => v.voter_code === me.emp_code);
      if (mine.length) return wait({ ok: false, reason: 'voted', voted_at: mine[0].created_at, nickname: me.nickname });
      return wait({ ok: true, title: settings.title, min_reason: settings.min_reason,
        me: { code: me.emp_code, first_name: me.first_name, last_name: me.last_name, nickname: me.nickname, vote_group: me.vote_group },
        categories, candidates: E.filter(e => e.vote_group === me.vote_group).map(e => ({ code: e.emp_code, first_name: e.first_name, last_name: e.last_name, nickname: e.nickname, department: e.department, position: e.position, past_winner: e.past_winner })) });
    },
    submit: (code, birth, votes) => {
      const me = find(code, birth); if (!me) return wait({ ok: false, reason: 'not_found' });
      const all = load(); if (all.some(v => v.voter_code === me.emp_code)) return wait({ ok: false, reason: 'voted' });
      if (votes.some(v => { const c = E.find(e => e.emp_code === v.candidate); return !c || c.vote_group !== me.vote_group; })) return wait({ ok: false, reason: 'wrong_group' });
      const t = new Date().toISOString();
      votes.forEach(v => all.push({ voter_code: me.emp_code, category_code: v.category, candidate_code: v.candidate, reason: v.reason, created_at: t }));
      save(all); return wait({ ok: true });
    },
    // ฝั่งแอดมิน
    loadAll: () => wait({ settings: { ...settings }, categories, employees: E, votes: load() }),
    setOpen: open => { settings.is_open = open; return wait(true); },
    resetDemo: () => { try { localStorage.removeItem(KEY); } catch (e) {} }
  };
};
