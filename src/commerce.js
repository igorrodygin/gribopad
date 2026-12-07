function interstitials(bridge, initialized, local, now = Date.now) {
  const key = 'gribopad_ad_end';
  const check = 'VKWebAppCheckNativeAds', show = 'VKWebAppShowNativeAds';
  let busy = false, last = -Infinity;
  function stamp() {
    last=now();
    try {local?.setItem(key,String(last));}catch{}
  }
  return async function betweenRounds(visible = () => true) {
    if (busy) return false;
    busy=true;
    try {
      try {const value=local?.getItem(key); if(value) last=Math.max(last, Number(value)||0);}catch{}
      if (now()-last<60000 || !visible() || !await initialized) return false;
      for (const method of [check,show]) {
        if (!await deadline(bridge.supportsAsync(method),1200)) return false;
      }
      const params={ad_format:'interstitial'};
      if (!(await deadline(bridge.send(check,params),1500))?.result || !visible()) return false;
      stamp();
      try {return (await deadline(bridge.send(show,params),120000))?.result===true;}
      finally {stamp();}
    } catch {return false;} finally {busy=false;}
  };
}

// Only the authenticated shop response can supply a purchased background.
function themeShop({bridge, initialized, load, local, canPay, onChange, repeatable=false, wait=ms=>new Promise(r=>setTimeout(r,ms))}) {
  let state={stage:'loading',owned:false}, identity='',pending='',busy=false;
  let beforePurchase=null;
  const publish = patch => {state={...state,...patch};onChange(state);};
  function setPending(id) {
    pending=id;
    if(repeatable){
      beforePurchase=id ? state.bouquetCount : null;
      try{
        if(id)local?.setItem(identity+'_before',String(beforePurchase));
        else local?.removeItem(identity+'_before');
      }catch{}
    }
    try {if(id)local?.setItem(identity,id);else local?.removeItem(identity);}catch{}
  }
  async function read() {
    const data=await load(pending);
    const key=(repeatable?'gribopad_bouquet_order_':'gribopad_theme_order_')+data.mode+'_'+data.user;
    if(identity!==key){
      identity=key;pending='';
      try {pending=local?.getItem(key)||'';}catch{}
      if(pending){
        if(repeatable){
          beforePurchase=null;
          try{
            const saved=local?.getItem(key+'_before');
            if(saved!=null && /^\d+$/.test(saved))beforePurchase=Number(saved);
          }catch{}
        }
        return read();
      }
    }
    if(repeatable){
      if (pending && (data.site==='OK' || pending==='unknown') && beforePurchase!==null && data.bouquetCount>beforePurchase) setPending('');
      if (data.orderSku===data.bouquet.item_id && ['chargeable','refunded'].includes(data.orderStatus)) setPending('');
    }else if(data.owned || data.orderStatus==='refunded')setPending('');
    const stage=!repeatable && data.owned?'owned':pending?'pending':data.paymentsEnabled!==false && canPay() && await deadline(bridge.supportsAsync('VKWebAppShowOrderBox'),2000)?'available':'unsupported';
    publish({...data,stage});
  }
  async function refresh(manualCheck = false) {
    if(busy)return;
    busy=true;
    try {
      if(!await initialized)throw Error();await read();
      // A form timeout may leave no order ID. A fresh server check permits
      // another explicit attempt; the database allows only one active purchase.
      if(manualCheck && pending==='unknown' && (repeatable || !state.owned)){
        setPending('');await read();
      }
    }
    catch {publish({stage:pending?'pending':'offline'});}
    finally {busy=false;}
  }
  async function purchase() {
    if(busy || state.stage!=='available' || pending)return;
    busy=true;
    try {
      // Recheck ownership before opening another payment window.
      await read();
      if(state.stage!=='available')return;
      publish({stage:'paying'});
      let result;
      try {
        result=await deadline(bridge.send('VKWebAppShowOrderBox',{type:'item',item:(repeatable ? state.bouquet : state.product).item_id}),120000);
      }catch(e){
        if(e?.message==='timeout'){setPending('unknown');publish({stage:'pending'});return;}
        try{await read();}catch{publish({stage:'offline'});}
        if(state.stage==='available')publish({message:'Покупка не подтверждена.'});
        return;
      }
      if(result?.success!==true){
        await read();if(state.stage==='available')publish({message:'Покупка не подтверждена.'});return;
      }
      setPending(String(result.order_id||'unknown'));publish({stage:'pending',message:''});
      for(const delay of [0,600,1500,3000]){
        if(delay)await wait(delay);
        try{await read();}catch{}
        if(!pending)break;
      }
    }catch{publish({stage:pending?'pending':'offline'});}
    finally{busy=false;}
  }
  return {refresh,purchase,state:()=>state};
}
