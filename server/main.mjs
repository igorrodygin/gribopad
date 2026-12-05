import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {openStore} from './store.mjs';
const store=openStore({file:process.env.VK_DB||'gribopad.sqlite',app:process.env.VK_APP_ID,secret:process.env.VK_SECRET,mode:process.env.VK_PAYMENT_MODE});
const html=readFileSync(new URL('../index.html',import.meta.url));
createServer(async(req,res)=>{
  const reply=(status,data,type='application/json')=>{
    res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'});
    res.end(type==='application/json'?JSON.stringify(data):data);
  };
  try{
    const path=req.url.split('?')[0];
    if(req.method==='GET'&&['/','/index.html','/game.html'].includes(path))return reply(200,html,'text/html; charset=utf-8');
    if(req.method!=='POST'||!['/api/shop','/vk/payments'].includes(path))return reply(404,{});
    let bytes=0;const chunks=[];
    for await(const chunk of req){bytes+=chunk.length;if(bytes>32768)return reply(413,{});chunks.push(chunk);}
    const raw=Buffer.concat(chunks).toString('utf8');
    if(path==='/vk/payments')return reply(200,store.callback(raw));
    const data=JSON.parse(raw);
    const result=store.shop(typeof data?.launch==='string'?data.launch:'',data?.orderId);
    reply(result.status,result.body);
  }catch(e){reply(e instanceof SyntaxError?400:503,{});}
}).listen(Number(process.env.PORT||8080),process.env.HOST||'127.0.0.1');
