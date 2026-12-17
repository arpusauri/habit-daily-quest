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
    sql=sql.replaceAll("statement_timestamp()",`TIMESTAMPTZ '${gameTime}'`);
    sql=sql.replaceAll("CURRENT_DATE",`DATE '${gameTime.slice(0,10)}'`)
      .replaceAll("CURRENT_TIMESTAMP",`TIMESTAMPTZ '${gameTime}'`);
  }
  return db.query(sql,params);
}
function startApi() {
  class Pool{
    // PGlite has one connection. Keep each transaction on it until release.
    available = Promise.resolve();
    query(sql,params){ return query(sql,params); }
    async connect(callback){
      if(callback) return callback(null,null,()=>{});
      const turn = this.available;
      let release;
      this.available = new Promise(resolve => { release = resolve; });
      await turn;
      return {query, release};
    }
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
              token==="cycle" ? {id:"00000000-0000-4000-8000-000000000004"} :
              token==="five" ? {id:"00000000-0000-4000-8000-000000000005"} :
              token==="new-player" ? {id:"00000000-0000-4000-8000-000000000014"} :
              token==="seven" ? {id:"00000000-0000-4000-8000-000000000007"} : null}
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
  const friends=fs.readFileSync("server/migrations/20261215_friends.sql","utf8");
  await db.exec(friends);
  await db.exec(friends);
  const social=fs.readFileSync("server/migrations/20261215_social.sql","utf8");
  await db.exec(social);
  await db.exec(social);
  const parties=fs.readFileSync("server/migrations/20261215_parties.sql","utf8");
  await db.exec(parties);
  await db.exec(parties);
  const raids=fs.readFileSync("server/migrations/20261216_party_raids.sql","utf8");
  await db.exec(raids);
  await db.exec(raids);
  const activity=fs.readFileSync("server/migrations/20261215_activity.sql","utf8");
  await db.exec(activity);
  await db.exec(activity);
  const weeklyGoals = fs.readFileSync("server/migrations/20261216_weekly_goals.sql","utf8");
  await db.exec(weeklyGoals);
  await db.exec(weeklyGoals);
  const starters = fs.readFileSync("server/migrations/20261216_starter_quests.sql","utf8");
  await db.exec(starters);
  await db.exec(starters);
  const customization = fs.readFileSync("server/migrations/20261216_quest_customization.sql","utf8");
  await db.exec(customization);
  await db.exec(customization);
  const reminders = fs.readFileSync("server/migrations/20261216_smart_reminders.sql","utf8");
  await db.exec(reminders);
  await db.exec(reminders);
  assert.equal((await db.query("SELECT description FROM habits WHERE id=1")).rows[0].description,"");
  for(const role of ["anon","authenticated"]){
    await db.exec("SET ROLE "+role);
    await assert.rejects(db.query("SELECT * FROM friendships"),/permission denied/);
    for(const table of ["friend_cheers","social_completions","coop_rewards","quest_parties","quest_party_members","habit_schedules","habit_completions","weekly_targets","quest_reminder_deliveries"])
      await assert.rejects(db.query("SELECT * FROM "+table),/permission denied/);
    await db.exec("RESET ROLE");
  }
  const base=await startApi();
  async function api(url,status=200,body,token="player-two",method=url.endsWith("/schedule")?"PATCH":body?"POST":"GET"){
    const r=await fetch(base+url,{method,headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(body)});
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
  const pet = (body,status=200) => api("/api/companion",status,body);
  await api("/api/companion",401,{species:"sprig"},"invalid");
  await pet({species:"unknown"},400);
  await pet({species:"ember",name:"x".repeat(21)},400);
  await pet({species:"ember",name:"Bad\nname"},400);
  await save({companion:{species:"ember"}},[],400);
  for (const species of ["sprig","ember","ripple"]) {
    const {companion} = await pet({species,name:"  Olive ",userId:3,level:99});
    assert.deepEqual(companion,{species,name:"Olive"});
    assert.deepEqual((await dash()).profile,{...profile,companion});
    await save(profile,pins);
    const card = (await api("/api/players/2/showcase")).player;
    assert.deepEqual(card.profile.companion,companion);
    assert.equal(card.badge_three,pins[2]);
    assert.equal(card.totalQuestsCompleted,(await dash()).totalQuestsCompleted);
  }
  await pet({species:null});
  assert.deepEqual((await dash()).profile,profile);
  console.log("PASS companion selection, validation, public view, profile edits and removal");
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
  // Moving completed_at back alone must not pay for a recorded clear twice.
  await api("/api/habits/2/complete",400,{});
  await db.exec("DELETE FROM habit_completions WHERE game_day=CURRENT_DATE AND habit_id IN (SELECT id FROM habits WHERE user_id=2)");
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
  await verifyFriends(api);
  await verifyBossCycle((url,status,body)=>api(url,status,body,"cycle"));
  await verifySocial(api);
  await verifyActivity(api);
  await verifyQuestRaces(api,base);
  await verifyWeeklyGoals(api);
  await verifyStarterQuests(api,starters);
  await verifyQuestEditor(api);
  await verifySmartReminders(api);
  await verifyMonthly(api,base);
  await verifyRecap(api);
  await verifyBanners(api);
}

async function verifyBanners(api) {
  const { resolveBanners } = require("../bannerRotation");
  const catalog = ["first","second","third"].map(id => ({id,name:id,rarity:"SSR",limited:true}));
  const epoch = Date.parse("2026-12-14T00:00:00+07:00");
  const rotation = days => resolveBanners(epoch + days * 86400000,catalog,[]);
  assert.equal(rotation(0).currentBanner.rateUpItem,"first");
  assert.equal(rotation(13).nextBanner.rateUpItem,"second");
  assert.equal(rotation(14).currentBanner.rateUpItem,"second");
  assert.equal(rotation(28).currentBanner.rateUpItem,"third");
  assert.equal(rotation(42).currentBanner.rateUpItem,"first");
  const status = () => api("/api/banner/limited-status");
  const pull = (key,code) => api("/api/gacha/pull",code,{bannerType:"limited",bannerKey:key},"five");
  await db.exec("UPDATE users SET gems=100, limited_pity=19, limited_guaranteed=true WHERE id=5");
  gameTime="2028-01-17 00:00:00+07";
  const start = await status();
  assert.equal(start.currentBanner.rateUpItem,"ssr_matrix");
  assert.equal(start.currentBanner.daysRemaining,14);
  assert.equal(start.nextBanner.startDate,"2028-02-06T17:00:00.000Z");
  await db.exec(`INSERT INTO limited_banners(name,rate_up_item_id,start_date,end_date,is_active) VALUES
    ('Special','ssr_starforge','2028-01-19','2028-01-23',true),
    ('Short','ssr_notepad','2028-01-20','2028-01-21',true),
    ('Off','ssr_notepad','2028-01-17','2028-01-21',false)`);
  const shortened=await status();
  assert.equal(shortened.currentBanner.endDate,"2028-01-18T17:00:00.000Z");
  assert.equal(shortened.nextBanner.name,"Special");
  gameTime="2028-01-19 00:00:00+07";
  await pull(shortened.currentBanner.key,409);
  await pull(undefined,409);
  gameTime="2028-01-20 00:00:00+07";
  const special=await status();
  assert.equal(special.currentBanner.name,"Short");
  assert.equal(special.nextBanner.name,"Special");
  gameTime="2028-01-31 00:00:00+07";
  assert.equal((await status()).isActive,false);
  await pull(start.currentBanner.key,409);
  assert.deepEqual((await db.query("SELECT gems,limited_pity,limited_guaranteed FROM users WHERE id=5")).rows[0],
    {gems:100,limited_pity:19,limited_guaranteed:true});
  gameTime="2028-02-07 00:00:00+07";
  const next=await status();
  const result=await pull(next.currentBanner.key,200);
  assert.equal(result.pulledItem.id,next.currentBanner.rateUpItem);
  assert.equal(result.bannerResult,"limited_guaranteed");
  assert.equal(result.user.gems,50);
  console.log("PASS limited rotation, overrides, gaps, stale pulls and guarantee carryover");
}

async function verifyRecap(api) {
  gameTime = "2028-03-02 12:00:00+07";
  await db.exec(`
    INSERT INTO weekly_boss(user_id,monday,hp,damage,claimed) VALUES
      (14,'2028-02-07',10,10,false), (14,'2028-02-14',20,10,false),
      (14,'2028-02-28',10,10,true), (2,'2028-02-28',10,10,true);
    INSERT INTO social_completions(player_id,game_day,happened_at,perfect,boss_name)
      VALUES (14,'2028-03-01',now(),false,'Test boss'), (2,'2028-02-29',now(),false,'Other boss')`);
  const data = await api("/api/activity",200,undefined,"new-player");
  assert.equal(data.victories["2028-02"],1);
  assert.equal(data.victories["2028-03"],1);
  const {indexActivity, monthlyRecap} = await import("../../client/src/components/activity.js");
  const index = indexActivity(data);
  const feb = monthlyRecap(index,"2028-02-10");
  assert.deepEqual([feb.clears,feb.active,feb.best,feb.wins,feb.goal],[15,15,15,1,15]);
  assert.equal(feb.skin,"rose");
  assert.equal(monthlyRecap(index,"2028-01-01").active,0);
  console.log("PASS monthly recap, victory date across months, legacy wins and player isolation");
}

async function verifyMonthly(api,base) {
  const request = (path,body,status=200) => api("/api/"+path,status,body,"new-player");
  const dashboard = async () => (await request("dashboard")).user;
  const url = "monthly/2027-12/claim";
  const skin = {species:"sprig",name:"Snow",skin:"frostleaf"};
  gameTime="2027-12-16 23:59:00+07";
  await db.exec(`INSERT INTO daily_activity (user_id,activity_date,completed_count)
    SELECT '14', DATE '2027-12-01'+d, 8 FROM generate_series(0,13) d;
    INSERT INTO daily_activity (user_id,activity_date,completed_count) VALUES
      ('14','2027-12-15',0),('14','2027-12-17',5),('2','2027-12-15',10)`);
  const initial=(await dashboard()).questProgress.monthly;
  assert.equal(initial.activeDays.length,14);
  assert.equal(initial.reward.id,"frostleaf");
  assert.equal(initial.resets,"2028-01-01");
  await api("/api/"+url,401,{},"invalid");
  await request("monthly/2027-13/claim",{},400);
  await request(url,{days:15,userId:2},409);
  await request("companion",skin,403);
  const clear = async name => {
    const {habit}=await request("habits",{name});
    return (await request("habits/"+habit.id+"/complete",{})).user.questProgress.monthly;
  };
  const ready=await clear("Monthly pilot");
  assert.equal(ready.activeDays.length,15);
  assert.equal(ready.activeDays.at(-1),16);
  assert.deepEqual(await clear("Second clear today"),ready);
  const before=await dashboard();
  const claims=await Promise.all([1,2].map(()=>fetch(base+"/api/"+url,{
    method:"POST",headers:{Authorization:"Bearer new-player"},
  })));
  assert.deepEqual(claims.map(c=>c.status).sort(),[200,409]);
  await request(url,{},409);
  const after=await dashboard();
  assert.equal(after.questProgress.monthly.claimed,true);
  assert.deepEqual(after.questProgress.monthly.skins,[ready.reward]);
  for(const key of ["gems","exp","level","shards","boss","inventory"]) assert.deepEqual(after[key],before[key]);
  await request("companion",{...skin,species:"ember"},403);
  await api("/api/companion",403,skin);
  await request("companion",skin);
  const view=(await api("/api/players/14/showcase")).player;
  assert.deepEqual(view.profile.companion,skin);
  assert.ok(!view.questProgress);
  gameTime="2028-01-01 00:00:01+07";
  const reset=(await dashboard()).questProgress.monthly;
  assert.deepEqual(reset.activeDays,[]);
  assert.equal(reset.claimed,false);
  assert.equal(reset.reward.id,"polar");
  assert.deepEqual(reset.skins,[ready.reward]);
  await request("companion",{species:null});
  await request("companion",skin);
  await request(url,{},409);
  gameTime="2028-02-29 12:00:00+07";
  await db.exec(`INSERT INTO daily_activity(user_id,activity_date,completed_count)
    SELECT '14', DATE '2028-02-29'-d, 1 FROM generate_series(0,14) d`);
  const leap=(await dashboard()).questProgress.monthly;
  assert.equal(leap.resets,"2028-03-01");
  assert.equal(leap.activeDays.at(-1),29);
  await request("monthly/2028-02/claim",{skin:"storm"});
  assert.deepEqual((await dashboard()).questProgress.monthly.skins.map(s=>s.id),["rose","frostleaf"]);
  console.log("PASS monthly activity, concurrent claims, skin ownership, year rollover and leap day");
}

async function verifySmartReminders(api) {
  const { deliver, validPreferences } = require("../push");
  const prefs = {daily:false,weekly:false,streak:false,custom:true};
  assert.ok(validPreferences(prefs));
  assert.ok(!validPreferences({...prefs,showNames:"true"}));
  assert.ok(!validPreferences({...prefs,custom:1}));
  const request = (path,body,status=200,method) => api("/api/"+path,status,body,"new-player",method);
  const sent = [];
  const tick = (time,send) => {
    gameTime = time + ":00+07";
    return deliver({query},send ?? (async ({endpoint},payload) => {
      if (endpoint.startsWith("smart-")) sent.push({endpoint,...JSON.parse(payload)});
    }));
  };
  await db.exec("SET TIME ZONE 'Asia/Jakarta'");
  gameTime = "2027-04-19 06:00:00+07";
  for (const [device,p] of [["private",prefs],["named",{...prefs,showNames:true}],["off",{...prefs,custom:false}]]) {
    await db.query("INSERT INTO quest_push(endpoint,user_id,keys,preferences) VALUES($1,14,'{}',$2)",["smart-"+device,p]);
  }
  const base = {name:"Morning run",description:"secret text",reminderTime:"07:32"};
  for (const reminderTime of ["7:32","24:00","10:60",false,123]) await request("habits",{...base,reminderTime},400);
  const add = async details => (await request("habits",{...base,...details})).habit;
  const run = await add({weekdays:[1]});
  assert.equal(run.reminder_time,"07:32:00");
  const weekly = await add({name:"Write",weeklyTarget:1});
  await add({name:"Weekend",weekdays:[6,7]});
  const paused = await add({name:"Paused"});
  await request("habits/"+paused.id+"/archive",{archived:true});
  const removed = await add({name:"Removed"});
  await request("habits/"+removed.id,undefined,200,"DELETE");
  const cleared = await add({name:"Cleared"});
  await request("habits/"+cleared.id+"/complete",{});
  const edit = (h,time,status=200) => request("habits/"+h.id+"/schedule",
    {weekdays:h.weekdays,revision:h.edit_revision,reminderTime:time},status);
  const muted = await add({name:"Muted"});
  await edit(muted,"bad",400);
  assert.equal((await edit(muted,null)).habit.reminder_time,null);
  await tick("2027-04-19 07:31");
  assert.equal(sent.length,0);
  await Promise.all([tick("2027-04-19 07:32"),tick("2027-04-19 07:32")]);
  assert.equal(sent.length,2);
  assert.ok(sent.every(s=>s.kind==="custom" && s.title.includes("2 quests")));
  assert.equal(sent.find(s=>s.endpoint==="smart-named").body,"Morning run · Write");
  assert.ok(!JSON.stringify(sent.find(s=>s.endpoint==="smart-private")).includes("Morning run"));
  assert.ok(!JSON.stringify(sent).includes("secret text"));
  const status = await request("push/status",{endpoint:"smart-private"});
  assert.deepEqual(status.delivered.sort(),[run.id,weekly.id].sort());
  await edit(run,"08:00");
  await tick("2027-04-19 08:00");
  assert.equal(sent.length,2);
  await request("habits/"+weekly.id+"/complete",{});
  await tick("2027-04-20 07:32");
  assert.equal(sent.length,4);
  assert.equal(sent.slice(2).find(s=>s.endpoint==="smart-named").body,"Cleared");
  await tick("2027-04-26 07:32",async()=>{throw {statusCode:503};});
  await tick("2027-04-26 07:33");
  assert.equal(sent.length,6);
  assert.ok(sent.slice(4).find(s=>s.endpoint==="smart-named").body.includes("Write"));
  await tick("2027-04-26 07:34");
  assert.equal(sent.length,6);
  await add({name:"Midnight",reminderTime:"00:00"});
  await add({name:"Next minute",reminderTime:"00:01"});
  await tick("2027-04-26 23:59");
  assert.equal(sent.length,6);
  await tick("2027-04-27 00:01");
  const midnight = sent.slice(6).filter(s=>s.endpoint==="smart-named");
  assert.deepEqual(midnight.map(s=>s.tag).sort(),["custom-00:00","custom-00:01"]);
  await tick("2027-04-27 00:02");
  assert.equal(sent.length,10);
  await add({name:"Already passed",reminderTime:"00:01"});
  await tick("2027-04-27 00:03");
  assert.equal(sent.length,10);
  await tick("2027-04-28 00:10");
  assert.equal(sent.length,10);
  console.log("PASS grouped quest reminders, privacy, device preferences, schedule exclusions, retries and weekly reset");
}

async function verifyQuestEditor(api) {
  const request = (path,body,status=200) => api("/api/"+path,status,body,"new-player");
  const note = "Private notes\nSecond line <b>plain text</b>";
  const fixed = {name:"Practice", description:note, weekdays:[1,3], category:"Study"};
  for (const description of [null, 12, "x".repeat(501)]) await request("habits",{...fixed,description},400);
  const {habit} = await request("habits",fixed);
  assert.equal(habit.description,note);
  const path = "habits/"+habit.id;
  const edit = path+"/schedule";
  const cleared = await request(path+"/complete",{});
  const changes = {...fixed, name:"  Practice piano  ", description:"x".repeat(500),
    category:"Personal", weekdays:[1,4], revision:habit.edit_revision};
  await api("/api/"+edit,404,changes,"seven");
  for (const name of ["  ","x".repeat(256),null]) await request(edit,{...changes,name},400);
  await request(edit,{...changes,description:"x".repeat(501)},400);
  const saved = (await request(edit,changes)).habit;
  assert.equal(saved.name,"Practice piano");
  assert.equal(saved.description,changes.description);
  assert.deepEqual(saved.weekdays,[1,4]);
  assert.equal(saved.category,"Personal");
  assert.equal(saved.streak,1);
  assert.equal(saved.best_streak,1);
  assert.equal(saved.is_completed,true);
  await request(edit,{...changes,name:"Stale"},409);
  await request(path+"/complete",{},400);
  const board = await request("dashboard");
  assert.deepEqual(board.habits[0],saved);
  assert.equal(board.user.gems,cleared.user.gems);
  assert.equal(board.user.boss.damage,cleared.user.boss.damage);
  const activity = await request("activity");
  assert.deepEqual(activity.habits[0].clears,["2027-04-12"]);
  assert.ok(!JSON.stringify(activity).includes(changes.description));
  assert.ok(!JSON.stringify(await api("/api/players/14/showcase")).includes(changes.description));
  const other = await request("habits",{...fixed, name:"Another"});
  await request(edit,{...fixed,name:other.habit.name,revision:saved.edit_revision},409);
  const empty = await request(edit,{...changes,description:"",revision:saved.edit_revision});
  assert.equal(empty.habit.description,"");
  const weekly = (await request("habits",{name:"Sketch",weeklyTarget:3})).habit;
  const weeklyPath = "habits/"+weekly.id;
  await request(weeklyPath+"/complete",{});
  const edited = await request(weeklyPath+"/schedule",{
    name:"Draw",description:note,revision:weekly.edit_revision,weeklyTarget:4,
  });
  assert.deepEqual(edited.habit.weekly.days,[1]);
  assert.equal(edited.habit.weekly.target,3);
  assert.equal(edited.habit.weekly.nextTarget,4);
  assert.equal(edited.habit.description,note);
  console.log("PASS quest customization, privacy, validation, conflicting edits and progress preservation");
}

async function verifyStarterQuests(api, migration) {
  gameTime = "2027-04-07 09:00:00+07";
  await db.exec(`INSERT INTO users(id,username,supabase_uid)
    VALUES (14,'New player','00000000-0000-4000-8000-000000000014')`);
  const dashboard = () => api("/api/dashboard",200,undefined,"new-player");
  const boards = await Promise.all([dashboard(),dashboard()]);
  assert.equal(boards.filter(board=>board.user.starterQuestsAdded).length,1);
  const [first, second] = boards;
  assert.deepEqual(first.habits,second.habits);
  assert.deepEqual(first.habits.map(h=>h.category),["Study","Fitness","Personal"]);
  assert.deepEqual(first.habits[0].weekdays,[1,2,3,4,5,6,7]);
  assert.deepEqual(first.habits[1].weekdays,[6,7]);
  assert.equal(first.habits[2].weekly.target,3);
  assert.equal(first.user.questProgress.perfect.goal,1);
  assert.equal(first.user.totalQuestsCompleted,0);
  const remove = h => api("/api/habits/"+h.id,200,undefined,"new-player","DELETE");
  await remove(first.habits[1]);
  assert.deepEqual((await dashboard()).habits.map(h=>h.category),["Study","Personal"]);
  await remove(first.habits[0]);
  await remove(first.habits[2]);
  await db.exec(migration);
  gameTime = "2027-04-12 09:00:00+07";
  assert.deepEqual((await dashboard()).habits,[]);
  console.log("PASS one-time starter quests, overlapping first visits and permanent deletion");
}

async function verifyWeeklyGoals(api) {
  const request = (path,body,status=200) => api("/api/"+path,status,body,"seven");
  const day = date => { gameTime = date+" 09:00:00+07"; };
  day("2027-03-01");
  await db.exec("UPDATE habits SET archived=true WHERE user_id=7");
  const goal = {name:"Swim",category:"Fitness",weeklyTarget:3};
  for (const weeklyTarget of [0,8,2.5,"2"]) await request("habits",{...goal,weeklyTarget},400);
  const created = await request("habits",goal);
  const id = created.habit.id;
  const path = "habits/"+id;
  const read = async () => (await request("dashboard")).habits.find(h=>h.id===id).weekly;
  assert.equal(created.habit.weekly.target,3);
  assert.equal(created.boss.hp,24);
  assert.equal(created.questProgress.perfect.goal,0);
  assert.equal((await request("habits",goal)).habit.id,id);
  const {deliver} = require("../push");
  await db.exec(`INSERT INTO quest_push(endpoint,user_id,keys,preferences)
    VALUES ('weekly-test',7,'{}','{"daily":true}')`);
  const sent = [];
  const notify = () => deliver({query:(sql,args)=>query(sql.replace("EXTRACT(HOUR FROM CURRENT_TIMESTAMP)","9"),args)},
    async ({endpoint})=>sent.push(endpoint));
  await notify();
  assert.deepEqual(sent,["weekly-test"]);
  const first = await request(path+"/complete",{});
  assert.equal(first.user.boss.hp,24);
  assert.ok([10,20].includes(first.user.boss.damage));
  assert.equal(first.user.questProgress.perfect.paid,false);
  assert.equal(first.user.questProgress.weekly[0].count,1);
  assert.equal(first.habits[0].streak,0);
  await request(path+"/complete",{},400);
  day("2027-03-03");
  await request(path+"/complete",{});
  await request(path+"/schedule",{weeklyTarget:8},400);
  const edit = await request(path+"/schedule",{weeklyTarget:2,
    previous:{category:"Fitness",weekdays:[1,2,3,4,5,6,7],weeklyTarget:3}});
  assert.equal(edit.habit.weekly.target,3);
  assert.equal(edit.habit.weekly.nextTarget,2);
  day("2027-03-06");
  await request(path+"/complete",{});
  day("2027-03-07");
  const met = await read();
  assert.deepEqual(met.days,[1,3,6]);
  assert.equal(met.streak,1);
  await request(path+"/complete",{},409);
  await notify();
  assert.equal(sent.length,1);
  day("2027-03-08");
  assert.deepEqual((await read()).days,[]);
  assert.equal((await read()).target,2);
  assert.equal((await read()).streak,1);
  await request(path+"/archive",{archived:true});
  day("2027-03-17");
  await request(path+"/archive",{archived:false});
  await request(path+"/complete",{});
  day("2027-03-18");
  await request(path+"/complete",{});
  assert.equal((await read()).streak,2);
  day("2027-03-29");
  const history = (await request("activity")).habits.find(h=>h.id===id).weekly;
  assert.equal(history.streak,0);
  assert.equal(history.best,2);
  assert.equal(history.attempts,3);
  assert.deepEqual(history.history.map(w=>w.status),["Met","Paused","Met","Missed","In progress"]);
  const fixed = await request("habits",{name:"Swim",category:"Fitness"});
  assert.notEqual(fixed.habit.id,id);
  assert.equal(fixed.questProgress.perfect.goal,1);
  const perfect = await request("habits/"+fixed.habit.id+"/complete",{});
  assert.ok(perfect.user.questProgress.perfect.paid);
  day("2027-04-04");
  const late = await request("habits",{name:"Late start",weeklyTarget:7});
  day("2027-04-05");
  assert.equal((await request("dashboard")).habits.find(h=>h.id===late.habit.id).weekly.attempts,0);
  console.log("PASS weekly targets, reminders, boss HP, Perfect Day, target edits, partial weeks and streak history");
}

async function verifyQuestRaces(api,base) {
  const request = (path,body,status=200) => api("/api/"+path,status,body,"seven");
  gameTime = "2027-02-20 10:00:00+07"; // Saturday
  const weekend = {name:"Weekend race",weekdays:[6,7],category:"Fitness"};
  const saves = await Promise.all([request("habits",weekend),request("habits",weekend)]);
  assert.equal(saves[0].habit.id,saves[1].habit.id);
  assert.equal(saves.filter(s=>s.alreadyExists).length,1);
  const id = saves[0].habit.id;
  const path = "habits/"+id;
  const before = await request("dashboard");
  assert.equal(before.user.questProgress.weekday,6);
  const gameDay = before.user.questProgress.today;
  const clears = await Promise.all([1,2].map(()=>fetch(base+"/api/"+path+"/complete",{
    method:"POST",headers:{Authorization:"Bearer seven","Content-Type":"application/json"},
    body:JSON.stringify({gameDay}),
  })));
  assert.deepEqual(clears.map(r=>r.status).sort(),[200,400]);
  const paid = await clears.find(r=>r.ok).json();
  const after = await request("dashboard");
  assert.equal(after.user.totalQuestsCompleted,before.user.totalQuestsCompleted+1);
  assert.equal(after.user.gems,before.user.gems+paid.rewardInfo.earnedGems);
  assert.equal(after.user.level*100+after.user.exp,before.user.level*100+before.user.exp+paid.rewardInfo.earnedExp);
  assert.equal(after.user.boss.damage,paid.user.boss.damage);
  assert.equal(after.habits.find(h=>h.id===id).streak,1);

  const order = after.habits.map(h=>h.id).reverse();
  await request("habits/reorder",{habitIds:order.slice(1)},409);
  await request("habits/reorder",{habitIds:[order[1],...order.slice(1)]},409);
  assert.deepEqual((await request("dashboard")).habits,after.habits);
  const previousIds = after.habits.map(h=>h.id);
  await request("habits/reorder",{habitIds:order,previousIds});
  await request("habits/reorder",{habitIds:previousIds,previousIds},409);
  assert.deepEqual((await request("dashboard")).habits.map(h=>h.id),order);
  await request(path+"/archive",{archived:true});
  await request("habits/reorder",{habitIds:order},409);
  const other = await request("habits",weekend);
  await request(path+"/archive",{archived:false},409);
  const schedule = "habits/"+other.habit.id+"/schedule";
  const previous = {weekdays:[6,7],category:"Fitness"};
  await request(schedule,{weekdays:[1],previous});
  await request(schedule,{weekdays:[2],previous},409);
  await request(path+"/archive",{archived:false});
  await request(path+"/schedule",{weekdays:[1]},409);
  await request(path+"/complete",{gameDay},400);

  gameTime = "2027-02-21 00:01:00+07";
  await request(path+"/complete",{gameDay},409);
  const sunday = await request("dashboard");
  assert.equal(sunday.user.questProgress.weekday,7);
  assert.equal(sunday.habits.find(h=>h.id===id).is_completed,false);
  const next = await request(path+"/complete",{gameDay:sunday.user.questProgress.today});
  assert.equal(next.habits.find(h=>h.id===id).streak,2);
  gameTime = "2027-02-22 08:00:00+07";
  await request(path+"/complete",{},400);
  const monday = await request("dashboard");
  assert.equal(monday.habits.find(h=>h.id===id).streak,2);
  assert.equal(monday.user.boss.damage,0);
  assert.deepEqual((await request("activity")).habits.find(h=>h.id===id).clears,["2027-02-20","2027-02-21"]);
  console.log("PASS overlapping creates and clears, rewards, reorder conflicts, restore, weekend and Monday reset");
}

async function verifyActivity(api) {
  gameTime="2027-02-01 09:00:00+07";
  const request=(url,status=200,body)=>api("/api/"+url,status,body,"seven");
  await api("/api/activity",401,undefined,"invalid");
  await request("habits",400,{name:"Bad",category:"Unknown"});
  assert.equal((await request("dashboard")).habits.length,0);
  const created=await request("habits",200,{name:"Read privately",weekdays:[1,3],category:"Study"});
  const id=created.habits[0].id;
  const base="habits/"+id+"/";
  await api("/api/"+base+"archive",404,{archived:true});
  await request(base+"complete",200,{});
  await request(base+"complete",400,{});
  await request(base+"archive",200,{archived:true});
  assert.equal((await request("dashboard")).habits.length,0);
  await request(base+"complete",404,{});
  await request(base+"schedule",404,{weekdays:[3]});
  await request(base+"archive",200,{archived:false});
  await request(base+"complete",400,{});
  const check=await request("activity");
  assert.equal(check.today,"2027-02-01");
  assert.equal(check.habits[0].category,"Study");
  assert.deepEqual(check.habits[0].clears,["2027-02-01"]);
  assert.equal(check.habits[0].schedules.length,1);
  assert.ok(!JSON.stringify(await api("/api/activity")).includes("Read privately"));
  gameTime="2027-02-02 12:00:00+07";
  await request(base+"schedule",200,{weekdays:[2,3],category:"Personal"});
  await request(base+"complete",200,{});
  gameTime="2027-02-03 12:00:00+07";
  const archived=await request(base+"archive",200,{archived:true});
  assert.equal(archived.questProgress.perfect.goal,0);
  assert.equal((await request("activity")).habits[0].archived,true);
  gameTime="2027-02-16 12:00:00+07";
  await request(base+"archive",200,{archived:false});
  await request(base+"complete",200,{});
  const report=await request("activity");
  assert.deepEqual(report.habits[0].schedules.map(s=>s.days),[[1,3],[2,3],[],[2,3]]);
  assert.deepEqual(report.habits[0].clears,["2027-02-01","2027-02-02","2027-02-16"]);
  assert.equal(report.habits[0].best,3);
  assert.equal(report.habits[0].category,"Personal");
  gameTime="2027-02-19 12:00:00+07";
  await request("dashboard");
  const missed=(await request("activity")).habits[0];
  assert.equal(missed.streak,0);
  assert.equal(missed.best,3);

  const study = await request("habits",200,{name:"Study",category:"Study"});
  const weekend = await request("habits",200,{name:"Run",category:"Fitness",weekdays:[6,7]});
  const retry = await request("habits",200,{name:" Run ",category:"Fitness",weekdays:[7,6]});
  assert.equal(retry.alreadyExists,true);
  assert.equal(retry.habit.id,weekend.habit.id);
  const journal = await request("habits",200,{name:"Journal",category:"Personal"});
  const board = (await request("dashboard")).habits;
  assert.deepEqual(board.map(h=>h.id),[id,study.habit.id,weekend.habit.id,journal.habit.id]);
  assert.deepEqual(board[2].weekdays,[6,7]);
  assert.deepEqual(board[3].weekdays,[1,2,3,4,5,6,7]);
  const weekday = await request("habits",200,{name:"Run",category:"Fitness",weekdays:[1]});
  assert.notEqual(weekday.habit.id,weekend.habit.id);
  const removeWeekend = (token,status) => api("/api/habits/"+weekend.habit.id,status,undefined,token,"DELETE");
  await removeWeekend("player-two",404);
  const removed = await removeWeekend("seven",200);
  assert.equal(removed.deletedId,weekend.habit.id);
  await removeWeekend("seven",404);
  await request("habits",200,{name:"Study again",category:"Study"});
  const replacement = await request("habits",200,{name:"Swim",category:"Fitness",weekdays:[6,7]});
  const refreshed = (await request("dashboard")).habits;
  assert.deepEqual(refreshed.filter(h=>h.category==="Fitness").map(h=>h.id),
    [weekday.habit.id,replacement.habit.id]);
  assert.ok(!(await request("activity")).habits.some(h=>h.id===weekend.habit.id));
  const recreated = await request("habits",200,{name:"Run",category:"Fitness",weekdays:[6,7]});
  assert.equal(recreated.alreadyExists,false);
  assert.notEqual(recreated.habit.id,weekend.habit.id);
  const { questBoard } = await import("../../client/src/questBoard.js");
  let state = { habits: weekday.habits, deleted: new Set() };
  state = questBoard(state,{type:"delete",id:removed.deletedId});
  state = questBoard(state,weekday.habits); // delayed board response
  assert.ok(!state.habits.some(h=>h.id===removed.deletedId));
  state = questBoard(state,list=>[...list,recreated.habit]);
  assert.ok(state.habits.some(h=>h.id===recreated.habit.id));
  console.log("PASS permanent deletion, stale response, and weekend quest recreation");
  console.log("PASS private activity, category validation, duplicate prevention, schedule changes, archive and streak records");
}

async function verifySocial(api) {
  gameTime="2027-01-17 07:00:00+07";
  const state=(token)=>api("/api/social",200,undefined,token);
  const post=(path,status=200,token)=>api("/api/"+path,status,{},token);
  const cheer=(target,status,token)=>post("social/cheer/"+target,status,token);
  const inbox=token=>post("social/inbox",200,token);
  const party=async token=>api("/api/party",200,undefined,token);
  let id;
  const act=(action,status=200,token,target)=>api("/api/party/"+action,status,{id,target},token);
  await api("/api/social",401,undefined,"invalid");
  await cheer(4,409);
  await post("friends/4/request");
  assert.deepEqual((await state()).partners,[]);
  await cheer(4,409);
  await post("friends/2/accept",200,"cycle");
  const before=await state();
  const other=await state("cycle");
  assert.deepEqual((await party()).invites,[]);
  assert.equal((await party()).party,undefined);
  await api("/api/party/create",400,{name:"  "});
  await api("/api/party/create",400,{name:"x".repeat(33)});
  await api("/api/party/create",200,{name:"  Moon Runners  "});
  id=(await party()).party.id;
  assert.equal((await party()).party.name,"Moon Runners");
  await act("create",409);
  await act("start",409);
  await act("invite",409,undefined,3);
  await act("invite",200,undefined,4);
  assert.equal((await party("cycle")).invites[0].id,id);
  assert.equal((await party("cycle")).invites[0].name,"Moon Runners");
  await api("/api/party/rename",409,{id,name:"Guest edit"},"cycle");
  await post("friends/4/remove");
  assert.equal((await party()).party.members.length,1);
  await post("friends/4/request");
  await post("friends/2/accept",200,"cycle");
  await act("accept",409,"cycle");
  await act("invite",200,undefined,4);
  await act("decline",200,"cycle");
  await act("accept",409,"cycle");
  await act("invite",200,undefined,4);
  await act("accept",200,"cycle");
  await api("/api/party/rename",409,{id,name:"Member edit"},"cycle");
  await api("/api/party/rename",400,{id,name:"Invalid\nname"});
  await api("/api/party/rename",200,{id,name:"Daybreak"});
  const team = await party("cycle");
  assert.equal(team.party.name,"Daybreak");
  assert.deepEqual(team.party.members.map(m=>m.id),[2,4]);
  assert.deepEqual(team.raid,(await party()).raid);
  await act("start",409,"cycle");
  await act("create",409,"cycle");
  await act("start");
  assert.equal((await party()).party.hp,20);
  await act("invite",409,undefined,4);
  assert.deepEqual(await cheer(4),{count:1,earned:2});
  await cheer(4,409);
  assert.equal((await state()).gems,before.gems+2);
  assert.equal((await state("cycle")).gems,other.gems+5);
  assert.equal((await inbox("cycle")).cheers[0].gems,5);
  assert.equal((await inbox("cycle")).cheers.length,0);
  assert.equal((await state("cycle")).partners[0].received,true);
  await cheer(2,200,"cycle");
  gameTime="2027-01-17 08:00:00+07";
  const add=await api("/api/habits",200,{name:"Private morning run"});
  const habit=add.habits.find(h=>h.name==="Private morning run");
  await db.query("UPDATE habits SET weekdays=ARRAY[1] WHERE user_id=2 AND id<>$1",[habit.id]);
  await post("habits/"+habit.id+"/complete");
  await act("claim",409);
  const peerState=await state("cycle");
  assert.equal((await party("cycle")).party.damage,10);
  assert.equal(peerState.feed[0].perfect,true);
  assert.ok(!JSON.stringify(peerState).includes("Private morning run"));
  const peerHabit=(await api("/api/habits",200,{name:"Weekly party quest",weeklyTarget:1},"cycle")).habit;
  await post("habits/"+peerHabit.id+"/complete",200,"cycle");
  const win=await state();
  assert.equal((await party()).party.damage,20);
  assert.equal((await act("claim")).gems,win.gems+50);
  await act("claim",409);
  await act("claim",200,"cycle");
  assert.equal((await party()).party.claimed,true);
  await act("leave",200,"cycle");
  assert.equal((await party()).party.damage,20);
  assert.equal((await party("cycle")).party,undefined);
  await post("friends/4/remove");
  assert.deepEqual((await state()).feed,[]);
  assert.deepEqual((await state()).partners,[]);
  await cheer(4,409);
  gameTime="2027-01-17 09:00:00+07";
  await post("friends/4/request");
  await post("friends/2/accept",200,"cycle");
  assert.equal((await party("cycle")).party,undefined);
  assert.deepEqual((await state()).feed,[]);
  await cheer(4,409);
  await post("friends/4/remove");
  gameTime="2027-01-18 00:00:00+07";
  await db.exec(`INSERT INTO friendships(sender_id,recipient_id,accepted_at)
    SELECT 2,n,'2027-01-17 10:00:00+07' FROM generate_series(4,10) n`);
  const reset=await state();
  assert.equal((await party()).party,undefined);
  assert.ok(reset.partners.every(p=>!p.cheered && !p.received));
  await act("claim",409);
  await act("create");
  id=(await party()).party.id;
  for(const uid of [4,5,6]) await act("invite",200,undefined,uid);
  await act("invite",409,undefined,7);
  await act("remove",200,undefined,6);
  await act("invite",200,undefined,7);
  await act("accept",200,"cycle");
  await act("accept",200,"five");
  await act("accept",200,"seven");
  await act("start");
  const full=(await party()).party;
  assert.equal(full.name,"O'Brien's party");
  assert.equal(full.hp,280);
  assert.equal(full.damage,0);
  assert.equal(full.claimed,false);
  assert.equal(full.members.length,4);
  await db.query(`INSERT INTO social_completions(player_id,game_day,happened_at,perfect,party_id)
    SELECT 2,'2027-01-18','2027-01-18 00:00:00+07',false,$1 FROM generate_series(1,28)`,[id]);
  await act("claim",409);
  await db.query(`INSERT INTO social_completions(player_id,game_day,happened_at,perfect,party_id)
    VALUES (4,'2027-01-18','2027-01-18 00:00:00+07',false,$1)`,[id]);
  await act("claim",409,"five");
  const paid=await act("claim");
  assert.deepEqual(await cheer("all"),{count:7,earned:10});
  await cheer("all",409);
  assert.equal(paid.gems,reset.gems+50);
  assert.equal((await state()).gems,paid.gems+10);
  await db.exec(`INSERT INTO friend_cheers(sender_id,recipient_id,game_day,sent_at,sender_gems,recipient_gems)
    SELECT n,2,'2027-01-18','2027-01-18 00:00:00+07',2,5 FROM generate_series(5,9) n`);
  await cheer(2,200,"cycle");
  assert.equal((await state()).gems,paid.gems+10);
  assert.equal((await inbox()).cheers.reduce((sum,c)=>sum+c.gems,0),25);
  console.log("PASS cheer caps, inbox, cheer back/all, private feed, party invites, membership, 2–4 player progress, claims and Monday reset");
}

async function verifyFriends(api) {
  const send=(id,action,status=200,token="player-two")=>
    api("/api/friends/"+id+"/"+action,status,{userId:3},token);
  const list=async token=>(await api("/api/friends",200,undefined,token)).connections;
  const board=(type,query="",token="player-two")=>
    api("/api/leaderboard/"+type+"?scope=friends"+query,200,undefined,token);
  await api("/api/friends",401,undefined,"invalid");
  await send(4,"request",401,"invalid");
  await send(2,"request",400);
  await send("oops","request",400);
  await send(999,"request",409);
  await send(4,"request");
  await send(4,"request",409);
  await send(2,"request",409,"cycle");
  assert.equal((await list())[0].status,"sent");
  const incoming=await list("cycle");
  assert.equal(incoming[0].status,"received");
  assert.deepEqual(Object.keys(incoming[0]).sort(),["id","level","status","username"]);
  await send(4,"accept",409);
  await send(4,"decline",409);
  await send(2,"cancel",409,"cycle");
  await send(4,"remove",409);
  assert.deepEqual((await board("level")).leaderboard.map(p=>p.id),[2]);
  await send(4,"cancel");
  assert.deepEqual(await list("cycle"),[]);
  await send(4,"request");
  await send(2,"decline",200,"cycle");
  assert.deepEqual(await list(),[]);
  await send(4,"request");
  await send(2,"accept",200,"cycle");
  await send(2,"accept",409,"cycle");
  await send(4,"cancel",409);
  await send(2,"decline",409,"cycle");
  assert.equal((await list())[0].status,"friends");
  assert.equal((await list("cycle"))[0].status,"friends");
  for(const type of ["level","streak"]){
    const result=await board(type);
    assert.deepEqual(result.leaderboard.map(p=>p.id).sort(),[2,4]);
    assert.equal(result.standing.rank,1);
    const filtered=await board(type,"&q=4");
    assert.equal(filtered.leaderboard[0].player_rank,2);
    assert.equal(filtered.standing.rank,1);
    assert.equal((await board(type,"","cycle")).standing.rank,2);
    assert.deepEqual((await board(type,"&q=3")).leaderboard,[]);
    assert.equal((await api("/api/leaderboard/"+type)).leaderboard.length,10);
  }
  await api("/api/leaderboard/level?scope=other",400);
  await send(2,"remove",200,"cycle");
  assert.deepEqual(await list(),[]);
  assert.equal((await board("level")).leaderboard.length,1);
  console.log("PASS private friend requests, permissions, consent, removal and scoped level/streak ranks");
}

async function verifyBossCycle(request) {
  await db.exec("SET TIME ZONE 'Asia/Jakarta'");
  const date=day=>new Date(Date.UTC(2026,11,14+day)).toISOString().slice(0,10);
  const clock=(day,time="00:00:00")=>{ gameTime=date(day)+" "+time+"+07"; };
  const dashboard=async()=> (await request("/api/dashboard")).user;
  const claim=(week,status)=>request("/api/boss/"+week+"/claim",status,{});
  const names=["Verdant Slime King","Infernal Knight","Frostbound Dragon","Shadow Monarch"];
  const raids=["Twin Drakes","Sunforge Titan","Abyssal Kraken","Moonveil Moth"];
  clock(0);
  const {habits}=await request("/api/habits",200,{name:"Read daily"});
  const complete=(status=200)=>request("/api/habits/"+habits[0].id+"/complete",status,{});
  for(let week=0;week<4;week++) {
    const monday=week*7;
    const first=await dashboard();
    assert.equal(first.boss.week,date(monday));
    assert.equal(first.boss.name,names[week]);
    assert.equal(first.boss.next.name,names[(week+1)%4]);
    const {raid}=await request("/api/party");
    assert.equal(raid.name,raids[week]);
    assert.equal(raid.next.name,raids[(week+1)%4]);
    assert.equal(raid.next.week,date(monday+7));
    assert.equal(raid.week,first.boss.week);
    assert.equal(raid.deadline,first.boss.deadline);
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
