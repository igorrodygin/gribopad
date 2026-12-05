import {createHmac,createHash,timingSafeEqual} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';

const product = {item_id:'moon_glade',title:'Тема «Лунная поляна»',price:3};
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
  const age=Date.now()/1000-Number(p.vk_ts);
  if (!equal(p.sign,signature)||p.vk_app_id!==app||!positive(p.vk_user_id)||
      !positive(p.vk_ts)||age>7200||age< -60) return null;
  return p.vk_user_id;
}
export function openStore({file,app,secret,mode}) {
  if (!positive(app)||!secret||!['test','live'].includes(mode)) throw Error('Set VK_APP_ID, VK_SECRET and VK_PAYMENT_MODE (test or live)');
  const db=new DatabaseSync(file);
  db.exec(`PRAGMA busy_timeout=3000; PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS vk_orders(id INTEGER PRIMARY KEY, app TEXT, mode TEXT, vk_order TEXT,
      recipient TEXT, payer TEXT, sku TEXT, vk_item TEXT, price INTEGER, status TEXT,
      UNIQUE(app,mode,vk_order));
    CREATE UNIQUE INDEX IF NOT EXISTS vk_owned ON vk_orders(app,mode,recipient,sku) WHERE status='chargeable';`);
  const night='data:image/png;base64,'+readFileSync(new URL('./moon.png',import.meta.url)).toString('base64');
  const active=u=>db.prepare("SELECT id FROM vk_orders WHERE app=? AND mode=? AND recipient=? AND sku=? AND status='chargeable'").get(app,mode,u,product.item_id);
  function shop(query,orderId) {
    let user;try{user=owner(query,secret,app);}catch{}
    if (!user) return {status:401,body:{message:'Снова откройте игру из VK.'}};
    const owned=Boolean(active(user));
    const order=positive(orderId)?db.prepare('SELECT status FROM vk_orders WHERE app=? AND mode=? AND recipient=? AND vk_order=?').get(app,mode,user,orderId):null;
    return {status:200,body:{user,mode,product,owned,background:owned?night:null,orderStatus:order?.status??null}};
  }
  function callback(raw) {
    let p;try{p=unique(raw);}catch{return err(11,'Invalid fields');}
    const signed=Object.keys(p).filter(k=>k!=='sig').sort().map(k=>k+'='+p[k]).join('');
    if(!equal(p.sig,createHash('md5').update(signed+secret).digest('hex')))return err(10,'Invalid signature');
    const suffix=mode==='test'?'_test':'';
    if(p.app_id!==app||p.version!=='5.132'||!positive(p.receiver_id)||!positive(p.user_id)||
      p.user_id!==p.receiver_id||!positive(p.order_id))return err(11,'Invalid order');
    if(p.item!==product.item_id)return err(20,'Unknown product');
    let transaction=false;
    try{
      if(p.notification_type==='get_item'+suffix)
        return active(p.receiver_id)?err(21,'Already owned'):{response:{...product,expiration:0}};
      if(p.notification_type!=='order_status_change'+suffix||!['chargeable','refunded'].includes(p.status)||
        !p.item_id||p.item_price!==String(product.price)||Number(p.item_discount??0)!==0)return err(11,'Invalid purchase');
      db.exec('BEGIN IMMEDIATE');transaction=true;
      const old=db.prepare('SELECT * FROM vk_orders WHERE app=? AND mode=? AND vk_order=?').get(app,mode,p.order_id);
      if(old&&(old.recipient!==p.receiver_id||old.payer!==p.user_id||old.vk_item!==p.item_id||old.sku!==p.item)) {
        db.exec('ROLLBACK');return err(11,'Conflicting order');
      }
      if(!old&&p.status==='chargeable'&&active(p.receiver_id)){db.exec('ROLLBACK');return err(21,'Already owned');}
      let id=old?.id;
      if(!old) {
        id=db.prepare('INSERT INTO vk_orders(app,mode,vk_order,recipient,payer,sku,vk_item,price,status) VALUES (?,?,?,?,?,?,?,?,?)')
          .run(app,mode,p.order_id,p.receiver_id,p.user_id,p.item,p.item_id,product.price,p.status).lastInsertRowid;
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
  return {shop,callback,close:()=>db.close()};
}
