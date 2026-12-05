// ===== ตั้งค่าการเชื่อมต่อ Supabase =====
// เอาค่าจาก Supabase > Project Settings > API (หรือ Data API / API Keys)
// - SUPABASE_URL      : Project URL เช่น https://abcdefgh.supabase.co
// - SUPABASE_ANON_KEY : anon public key (หรือ publishable key) ใส่ในหน้าเว็บได้ ปลอดภัย
// ห้ามใส่ service_role key / secret key ที่นี่เด็ดขาด
window.APP_CONFIG = {
  SUPABASE_URL: 'https://supabase.com/dashboard/project/izopwcayzhojqrwpgvul/settings/api-keys',
  SUPABASE_ANON_KEY: 'sb_publishable_hMHNrpBk-55ia7UvR54F0A_dO2sOL0r',

  // รหัสพนักงานเป็นตัวเลขล้วนหรือไม่ (true = มือถือจะขึ้นแป้นตัวเลข)
  EMP_CODE_NUMERIC: false,
  // ตัวอย่างรหัสที่แสดงในช่องกรอก
  EMP_CODE_EXAMPLE: 'เช่น 1010',

  // ชื่อกลุ่มโหวตที่แสดงในหน้าแอดมิน (ค่า vote_group ในตาราง employees)
  GROUP_LABELS: { STAFF: 'หน่วยงานทั่วไป', MGMT: 'หน่วยบริหาร' }
};
