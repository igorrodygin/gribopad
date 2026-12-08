import {createServer} from 'node:http';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {openStore} from './store.mjs';
const store=openStore({file:process.env.VK_DB||'gribopad.sqlite',app:process.env.VK_APP_ID,secret:process.env.VK_SECRET,okKey:process.env.OK_APPLICATION_KEY,okSecret:process.env.OK_SECRET,mode:process.env.VK_PAYMENT_MODE});
const html=readFileSync(new URL('../index.html',import.meta.url));
const verbose = process.env.PAYMENT_VERBOSE === '1';
const paymentRoutes = new Set(['/api/shop','/vk/payments','/ok/payments']);
if (verbose) console.log(JSON.stringify({event:'payment.logging.enabled',mode:process.env.VK_PAYMENT_MODE}));

function paymentFields(params) {
  const fields = {};
  for (const key of ['notification_type','order_id','status','version','item','item_price','item_discount','site','app_id','method','transaction_id','amount','product_code']) {
    const value = params.get(key);
    if (value !== null) fields[key] = /^[a-zA-Z0-9_.:-]{1,128}$/.test(value) ? value : '[invalid]';
  }
  fields.hasSignature = params.has('sig');
  return fields;
}

createServer(async(req,res)=>{
  const path = req.url.split('?')[0];
  const trace = verbose && paymentRoutes.has(path);
  const requestId = trace ? randomUUID() : null;
  const log = (event, details) => console.log(JSON.stringify({event,requestId,method:req.method,path,...details}));
  let payload;
  if (trace) log('payment.request', {});
  const reply=(status,data,type='application/json')=>{
    if (trace) {
      let response = data;
      if (path === '/api/shop') {
        const {mode,product,site,paymentsEnabled,owned,orderStatus,message} = data;
        response = {mode,product,site,paymentsEnabled,owned,orderStatus,message};
      }
      log('payment.response', {httpStatus:status,payload,response});
    }
    res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'});
    res.end(type==='application/json'?JSON.stringify(data):data);
  };
  try{
    if(req.method==='GET' && path==='/ok/payments'){
      const query = req.url.slice(path.length + 1);
      if (trace) payload = paymentFields(new URLSearchParams(query));
      const result=store.okPayment(query);
      if(result!==true)res.setHeader('Invocation-error',String(result.error_code));
      return reply(200,result);
    }
    if(req.method==='GET'&&['/','/index.html','/game.html'].includes(path))return reply(200,html,'text/html; charset=utf-8');
    if(req.method!=='POST'||!['/api/shop','/vk/payments'].includes(path))return reply(404,{});
    let bytes=0;const chunks=[];
    for await(const chunk of req){bytes+=chunk.length;if(bytes>32768)return reply(413,{});chunks.push(chunk);}
    const raw=Buffer.concat(chunks).toString('utf8');
    if(path==='/vk/payments'){
      if (trace) payload = paymentFields(new URLSearchParams(raw));
      const result=store.callback(raw);
      if(result.error)console.warn('VK payment notification rejected',result.error.error_code,result.error.error_msg);
      return reply(200,result);
    }
    const data=JSON.parse(raw);
    if (trace) payload = {hasLaunch:typeof data?.launch==='string' && data.launch.length>0,
      orderId:typeof data?.orderId==='string' && /^\d{1,20}$/.test(data.orderId) ? data.orderId : null};
    const result=store.shop(typeof data?.launch==='string'?data.launch:'',data?.orderId);
    reply(result.status,result.body);
  }catch(e){reply(e instanceof SyntaxError?400:503,{});}
}).listen(Number(process.env.PORT||8080),process.env.HOST||'127.0.0.1');
