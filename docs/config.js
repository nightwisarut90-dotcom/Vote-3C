// ===== ตั้งค่าการเชื่อมต่อ Supabase =====
// เอาค่าจาก Supabase > Project Settings > API (หรือ Data API / API Keys)
// - SUPABASE_URL      : Project URL เช่น https://abcdefgh.supabase.co
// - SUPABASE_ANON_KEY : anon public key (หรือ publishable key) ใส่ในหน้าเว็บได้ ปลอดภัย
// ห้ามใส่ service_role key / secret key ที่นี่เด็ดขาด
window.APP_CONFIG = {
  SUPABASE_URL: 'https://izopwcayzhojqrwpgvul.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_hMHNrpBk-55ia7UvR54F0A_dO2sOL0r',

  // รหัสพนักงานเป็นตัวเลขล้วนหรือไม่ (true = มือถือจะขึ้นแป้นตัวเลข)
  EMP_CODE_NUMERIC: false,
  // ตัวอย่างรหัสที่แสดงในช่องกรอก
  EMP_CODE_EXAMPLE: 'เช่น 1010',

  // ข้อความหัวหน้าโหวต (ถ้าเว้นว่าง จะใช้ชื่อจากตาราง settings แทน)
  // ใส่ | ตรงที่ยอมให้ขึ้นบรรทัดใหม่บนมือถือ (จะไม่ตัดกลางคำ)
  VOTE_HEADER: 'กิจกรรมโหวตพนักงานดีเด่น|รางวัล 3C ประจำปี 2026',
  COMPANY_NAME: 'บริษัท นิธิฟู้ดส์ จำกัด',

  // บัญชีแอดมินกลาง: หน้าแอดมินกรอกแค่รหัสผ่าน แล้วล็อกอินด้วยอีเมลนี้ให้เอง
  // ต้องสร้างผู้ใช้อีเมลนี้ใน Supabase > Authentication และใส่ไว้ในตาราง admins
  // (รหัสผ่านไม่ได้เก็บในไฟล์นี้ ตั้งไว้ใน Supabase เท่านั้น)
  ADMIN_EMAIL: 'admin@3c.local',

  // ชื่อกลุ่มโหวตที่แสดงในหน้าแอดมิน (ค่า vote_group ในตาราง employees)
  GROUP_LABELS: { STAFF: 'หน่วยงานทั่วไป', MGMT: 'หน่วยบริหาร' }
};
