// From the repository root, install the isolated database runtime with
// npm install --prefix server --no-save --package-lock=false @electric-sql/pglite
// Then run node server/tests/achievements.cjs. No external database or auth is used.
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const path=require("node:path");
const {createRequire}=require("node:module");
const fromServer=createRequire(path.resolve("server/server.js"));
const {PGlite}=require("@electric-sql/pglite");
const db=new PGlite();
let listener;
const fixture=`
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role BYPASSRLS;
CREATE ROLE rls_extra_reader;

CREATE TABLE public.users (
  id serial PRIMARY KEY, username varchar(50) NOT NULL UNIQUE, gems integer DEFAULT 0,
  last_login date DEFAULT CURRENT_DATE, equipped_border varchar(50), equipped_font varchar(50),
  equipped_theme varchar(50), level integer DEFAULT 1, exp integer DEFAULT 0, last_reset varchar(50),
  supabase_uid uuid UNIQUE, shards integer DEFAULT 0, streak_shield integer DEFAULT 0,
  standard_pity integer DEFAULT 0, limited_pity integer DEFAULT 0, limited_guaranteed boolean DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(), role varchar(20) NOT NULL DEFAULT 'user'
);
CREATE INDEX idx_users_supabase_uid ON public.users(supabase_uid);
CREATE TABLE public.habits (
  id serial PRIMARY KEY, user_id integer REFERENCES users(id), name varchar(255) NOT NULL,
  is_completed boolean DEFAULT false, streak integer DEFAULT 0, user_supabase_uid uuid,
  completed_at timestamp, sort_order integer
);
CREATE INDEX idx_habits_supabase_uid ON public.habits(user_supabase_uid);
CREATE TABLE public.daily_activity (
  id serial PRIMARY KEY, user_id text NOT NULL, activity_date date NOT NULL DEFAULT CURRENT_DATE,
  completed_count integer DEFAULT 1, UNIQUE(user_id, activity_date)
);
CREATE TABLE public.inventory (
  id serial PRIMARY KEY, user_id integer REFERENCES users(id), item_id varchar(50) NOT NULL
);
CREATE TABLE public.gacha_history (
  id serial PRIMARY KEY, user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_id varchar(50) NOT NULL, item_name varchar(100), rarity varchar(10), banner_type varchar(20) DEFAULT 'standard',
  pulled_at timestamp DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY(user_id) REFERENCES users(id)
);
CREATE INDEX idx_gacha_history_user_id ON public.gacha_history(user_id);
CREATE TABLE public.limited_banners (
  id serial PRIMARY KEY, name varchar(100) NOT NULL, rate_up_item_id varchar(50) NOT NULL,
  start_date timestamp NOT NULL, end_date timestamp NOT NULL,
  is_active boolean DEFAULT true, created_at timestamp DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_limited_banners_active ON public.limited_banners(is_active, start_date, end_date);
GRANT ALL ON users, habits, daily_activity, inventory, gacha_history, limited_banners TO anon, authenticated, service_role;
GRANT SELECT (role) ON users TO PUBLIC;
GRANT INSERT (gems) ON users TO anon;
GRANT UPDATE (name) ON habits TO authenticated;
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE habits ENABLE ROW LEVEL SECURITY;
ALTER TABLE daily_activity ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE gacha_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE limited_banners ENABLE ROW LEVEL SECURITY;
CREATE POLICY read_users ON users FOR SELECT TO authenticated USING (true);
CREATE POLICY read_habits ON habits FOR SELECT TO authenticated USING (true);
CREATE POLICY read_daily_activity ON daily_activity FOR SELECT TO authenticated USING (true);
CREATE POLICY read_inventory ON inventory FOR SELECT TO authenticated USING (true);
CREATE POLICY read_gacha_history ON gacha_history FOR SELECT TO authenticated USING (true);

INSERT INTO users (id, username, level, exp, last_login, created_at, equipped_theme, equipped_border, equipped_font, gems, role, supabase_uid)
SELECT i, CASE i WHEN 2 THEN 'O''Brien' WHEN 3 THEN '100% Hero' ELSE 'Player ' || i END,
       CASE WHEN i <= 2 THEN 20 ELSE i END, CASE WHEN i <= 2 THEN 30 ELSE 10 END,
       DATE '2026-12-01', TIMESTAMPTZ '2026-01-01 UTC', 'theme', 'border', 'font',
       1000, 'user', ('00000000-0000-4000-8000-' || lpad(i::text, 12, '0'))::uuid
FROM generate_series(1, 13) i;
INSERT INTO habits (user_id, streak, name) VALUES (2, 7, 'private habit'), (2, 2, 'second habit'), (3, 11, 'another user');
INSERT INTO daily_activity (user_id, activity_date, completed_count)
VALUES ('2', DATE '2026-01-01', 3), ('2', DATE '2026-01-02', 4), ('2', CURRENT_DATE, NULL), ('3', CURRENT_DATE, 99);
INSERT INTO inventory (user_id, item_id) VALUES (2, 'private-item-a'), (2, 'private-item-b'), (3, 'other-item');
INSERT INTO gacha_history (user_id, item_id, item_name) VALUES (2, 'a', 'A'), (2, 'b', 'B'), (2, 'c', 'C'), (3, 'd', 'D');

`;
const migration = fs.readFileSync("server/migrations/20261214_restrict_game_table_access.sql","utf8");
const errors=[];
// Only the in-memory pool uses this clock. All application routes still run
// their normal queries, including transactions and daily reset checks.
let gameTime;
function query(sql,params) {
  if (gameTime) {
    sql=sql.replaceAll("CURRENT_DATE",`DATE '${gameTime.slice(0,10)}'`)
      .replaceAll("CURRENT_TIMESTAMP",`TIMESTAMPTZ '${gameTime}'`);
  }
  return db.query(sql,params);
}
function startApi() {
  class Pool{
    query(sql,params){ return query(sql,params); }
    connect(callback){ if(callback) return callback(null,null,()=>{}); return Promise.resolve({query, release(){}}); }
  }
  const moduleRef={exports:null};
  vm.runInNewContext(fs.readFileSync("server/server.js","utf8"),{
    require(name){
      switch(name){
        case "pg": return {Pool};
        case "dotenv": return {config(){}};
        case "@supabase/supabase-js":
          return {createClient:()=>({auth:{getUser:async token=>({
            data:{user:token==="player-two" ? {id:"00000000-0000-4000-8000-000000000002"} :
              token==="cycle" ? {id:"00000000-0000-4000-8000-000000000004"} : null}
          })}})};
        default: return fromServer(name);
      }
    },
    module:moduleRef,
    process:{env:{NODE_ENV:"production",VERCEL:"1",SUPABASE_URL:"fixture",SUPABASE_ANON_KEY:"fixture",SUPABASE_SERVICE_ROLE_KEY:"fixture"}},
    console:{log(){},error(...args){errors.push(args);}},
  },{filename:"server/server.js"});
  listener=moduleRef.exports.listen(0,"127.0.0.1");
  return new Promise((resolve,reject)=>{
    listener.once("listening",()=>resolve("http://127.0.0.1:"+listener.address().port));
    listener.once("error",reject);
  });
}
async function verify() {
  await db.exec(fixture);
  await db.exec(migration);
  const quests = fs.readFileSync("server/migrations/20261215_quests.sql","utf8");
  await db.exec(quests);
  await db.exec(quests);
  const sql=fs.readFileSync("server/migrations/20261215_achievements.sql","utf8");
  await db.exec(sql);await db.exec(sql);
  for(const role of ["anon","authenticated"]){
    await db.exec("SET ROLE "+role);
    await assert.rejects(db.query("SELECT * FROM public.player_achievements"),/permission denied/);
    await assert.rejects(db.query("SELECT * FROM public.record_achievements(2)"),/permission denied/);
    await db.exec("RESET ROLE");
  }
  const bossMigration=fs.readFileSync("server/migrations/20261215_boss.sql","utf8");
  await db.exec(bossMigration);
  await db.exec(bossMigration);
  const collectibles=fs.readFileSync("server/migrations/20261215_boss_collectibles.sql","utf8");
  await db.exec(collectibles);
  await db.exec(collectibles);
  const profileMigration = fs.readFileSync("server/migrations/20261215_profile_customization.sql","utf8");
  await db.exec(profileMigration);
  await db.exec(profileMigration);
  const base=await startApi();
  async function api(url,status=200,body,token="player-two"){
    const r=await fetch(base+url,{method:url.endsWith("/schedule")?"PATCH":body?"POST":"GET",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(body)});
    const data=await r.json();assert.equal(r.status,status,JSON.stringify([data,errors])); return data;
  }
  const post=(id,action,status=200)=>api("/api/achievements/"+id+"/"+action,status,{userId:3,gems:1000});
  const dash=async()=> (await api("/api/dashboard")).user;
  const {getAchievements} = await import("../../client/src/components/achievements.js");
  const catalog = await db.query("SELECT id FROM achievement_definitions ORDER BY id");
  assert.deepEqual(catalog.rows.map(row => row.id).sort(), getAchievements({}).map(b => b.id).sort());
  const first=await dash();
  assert.equal(first.achievements.length,5);
  assert.ok(first.achievements.every(a=>a.unlockedAt===null));assert.equal(first.newAchievements.length,0);
  await api("/api/achievements/level_5/claim",401,{},"invalid");
  await post('totalQuestsCompleted_25','equip',409);
  await post('totalQuestsCompleted_25','claim',409);
  // Two overlapping requests must yield exactly one payout.
  const claims = await Promise.all([1, 2].map(() => fetch(base + "/api/achievements/level_5/claim", {
    method: "POST", headers: { Authorization: "Bearer player-two" },
  })));
  assert.deepEqual(claims.map(response => response.status).sort(), [200, 409]);
  await post("level_5", "claim", 409);
  assert.equal((await dash()).gems,first.gems+10);
  await post('level_5','equip');
  const showcase=(await api("/api/players/2/showcase")).player;
  assert.equal(showcase.equipped_badge,'level_5');assert.ok(showcase.achievementIds.includes("level_5"));
  assert.ok(!showcase.achievements);
  const save = (profile, pins = [], status = 200) => api("/api/profile", status, {profile, pins, userId: 3});
  await api("/api/profile",401,{profile:{},pins:[]},"invalid");
  await save({bio: "x".repeat(101)}, [], 400);
  await save({bio: "a\nb"}, [], 400);
  await save({avatar: "unknown"}, [], 400);
  await save({gems: "999"}, [], 400);
  await save({avatar: "lion"}, [], 403);
  await save({banner: "aurora"}, [], 403);
  await save({title: "The Disciplined"}, [], 403);
  await save({}, ["level_25"], 403);
  await save({}, ["level_5", "level_5"], 400);
  const pins = ["level_5", "level_10", "totalPulls_1"];
  await save({}, [...pins,"cosmeticsCount_1"], 400);
  const profile = {bio: "One day at a time", avatar:"owl", banner:"summit", title:"Trailblazer"};
  await save(profile, pins);
  assert.deepEqual((await dash()).profile, profile);
  const view = (await api("/api/players/2/showcase")).player;
  assert.deepEqual(view.profile, profile);
  assert.equal(view.badge_three, pins[2]);
  assert.ok(!view.profileOptions && !view.inventory);
  await post("cosmeticsCount_1", "equip", 409);
  await post("level_10", "unequip");
  assert.equal((await dash()).badge_two, pins[2]);
  await post("level_5", "unequip");
  await post("totalPulls_1", "unequip");
  await save({});
  assert.deepEqual((await dash()).profile, {});
  console.log("PASS profile migration, validation, ownership, public view, three badge slots, reset");
  await db.exec("UPDATE users SET shards=NULL WHERE id=2; UPDATE daily_activity SET completed_count=21 WHERE user_id='2' AND activity_date='2026-01-01'");
  await post("totalPulls_1","claim");
  assert.equal((await db.query("select shards from users where id=2")).rows[0].shards,10);
  const quest=await api("/api/habits/1/complete",200,{});
  assert.ok(quest.user.newAchievements.some(a=>a.id==="totalQuestsCompleted_25" && a.unlockedAt));
  await db.exec("UPDATE daily_activity SET completed_count=1 WHERE user_id='2'; UPDATE users SET shards=2000 WHERE id=2");
  assert.ok((await dash()).achievements.some(a=>a.id==="totalQuestsCompleted_25"));
  await api("/api/shop/redeem",200,{itemId:"r_blue"});
  for (const field of ["theme","font","frame","accent"]) await save({[field]:"r_blue"}, [], 400);
  const equip = (itemId,status=200) => api("/api/gacha/equip",status,{itemId});
  await equip("sr_dark",409);
  await equip("prism",409);
  await equip("flare",409);
  await equip("sr_dark_fake",400);
  await db.exec("UPDATE users SET level=25 WHERE id=2");
  const themes = ["sr_dark","ssr_matrix","ssr_starforge","ssr_notepad","shop_aurora"];
  for(const itemId of [...themes,"sr_gold","shop_crown","r_pink"]){
    await db.query("INSERT INTO inventory(user_id,item_id) VALUES(2,$1)",[itemId]);
  }
  for(const [slot,ids] of Object.entries({equipped_theme:themes,equipped_font:["sr_gold","shop_crown","r_pink","mono"],equipped_border:["r_blue","gold","prism","flare"]})){
    for(const itemId of ids){
      assert.equal((await equip(itemId)).user[slot],itemId);
      assert.equal((await api("/api/players/2/showcase")).player[slot],itemId);
      assert.equal((await api("/api/gacha/unequip",200,{itemId})).user[slot],null);
    }
  }
  console.log("PASS all themes, fonts and frames, ownership checks, showcase sync and unequip");
  await api("/api/gacha/pull",200,{bannerType:"standard"});
  await api("/api/shop/buy-ticket",200,{});
  const refreshed=await dash();
  assert.ok(refreshed.achievements.find(a=>a.id==="level_5").claimedAt);
  console.log("PASS migration twice, permissions, backfill, claim once, currency, locked badge, equip, public showcase, quest, shop, pull, ticket, persistence");
  const today = refreshed.questProgress.weekday;
  const tomorrow = today % 7 + 1;
  await api("/api/habits/2/schedule",400,{weekdays:[]});
  await api("/api/habits/3/schedule",404,{weekdays:[today]});
  await api("/api/habits/2/schedule",200,{weekdays:[tomorrow]});
  await api("/api/habits/2/complete",400,{});
  await api("/api/habits/2/schedule",200,{weekdays:[today]});
  await db.exec("DELETE FROM daily_activity WHERE user_id='2'; DELETE FROM quest_bonuses WHERE user_id=2; INSERT INTO daily_activity(user_id,completed_count) VALUES('2',9)");
  const finish=await api("/api/habits/2/complete",200,{});
  assert.deepEqual(finish.user.questProgress.bonuses.map(b=>b.id),["perfect","quests"]);
  assert.equal(finish.user.gems,refreshed.gems+15+10+30);
  await api("/api/habits/2/complete",400,{});
  const added=await api("/api/habits",200,{name:"Another",weekdays:[today]});
  const extra=added.habits.find(h=>h.name==="Another");
  const again=await api("/api/habits/"+extra.id+"/complete",200,{});
  assert.deepEqual(again.user.questProgress.bonuses,[]);
  await db.exec(`UPDATE users SET last_reset=(CURRENT_DATE-2)::text, streak_shield=1 WHERE id=2;
    UPDATE habits SET completed_at=CURRENT_DATE-3, streak=4, weekdays=ARRAY[${today}] WHERE user_id=2`);
  assert.equal((await dash()).streak_shield,1);
  await db.exec(`UPDATE users SET last_reset=(CURRENT_DATE-2)::text WHERE id=2;
    UPDATE habits SET weekdays=ARRAY[extract(isodow from CURRENT_DATE-2)::int] WHERE user_id=2;
    UPDATE habits SET weekdays=ARRAY[extract(isodow from CURRENT_DATE-1)::int] WHERE id=2`);
  await api("/api/leaderboard/streak");
  const reset=await api("/api/dashboard");
  assert.equal(reset.user.streak_shield,0);
  assert.equal(reset.habits.find(h=>h.id===1).streak,4);
  assert.equal(reset.habits.find(h=>h.id===2).streak,0);
  console.log("PASS schedule ownership, rest days, one-time bonuses, shared shields and streak reset");
  await db.exec(`DELETE FROM weekly_boss WHERE user_id=2;
    UPDATE users SET equipped_theme='ssr_matrix', equipped_border='r_blue', equipped_font='sr_gold' WHERE id=2;
    UPDATE habits SET weekdays=ARRAY[${today}],completed_at=CURRENT_DATE-7,streak=6 WHERE user_id=2;
    DELETE FROM daily_activity WHERE user_id='2';
    DELETE FROM quest_bonuses WHERE user_id=2`);
  const preview=(await dash()).boss;
  const scheduled=(await db.query("SELECT count(*)::int AS n FROM habits WHERE user_id=2")).rows[0].n;
  assert.equal(preview.hp,Math.ceil((10*scheduled+25)*0.8));
  const {targetHp}=require("../boss");
  assert.equal(targetHp(1,1,[]),28);
  assert.equal(targetHp(7,7,[]),244);
  assert.equal(targetHp(21,7,[]),380);
  assert.equal(targetHp(21,7,["days","quests","active"]),308);
  assert.equal(targetHp(0,0,[]),0);
  for (let days=1;days<=7;days++) {
    for(let daily=1;daily<=10;daily++) {
      const count=daily*days;
      const possible=count*10+days*25+30*(Number(count>=10)+Number(days>=4)+Number(days>=3));
      assert.ok(targetHp(count,days,[])<=possible);
    }
  }
  const claimUrl="/api/boss/"+preview.week+"/claim";
  await api(claimUrl,409,{});
  await api("/api/shop/use-ticket",400,{});
  await db.query("INSERT INTO weekly_boss VALUES(2,$1,1000,0,false)",[preview.week]);
  const hit=(await api("/api/habits/2/complete",200,{damage:9000})).user.boss;
  assert.equal(hit.damage,hit.strike.critical ? 70.2 : 35.1);
  assert.equal(hit.hp,1000);
  assert.equal((await dash()).boss.damage,hit.damage);
  await db.exec(`UPDATE weekly_boss SET damage=999 WHERE user_id=2;
    INSERT INTO weekly_boss SELECT 2,date_trunc('week',CURRENT_DATE)::date - n*7,3000,3000,true
    FROM generate_series(1,3) n`);
  const win=(await api("/api/habits/"+extra.id+"/complete",200,{})).user;
  assert.equal(win.boss.damage,1000);
  assert.equal(win.bossRun,4);
  assert.equal(win.bossDamage,10000);
  assert.ok(win.newAchievements.some(a=>a.id===win.boss.badgeId));
  await post(win.boss.badgeId,"claim");
  await post(win.boss.badgeId,"claim",409);
  await db.exec(collectibles);
  await db.exec(collectibles);
  const archive=await dash();
  assert.equal(archive.bossHistory.length,3);
  assert.equal(archive.bossHistory[2].name,win.boss.next.name);
  assert.ok(archive.bossHistory.every(b=>b.claimed && b.damage===b.hp));
  assert.equal(archive.achievements.filter(a=>[win.boss,...archive.bossHistory].some(b=>b.badgeId===a.id)).length,4);
  for(const id of ["bossRun_4","bossDamage_10000"]) assert.ok(win.newAchievements.some(a=>a.id===id));
  await api("/api/boss/2000-01-03/claim",409,{});
  const reward=await api(claimUrl,200,{});
  assert.equal(reward.gems,win.gems+150);
  assert.equal(reward.shards,win.shards+60);
  assert.equal(reward.boss_tickets,1);
  await api(claimUrl,409,{});
  const redeemed=(await api("/api/shop/use-ticket",200,{})).user;
  assert.equal(redeemed.boss_tickets,0);
  assert.ok(redeemed.shards>=reward.shards);
  await api("/api/shop/use-ticket",400,{});
  console.log("PASS boss damage, streak, badges, claim once, free ticket");
  const {deliver, validSubscription, validPreferences}=require("../push");
  const prefs={daily:true,streak:false,weekly:true};
  assert.ok(validPreferences(prefs));
  assert.ok(!validPreferences({...prefs,weekly:1}));
  const keys={auth:"a".repeat(22),p256dh:"b".repeat(87)};
  assert.ok(validSubscription({endpoint:"https://fcm.googleapis.com/example",keys}));
  assert.ok(!validSubscription({endpoint:"https://localhost/example",keys}));
  await db.query("INSERT INTO quest_push(endpoint,user_id,keys,preferences) VALUES('device',2,$1,$2)",[keys,prefs]);
  await db.exec("UPDATE habits SET weekdays=ARRAY[1],streak=4,completed_at=NULL WHERE user_id=2");
  const sent=[];
  function run(hour,send=async (_,payload)=>sent.push(JSON.parse(payload).kind)) {
    return deliver({query:(sql,args)=>db.query(sql.replaceAll("CURRENT_DATE","DATE '2026-12-14'")
      .replace("EXTRACT(HOUR FROM CURRENT_TIMESTAMP)",String(hour)),args)},send);
  }
  await run(9);
  await run(9);
  await run(20);
  await run(12);
  assert.deepEqual(sent,["daily","weekly"]);
  await db.exec(`DELETE FROM weekly_boss WHERE user_id=2;
    UPDATE quest_push SET preferences='{"boss":true}'`);
  await run(9);
  await run(9);
  const sunday=hour=>deliver({query:(sql,args)=>db.query(sql.replaceAll("CURRENT_DATE","DATE '2026-12-20'")
    .replace("EXTRACT(HOUR FROM CURRENT_TIMESTAMP)",String(hour)),args)},
    async (_,payload)=>sent.push(JSON.parse(payload).kind));
  await sunday(0);
  await db.exec("INSERT INTO weekly_boss VALUES(2,'2026-12-14',100,100,false)");
  await sunday(10);
  await sunday(11);
  await sunday(18);
  assert.deepEqual(sent.splice(2),["arrival","expiry","victory","unclaimed"]);
  const {weeklyBoss}=require("../boss");
  const next=await weeklyBoss({query:(sql,args)=>db.query(sql.replaceAll("CURRENT_DATE","DATE '2026-12-21'"),args)},{id:2});
  assert.equal(next.name,"Infernal Knight");
  assert.equal(next.next.name,"Frostbound Dragon");
  assert.equal(next.next.week,"2026-12-28");
  const {bossHistory}=require("../boss");
  const archiveDb={query:(sql,args)=>db.query(sql.replaceAll("CURRENT_DATE","DATE '2026-12-21'"),args)};
  const history=await bossHistory(archiveDb,2);
  assert.equal(history[0].name,"Verdant Slime King");
  assert.equal(history[0].claimed,false);
  assert.deepEqual(await bossHistory(archiveDb,3),[]);
  await db.exec("UPDATE weekly_boss SET damage=10.25 WHERE user_id=2");
  assert.equal((await bossHistory(archiveDb,2))[0].damage,10.25);
  assert.equal(next.damage,0);
  assert.equal(next.week,"2026-12-21");
  assert.equal(next.hp,preview.hp);
  await db.exec("BEGIN");
  await db.exec("UPDATE habits SET weekdays=ARRAY[1,2,3,4,5,6,7] WHERE user_id=2; DELETE FROM quest_bonuses WHERE user_id=2");
  const before=await weeklyBoss(archiveDb,{id:2});
  await db.exec("INSERT INTO quest_bonuses VALUES(2,'2026-12-21','quests')");
  const after=await weeklyBoss(archiveDb,{id:2},0,{streak:1,bonuses:[{id:'quests'}]});
  assert.equal(after.hp,before.hp);
  assert.ok([40,80].includes(after.damage));
  await db.exec("ROLLBACK");
  console.log("PASS balance, first-hit mission, rotation, collectible backfill and private history");
  await db.exec(`UPDATE quest_push SET preferences='{"streak":true}';
    UPDATE habits SET completed_at='2026-12-14' WHERE user_id=2`);
  await run(20);
  assert.equal(sent.length,2);
  await db.exec("UPDATE habits SET completed_at=NULL WHERE user_id=2");
  await run(20,async()=>{throw {statusCode:503};});
  await run(20,async()=>{throw {statusCode:410};});
  assert.equal((await db.query("SELECT * FROM quest_push")).rows.length,0);
  console.log("PASS push preferences, deduplication, completed quests, retry and expired device removal");
  await verifyBossCycle((url,status,body)=>api(url,status,body,"cycle"));
}

async function verifyBossCycle(request) {
  await db.exec("SET TIME ZONE 'Asia/Jakarta'");
  const date=day=>new Date(Date.UTC(2026,11,14+day)).toISOString().slice(0,10);
  const clock=(day,time="00:00:00")=>{ gameTime=date(day)+" "+time+"+07"; };
  const dashboard=async()=> (await request("/api/dashboard")).user;
  const claim=(week,status)=>request("/api/boss/"+week+"/claim",status,{});
  const names=["Verdant Slime King","Infernal Knight","Frostbound Dragon","Shadow Monarch"];
  clock(0);
  const {habits}=await request("/api/habits",200,{name:"Read daily"});
  const complete=(status=200)=>request("/api/habits/"+habits[0].id+"/complete",status,{});
  for(let week=0;week<4;week++) {
    const monday=week*7;
    const first=await dashboard();
    assert.equal(first.boss.week,date(monday));
    assert.equal(first.boss.name,names[week]);
    assert.equal(first.boss.next.name,names[(week+1)%4]);
    assert.equal(first.boss.damage,0);
    assert.equal(first.boss.hp,244);
    assert.equal(first.boss.claimed,false);
    assert.ok(first.questProgress.weekly.every(m=>!m.paid && m.count===0));
    assert.equal(Date.parse(first.boss.deadline),Date.parse(date(monday+7)+"T00:00:00+07:00"));
    await claim(first.boss.week,409);
    // Leave week three unfinished. Other weeks earn damage entirely via the API.
    let damage=0;
    for(let day=0;day<(week===2?1:7);day++) {
      clock(monday+day,"08:00:00");
      const {user}=await complete();
      const boss=user.boss;
      assert.equal(boss.hp,244);
      if(damage<boss.hp) {
        assert.ok(boss.damage>damage && boss.damage<=boss.hp);
        assert.equal(boss.damage-damage,boss.strike.amount);
      } else {
        assert.equal(boss.strike,undefined);
        assert.equal(boss.damage,damage);
      }
      damage=boss.damage;
      await complete(400);
      assert.equal((await dashboard()).boss.damage,damage);
    }
    clock(monday+6,"23:59:59");
    const sunday=await dashboard();
    const won=week!==2;
    const collect=week===0 || week===3;
    assert.equal(sunday.boss.damage===sunday.boss.hp,won);
    assert.equal(sunday.achievements.some(a=>a.id===first.boss.badgeId),won);
    if(collect) {
      const paid=await claim(first.boss.week,200);
      assert.equal(paid.gems,sunday.gems+150);
      assert.equal(paid.shards,sunday.shards+50);
      assert.equal(paid.boss_tickets,sunday.boss_tickets+1);
      await claim(first.boss.week,409);
    }
    clock(monday+7);
    await claim(first.boss.week,409);
    const reset=await dashboard();
    assert.equal(reset.boss.name,first.boss.next.name);
    assert.equal(reset.boss.damage,0);
    assert.equal(reset.bossHistory.length,week+1);
    const last=reset.bossHistory[0];
    assert.equal(last.week,first.boss.week);
    assert.equal(last.damage,damage);
    assert.equal(last.claimed,collect);
    assert.equal(reset.gems,sunday.gems+(collect?150:0));
    assert.equal(reset.shards,sunday.shards+(collect?50:0));
    assert.equal(reset.boss_tickets,sunday.boss_tickets+Number(collect));
    console.log("PASS",last.week,last.name,collect?"claimed":won?"expired":"unfinished","→",reset.boss.name);
  }
  const final=await dashboard();
  assert.equal(final.bossWins,3);
  assert.equal(final.bossRun,2);
  assert.equal(final.boss_tickets,2);
  assert.equal(final.bossHistory.reduce((sum,b)=>sum+b.damage,0),final.bossDamage);
  assert.equal((await request("/api/shop/use-ticket",200,{})).user.boss_tickets,1);
  console.log("PASS four Monday resets, lifetime totals and ticket carryover");

}
verify().catch(error=>{console.error(error,errors);process.exitCode=1;}).finally(async()=>{listener?.close();await db.close();});
