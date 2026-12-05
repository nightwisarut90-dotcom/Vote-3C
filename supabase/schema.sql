-- =====================================================================
-- ระบบโหวต 3C : โครงสร้างฐานข้อมูล Supabase
-- วิธีใช้: Supabase > SQL Editor > New query > วางทั้งไฟล์ > Run
-- รันซ้ำได้ ไม่ลบข้อมูลเดิม
-- =====================================================================

-- ---------- ตาราง ----------

-- ตั้งค่าระบบ (มีแถวเดียว)
create table if not exists public.settings (
  id          int primary key default 1 check (id = 1),
  title       text    not null default 'รางวัล 3C ประจำปี 2569',
  is_open     boolean not null default true,   -- เปิด/ปิดรับโหวต
  min_reason  int     not null default 10       -- เหตุผลขั้นต่ำ (ตัวอักษร)
);
insert into public.settings (id) values (1) on conflict do nothing;

-- หัวข้อ 3C (แก้ชื่อได้ใน Table Editor)
create table if not exists public.categories (
  code        text primary key,                 -- C1, C2, C3
  title       text not null,                    -- ชื่อหลัก
  subtitle    text not null default '',         -- ชื่อรอง/ภาษาไทย
  description text not null default '',         -- คำอธิบายสั้นๆ
  sort        int  not null default 0
);
insert into public.categories (code, title, subtitle, description, sort) values
  ('C1', 'Customer Focus', 'ใส่ใจลูกค้า',       'คนที่ทำให้ลูกค้า ทั้งภายในและภายนอก รู้สึกได้รับการดูแลอย่างดี', 1),
  ('C2', 'Collaboration',  'ร่วมมือร่วมใจ',     'คนที่พร้อมช่วยเหลือเพื่อนร่วมงาน และทำงานเป็นทีม',              2),
  ('C3', 'Commitment',     'ทุ่มเท รับผิดชอบ',  'คนที่รับผิดชอบงานจนสำเร็จ ไว้ใจได้เสมอ',                        3)
on conflict (code) do nothing;

-- รายชื่อพนักงาน (นำเข้าจาก CSV)
create table if not exists public.employees (
  emp_code     text primary key,                -- รหัสพนักงาน
  first_name   text not null,
  last_name    text not null default '',
  nickname     text not null default '',
  department   text not null default '',
  birth_date   date not null,                   -- ปี ค.ศ. รูปแบบ YYYY-MM-DD
  past_winner  boolean not null default false,  -- เคยได้รางวัลแล้ว = ถูกเลือกไม่ได้
  can_vote     boolean not null default true    -- มีสิทธิ์โหวตหรือไม่
);
-- ตำแหน่ง และกลุ่มโหวต: MGMT = หน่วยบริหาร (โหวตกันเองในกลุ่ม), STAFF = หน่วยงานอื่นทั้งหมด
alter table public.employees add column if not exists position   text not null default '';
alter table public.employees add column if not exists vote_group text not null default 'STAFF';
alter table public.employees drop constraint if exists employees_vote_group_check;
alter table public.employees add constraint employees_vote_group_check check (vote_group in ('MGMT', 'STAFF'));

-- คะแนนโหวต (1 แถว ต่อ 1 C ต่อ 1 ผู้โหวต)
create table if not exists public.votes (
  id             bigint generated always as identity primary key,
  voter_code     text not null references public.employees(emp_code) on update cascade,
  category_code  text not null references public.categories(code)    on update cascade,
  candidate_code text not null references public.employees(emp_code) on update cascade,
  reason         text not null,
  created_at     timestamptz not null default now(),
  unique (voter_code, category_code)            -- กันโหวตซ้ำ
);

-- นับการกรอกผิด เพื่อล็อกชั่วคราว (กันการสุ่มวันเกิด)
create table if not exists public.login_attempts (
  emp_code     text primary key,
  fails        int not null default 0,
  locked_until timestamptz
);

-- อีเมลแอดมินที่ดูผลได้
create table if not exists public.admins (
  email text primary key
);

-- ---------- ความปลอดภัย: ปิดการเข้าถึงตารางตรงๆ ----------
alter table public.settings       enable row level security;
alter table public.categories     enable row level security;
alter table public.employees      enable row level security;
alter table public.votes          enable row level security;
alter table public.login_attempts enable row level security;
alter table public.admins         enable row level security;

revoke all on public.settings, public.categories, public.employees,
              public.votes, public.login_attempts, public.admins from anon;

-- ให้ผู้ที่ล็อกอินแล้วอ่านตารางได้ (RLS ด้านล่างจะกรองให้เหลือเฉพาะแอดมิน)
-- จำเป็นเมื่อปิดตัวเลือก "Grant API access to new tables automatically" ตอนสร้างโปรเจกต์
grant usage on schema public to anon, authenticated;
grant select on public.settings, public.categories, public.employees,
                public.votes, public.admins to authenticated;
grant update (is_open) on public.settings to authenticated;

-- ตรวจว่าผู้ที่ล็อกอินอยู่เป็นแอดมินหรือไม่
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.admins
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

-- แอดมินอ่านได้ทุกตาราง (ยกเว้น login_attempts) และแก้ settings ได้
drop policy if exists admin_read on public.settings;
create policy admin_read on public.settings   for select to authenticated using (public.is_admin());
drop policy if exists admin_update on public.settings;
create policy admin_update on public.settings for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists admin_read on public.categories;
create policy admin_read on public.categories for select to authenticated using (public.is_admin());
drop policy if exists admin_read on public.employees;
create policy admin_read on public.employees  for select to authenticated using (public.is_admin());
drop policy if exists admin_read on public.votes;
create policy admin_read on public.votes      for select to authenticated using (public.is_admin());
drop policy if exists admin_read on public.admins;
create policy admin_read on public.admins     for select to authenticated using (public.is_admin());

-- ---------- ฟังก์ชันที่หน้าเว็บพนักงานเรียกใช้ ----------

-- (ภายใน) ตรวจรหัสพนักงาน + วันเกิด พร้อมล็อก 15 นาทีเมื่อผิด 5 ครั้ง
create or replace function public._check_voter(p_code text, p_birth date)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_code text := upper(trim(coalesce(p_code, '')));
  v_att  public.login_attempts;
  v_ok   boolean;
begin
  if v_code = '' or p_birth is null then return 'not_found'; end if;

  select * into v_att from public.login_attempts where emp_code = v_code;
  if v_att.locked_until is not null and v_att.locked_until > now() then
    return 'locked';
  end if;

  select exists (
    select 1 from public.employees
    where upper(emp_code) = v_code and birth_date = p_birth and can_vote
  ) into v_ok;

  if v_ok then
    delete from public.login_attempts where emp_code = v_code;
    return 'ok';
  end if;

  insert into public.login_attempts (emp_code, fails) values (v_code, 1)
  on conflict (emp_code) do update set fails = public.login_attempts.fails + 1;
  update public.login_attempts
     set locked_until = now() + interval '15 minutes', fails = 0
   where emp_code = v_code and fails >= 5;
  return 'not_found';
end $$;

-- ข้อมูลหน้าแรก (ไม่ต้องยืนยันตัวตน)
create or replace function public.get_info()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('title', title, 'is_open', is_open) from public.settings where id = 1;
$$;

-- ยืนยันตัวตน แล้วส่งหัวข้อ + รายชื่อให้เลือก (ไม่มีวันเกิดของใครออกไป)
create or replace function public.get_ballot(p_code text, p_birth date)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_set    public.settings;
  v_status text;
  v_me     public.employees;
  v_at     timestamptz;
begin
  select * into v_set from public.settings where id = 1;
  if not v_set.is_open then return jsonb_build_object('ok', false, 'reason', 'closed'); end if;

  v_status := public._check_voter(p_code, p_birth);
  if v_status <> 'ok' then return jsonb_build_object('ok', false, 'reason', v_status); end if;

  select * into v_me from public.employees where upper(emp_code) = upper(trim(p_code));
  select min(created_at) into v_at from public.votes where voter_code = v_me.emp_code;
  if v_at is not null then
    return jsonb_build_object('ok', false, 'reason', 'voted', 'voted_at', v_at,
                              'nickname', v_me.nickname, 'first_name', v_me.first_name);
  end if;

  return jsonb_build_object(
    'ok', true,
    'title', v_set.title,
    'min_reason', v_set.min_reason,
    'me', jsonb_build_object('code', v_me.emp_code, 'first_name', v_me.first_name,
                             'last_name', v_me.last_name, 'nickname', v_me.nickname,
                             'vote_group', v_me.vote_group),
    'categories', (select coalesce(jsonb_agg(jsonb_build_object(
                      'code', code, 'title', title, 'subtitle', subtitle, 'description', description)
                      order by sort, code), '[]'::jsonb) from public.categories),
    -- ส่งเฉพาะคนในกลุ่มเดียวกับผู้โหวต (บริหารเห็นแค่บริหาร / หน่วยอื่นเห็นแค่หน่วยอื่น)
    'candidates', (select coalesce(jsonb_agg(jsonb_build_object(
                      'code', emp_code, 'first_name', first_name, 'last_name', last_name,
                      'nickname', nickname, 'department', department, 'position', position,
                      'past_winner', past_winner)
                      order by first_name), '[]'::jsonb)
                   from public.employees where vote_group = v_me.vote_group)
  );
end $$;

-- ส่งคำตอบ: p_votes = [{"category":"C1","candidate":"E005","reason":"..."}, ...]
create or replace function public.submit_votes(p_code text, p_birth date, p_votes jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_set    public.settings;
  v_status text;
  v_me     public.employees;
  v_ncat   int;
  r        jsonb;
  v_cand   public.employees;
  v_reason text;
begin
  select * into v_set from public.settings where id = 1;
  if not v_set.is_open then return jsonb_build_object('ok', false, 'reason', 'closed'); end if;

  v_status := public._check_voter(p_code, p_birth);
  if v_status <> 'ok' then return jsonb_build_object('ok', false, 'reason', v_status); end if;

  select * into v_me from public.employees where upper(emp_code) = upper(trim(p_code));
  if exists (select 1 from public.votes where voter_code = v_me.emp_code) then
    return jsonb_build_object('ok', false, 'reason', 'voted');
  end if;

  select count(*) into v_ncat from public.categories;
  if jsonb_typeof(p_votes) is distinct from 'array'
     or jsonb_array_length(p_votes) <> v_ncat
     or (select count(distinct x ->> 'category') from jsonb_array_elements(p_votes) x
          where x ->> 'category' in (select code from public.categories)) <> v_ncat then
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;

  for r in select * from jsonb_array_elements(p_votes) loop
    select * into v_cand from public.employees where emp_code = r ->> 'candidate';
    if not found then return jsonb_build_object('ok', false, 'reason', 'invalid'); end if;
    if v_cand.vote_group <> v_me.vote_group then return jsonb_build_object('ok', false, 'reason', 'wrong_group'); end if;
    if v_cand.past_winner then return jsonb_build_object('ok', false, 'reason', 'past_winner'); end if;
    if v_cand.emp_code = v_me.emp_code then return jsonb_build_object('ok', false, 'reason', 'self'); end if;
    v_reason := trim(coalesce(r ->> 'reason', ''));
    if char_length(v_reason) < v_set.min_reason or char_length(v_reason) > 1000 then
      return jsonb_build_object('ok', false, 'reason', 'reason');
    end if;
  end loop;

  insert into public.votes (voter_code, category_code, candidate_code, reason)
  select v_me.emp_code, x ->> 'category', x ->> 'candidate', trim(x ->> 'reason')
  from jsonb_array_elements(p_votes) x;

  return jsonb_build_object('ok', true);
exception when unique_violation then
  return jsonb_build_object('ok', false, 'reason', 'voted');
end $$;

-- ---------- สิทธิ์เรียกฟังก์ชัน ----------
revoke execute on function public._check_voter(text, date) from public, anon, authenticated;
grant  execute on function public.get_info()                       to anon, authenticated;
grant  execute on function public.get_ballot(text, date)           to anon, authenticated;
grant  execute on function public.submit_votes(text, date, jsonb)  to anon, authenticated;
grant  execute on function public.is_admin()                       to authenticated;

-- ---------- ขั้นสุดท้าย: ใส่อีเมลแอดมิน (แก้แล้วรันบรรทัดนี้) ----------
-- insert into public.admins (email) values ('hr@yourcompany.com');
