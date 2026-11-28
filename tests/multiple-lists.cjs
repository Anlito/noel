const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

(async () => {
  const { db, id, as, read, write } = await require('./fixture.cjs')();
  const install = name => db.exec(fs.readFileSync(path.join(__dirname, '../supabase/migrations', name+'.sql'), 'utf8'));
  await as(null, 'postgres');
  for (const name of [
    '2026110101_child_reservations', '2026110102_gift_preferences',
    '2026110103_purchase_tracking', '2026110601_reserver_privacy'
  ]) await install(name);

  const snapshot = async () => (await db.query(`select
    (select jsonb_agg(to_jsonb(l)-'title'-'is_primary' order by id) from noel_private.lists l) lists,
    (select jsonb_agg(g order by id) from noel_private.gifts g) gifts,
    (select jsonb_agg(r order by gift_id) from noel_private.reservations r) reservations,
    (select jsonb_agg(p order by list_id,family_id) from noel_private.publications p) publications,
    (select jsonb_agg(m order by list_id,user_id) from noel_private.managers m) managers`)).rows[0];
  const before = await snapshot();
  await install('2026112801_multiple_lists');
  await install('2026112801_multiple_lists');
  assert.deepEqual(await snapshot(), before);

  await as(1);
  const boot = await read('bootstrap');
  const first = boot.families[0].id;
  const main = boot.lists.find(l => !l.child_id);
  const child = boot.lists.find(l => l.child_id);
  assert(main.is_primary && child.is_primary);
  const secret = (await write('list-create', first, null, {title:'Surprises'})).id;
  await assert.rejects(() => write('publish', first, secret, {families:[id(99)]}), /Famille non autorisée/);
  const second = (await write('create-family', null, null, {name:'Autre famille',publish:true})).id;
  assert.deepEqual((await read('family', second)).lists.map(l => l.id), [main.id]);
  const invite = (await read('admin', second)).invite_code;
  await write('publish', first, main.id, {families:[first, second]});
  await write('list-rename', first, secret, {title:'Idées privées'});

  await as(2);
  await assert.rejects(() => read('list', first, secret), /Liste non accessible/);
  await assert.rejects(() => write('list-rename', first, main.id, {title:'Intrusion'}), /Gestion non autorisée/);
  const legacy = (await read('list', first, main.id)).gifts[0];
  assert(legacy.reserved && legacy.mine && !('reserver' in legacy));
  await as(1);
  assert(!('reserved' in (await read('list', first, main.id)).gifts[0]));
  await assert.rejects(() => write('list-create', first, id(99), {title:'Intrusion'}), /Enfant non accessible/);
  await write('gift-save', first, main.id, {title:'Nouvelle idée',preference:1,second_hand:true});
  const original = (await read('list', first, main.id)).gifts.find(g => g.title==='Nouvelle idée');
  await write('gift-transfer', first, main.id, {gift_id:original.id,list_id:secret,mode:'copy'});
  const copied = (await read('list', first, secret)).gifts[0];
  assert.notEqual(copied.id, original.id);
  assert.equal(copied.preference, 1);
  assert.equal(copied.second_hand, true);
  const duplicate = (await write('list-duplicate', first, main.id, {title:'Copie'})).id;
  assert.deepEqual((await read('list', first, duplicate)).families, []);
  await write('publish', first, secret, {families:[first,second]});
  await write('gift-transfer', first, main.id, {gift_id:id(20),list_id:secret,mode:'move'});

  await as(2);
  assert((await read('list', first, secret)).gifts.find(g=>g.id===id(20)).mine);
  await as(3);
  await write('join-family', null, null, {code:invite});
  const acrossFamilies = (await read('list', second, secret)).gifts.find(g=>g.id===id(20));
  assert(acrossFamilies.reserved && !acrossFamilies.mine && !('reserver' in acrossFamilies));
  await assert.rejects(() => write('reserve', second, id(20)), /déjà réservé/);
  await as(2);
  await write('release', first, id(20));
  await as(3);
  await write('reserve', second, id(20));
  await as(2);
  assert((await read('list', first, secret)).gifts.find(g=>g.id===id(20)).reserved);
  await as(1);
  const childExtra = (await write('list-create', first, child.child_id, {title:'Jeux'})).id;
  await write('publish', first, child.id, {families:[first]});
  await write('publish', first, childExtra, {families:[first]});
  await write('manager', first, childExtra, {user_id:id(2),enabled:true});
  await as(2);
  await write('gift-save', first, childExtra, {title:'Jeu'});
  await assert.rejects(() => write('list-delete', first, childExtra), /Parent ou propriétaire/);
  await as(1);
  await write('list-delete', first, child.id);
  assert((await read('list', first, childExtra)).is_primary);
  await assert.rejects(() => write('list-delete', first, childExtra), /dernière/);
  await write('child-delete', first, childExtra);
  assert(!(await read('bootstrap')).lists.some(l=>l.child_id===child.child_id));
  await db.close();
  console.log('Multiple lists migration, gifts and permissions OK');
})().catch(error => { console.error(error); process.exitCode=1; });
