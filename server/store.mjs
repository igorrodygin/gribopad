import {createHmac,createHash,timingSafeEqual} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';

const product = {item_id:'moon_glade',title:'Тема «Лунная поляна»',price:3};
const bouquet = {item_id:'mushroom_bouquet',title:'Грибной букет в коллекцию',price:3};
const linkedOkApps = new Map([['54949523','512005711541']]);
const positive = value => /^[1-9]\d{0,14}$/.test(value ?? '');
const err = (error_code,error_msg,critical=true) => ({error:{error_code,error_msg,critical}});
function unique(raw) {
  const data = Object.create(null);
  for (const [k,v] of new URLSearchParams(raw)) {
    if (Object.hasOwn(data,k)) throw new Error('Duplicate field');
    data[k]=v;
  }
  return data;
}
function equal(a,b) {
  const left=Buffer.from(a??''), right=Buffer.from(b);
  return left.length===right.length && timingSafeEqual(left,right);
}
function owner(query,secret,app) {
  const p=unique(query);
  const fields=Object.keys(p).filter(k=>k.startsWith('vk_')).sort();
  const canonical=fields.map(k=>encodeURIComponent(k)+'='+encodeURIComponent(p[k])).join('&');
  const signature=createHmac('sha256',secret).update(canonical).digest('base64url');
  // OK also sends Unix milliseconds. Keep the original string in the signed data.
  const isMilliseconds=p.vk_client==='ok' && /^\d{13}$/.test(p.vk_ts);
  const issuedSeconds=Number(p.vk_ts)/(isMilliseconds ? 1000 : 1);
  const age=Date.now()/1000-issuedSeconds;
  if (!equal(p.sign,signature)||p.vk_app_id!==app||!positive(p.vk_user_id)||
      !positive(p.vk_ts)||age>7200||age< -60) return null;
  if (p.vk_client === 'ok') return positive(p.vk_ok_user_id) ? 'ok:' + p.vk_ok_user_id : null;
  return p.vk_user_id;
}
export function openStore({file,app,secret,mode,okKey,okSecret}) {
  if (!positive(app)||!secret||!['test','live'].includes(mode)) throw Error('Set VK_APP_ID, VK_SECRET and VK_PAYMENT_MODE (test or live)');
  const db=new DatabaseSync(file);
  db.exec(`PRAGMA busy_timeout=3000; PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS vk_orders(id INTEGER PRIMARY KEY, app TEXT, mode TEXT, vk_order TEXT,
      recipient TEXT, payer TEXT, sku TEXT, vk_item TEXT, price INTEGER, status TEXT,
      UNIQUE(app,mode,vk_order));
    `);
  // Replace the old per-SKU ownership limits without changing existing order IDs.
  db.exec('BEGIN IMMEDIATE');
  try {
    if (db.prepare('PRAGMA user_version').get().user_version===0) {
      db.exec(`DROP INDEX IF EXISTS vk_owned;
        CREATE UNIQUE INDEX vk_owned ON vk_orders(app,mode,recipient,sku)
          WHERE status='chargeable' AND sku='moon_glade';
        CREATE TABLE ok_payments_v2 (
          app TEXT NOT NULL, application_key TEXT NOT NULL, transaction_id TEXT NOT NULL,
          mode TEXT NOT NULL, uid TEXT NOT NULL, sku TEXT NOT NULL, amount INTEGER NOT NULL,
          PRIMARY KEY(application_key,transaction_id))`);
      if (db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='ok_payments'").get()) {
        db.exec('INSERT INTO ok_payments_v2 SELECT app,application_key,transaction_id,mode,uid,sku,amount FROM ok_payments; DROP TABLE ok_payments');
      }
      db.exec(`ALTER TABLE ok_payments_v2 RENAME TO ok_payments;
        CREATE UNIQUE INDEX ok_owned ON ok_payments(app,mode,uid,sku) WHERE sku IN ('moon_glade_ok_live','moon_glade_ok_test');
        PRAGMA user_version=1`);
    }
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  const okProduct = {...product,item_id:'moon_glade_ok_'+mode,price:3};
  const okBouquet = {...bouquet,item_id:'mushroom_bouquet_ok_'+mode};
  const okOwned = uid => db.prepare('SELECT 1 FROM ok_payments WHERE app=? AND mode=? AND uid=? AND sku=?')
    .get(app,mode,uid,okProduct.item_id);
  const night='data:image/png;base64,'+readFileSync(new URL('./moon.png',import.meta.url)).toString('base64');
  const active=u=>db.prepare("SELECT id FROM vk_orders WHERE app=? AND mode=? AND recipient=? AND sku=? AND status='chargeable'").get(app,mode,u,product.item_id);
  function shop(query,orderId) {
    let user;try{user=owner(query,secret,app);}catch{}
    if (!user) return {status:401,body:{message:'Снова откройте игру из VK.'}};
    const isOK = user.startsWith('ok:');
    const owned=Boolean(isOK ? okOwned(user.slice(3)) : active(user));
    const bouquetCount=isOK
      ? db.prepare('SELECT COUNT(*) AS n FROM ok_payments WHERE app=? AND mode=? AND uid=? AND sku=?').get(app,mode,user.slice(3),okBouquet.item_id).n
      : db.prepare("SELECT COUNT(*) AS n FROM vk_orders WHERE app=? AND mode=? AND recipient=? AND sku=? AND status='chargeable'").get(app,mode,user,bouquet.item_id).n;
    const okOrder=isOK && typeof orderId==='string' && db.prepare('SELECT sku FROM ok_payments WHERE app=? AND mode=? AND uid=? AND transaction_id=?').get(app,mode,user.slice(3),orderId);
    const order=!isOK && positive(orderId)?db.prepare('SELECT status,sku FROM vk_orders WHERE app=? AND mode=? AND recipient=? AND vk_order=?').get(app,mode,user,orderId):null;
    return {status:200,body:{user,mode,bouquet:isOK ? okBouquet : bouquet,bouquetCount,product:isOK ? okProduct : product,site:isOK ? 'OK' : 'VK',paymentsEnabled:!isOK || Boolean(okKey && okSecret),owned,background:owned?night:null,orderSku:order?.sku??okOrder?.sku??null,orderStatus:order?.status??(okOrder?'chargeable':null)}};
  }
  function callback(raw) {
    let p;try{p=unique(raw);}catch{return err(11,'Invalid fields');}
    const signed=Object.keys(p).filter(k=>k!=='sig').sort().map(k=>k+'='+p[k]).join('');
    if(!equal(p.sig,createHash('md5').update(signed+secret).digest('hex')))return err(10,'Invalid signature');
    const suffix=mode==='test'?'_test':'';
    const catalogRequest=p.notification_type==='get_item' || p.notification_type==='get_item_test';
    const linkedCatalog=catalogRequest && p.site==='OK' && linkedOkApps.get(app)===p.app_id && positive(p.app_id);
    if (p.app_id!==app && !linkedCatalog) return err(11,'Invalid application');
    // VK omits version in the legacy notification format.
    if (p.version!==undefined && !/^5\.\d+$/.test(p.version)) return err(11,'Invalid version');
    if (p.site && !['VK','OK'].includes(p.site)) return err(11,'Unexpected platform');
    const catalog=p.site==='OK' ? [okProduct,okBouquet] : [product,bouquet];
    const item=catalog.find(entry=>entry.item_id===p.item);
    if(!item)return err(20,'Unknown product');
    let transaction=false;
    try{
      if (catalogRequest) {
        if(p.site==='OK') return okKey && okSecret ? {response:{...item,expiration:600}} : err(2,'OK payments unavailable',false);
        const sameMode = p.notification_type==='get_item'+suffix;
        return item===product && sameMode && positive(p.receiver_id) && active(p.receiver_id)
          ? err(21,'Already owned') : {response:{...item,expiration:600}};
      }
      if (!positive(p.receiver_id) || !positive(p.user_id) || p.user_id!==p.receiver_id || !positive(p.order_id))
        return err(11,'Invalid order');
      if(p.site && p.site!=='VK')return err(11,'Unexpected platform');
      if(p.notification_type!=='order_status_change'+suffix||!['chargeable','refunded'].includes(p.status)||
        !p.item_id||p.item_price!==String(item.price)||Number(p.item_discount??0)!==0)return err(11,'Invalid purchase');
      db.exec('BEGIN IMMEDIATE');transaction=true;
      const old=db.prepare('SELECT * FROM vk_orders WHERE app=? AND mode=? AND vk_order=?').get(app,mode,p.order_id);
      if(old&&(old.recipient!==p.receiver_id||old.payer!==p.user_id||old.vk_item!==p.item_id||old.sku!==p.item)) {
        db.exec('ROLLBACK');return err(11,'Conflicting order');
      }
      if(item===product&&!old&&p.status==='chargeable'&&active(p.receiver_id)){db.exec('ROLLBACK');return err(21,'Already owned');}
      let id=old?.id;
      if(!old) {
        id=db.prepare('INSERT INTO vk_orders(app,mode,vk_order,recipient,payer,sku,vk_item,price,status) VALUES (?,?,?,?,?,?,?,?,?)')
          .run(app,mode,p.order_id,p.receiver_id,p.user_id,p.item,p.item_id,item.price,p.status).lastInsertRowid;
      } else if(p.status==='refunded'&&old.status!=='refunded'){
        db.prepare("UPDATE vk_orders SET status='refunded' WHERE id=?").run(id);
      }
      db.exec('COMMIT');transaction=false;
      return {response:{order_id:Number(p.order_id),app_order_id:Number(id)}};
    }catch{
      if(transaction)try{db.exec('ROLLBACK');}catch{}
      return err(2,'Temporary storage error',false);
    }
  }
  function okPayment(raw) {
    const invalid = reason => ({error_code:1001,error_msg:'Invalid payment',error_data:reason});
    if (!okKey || !okSecret) return {error_code:2,error_msg:'OK payments unavailable',error_data:null};
    let p;
    try { p=unique(raw); } catch { return invalid('duplicate_parameter'); }
    const signed=Object.keys(p).filter(k=>k!=='sig').sort().map(k=>k+'='+p[k]).join('');
    if (!equal(p.sig,createHash('md5').update(signed+okSecret).digest('hex')))
      return {error_code:104,error_msg:'Invalid signature',error_data:'signature_mismatch'};
    if (p.application_key!==okKey) return invalid('application_key_mismatch');
    if (p.method!=='callbacks.payment') return invalid('unexpected_method');
    if (!positive(p.uid)) return invalid('invalid_uid');
    if (!p.transaction_id || p.transaction_id.length>128) return invalid('invalid_transaction_id');
    const item=[okProduct,okBouquet].find(entry=>entry.item_id===p.product_code);
    if (!item) return invalid('unknown_product');
    if (p.amount!==String(item.price)) return invalid('amount_mismatch');
    if (p.currency && p.currency.toUpperCase()!=='OK') return invalid('unsupported_currency');
    if (p.extra_attributes) {
      try {
        const extra=JSON.parse(p.extra_attributes);
        if (!extra || typeof extra!=='object' || Array.isArray(extra)) return invalid('invalid_extra_attributes');
        if (extra.action) return invalid('unsupported_action');
      } catch { return invalid('invalid_extra_attributes'); }
    }
    try {
      db.exec('BEGIN IMMEDIATE');
      const old=db.prepare('SELECT * FROM ok_payments WHERE application_key=? AND transaction_id=?').get(okKey,p.transaction_id);
      if (old) {
        db.exec('COMMIT');
        const same = old.app===app && old.mode===mode && old.uid===p.uid && old.sku===p.product_code && old.amount===item.price;
        return same ? true : invalid('transaction_conflict');
      }
      if (item===okProduct && okOwned(p.uid)) {db.exec('ROLLBACK');return invalid('already_owned');}
      db.prepare('INSERT INTO ok_payments(app,application_key,transaction_id,mode,uid,sku,amount) VALUES (?,?,?,?,?,?,?)')
        .run(app,okKey,p.transaction_id,mode,p.uid,p.product_code,item.price);
      db.exec('COMMIT');
      return true;
    } catch {
      if (db.isTransaction) db.exec('ROLLBACK');
      return {error_code:2,error_msg:'Temporary storage error',error_data:null};
    }
  }
  return {shop,callback,okPayment,close:()=>db.close()};
}
