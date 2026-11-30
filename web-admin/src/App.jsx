import {MainSub,MainSubArea,InlinePanel,rowProps} from './MainSub.jsx';
import React,{useState,useEffect,useRef} from 'react';
import ProductPromotions from './Promotions.jsx';
import CourtBrowser from './CourtBrowser.jsx';
import TimeSlotFilters from './TimeSlotFilters.jsx';
import RevenueInvoices from './RevenueInvoices.jsx';
import Accounts from './Accounts.jsx';
import CounterReceipt from './CounterReceipt.jsx';
import PosDrafts from './PosDrafts.jsx';
import Statistics from './Statistics.jsx';
import RevenueBreakdown from './RevenueBreakdown.jsx';
import PeriodFilter,{inPeriod} from './PeriodFilter.jsx';
const money=n=>new Intl.NumberFormat('vi-VN',{style:'currency',currency:'VND'}).format(n||0);
const labels={STANDARD_MAT:'Thảm tiêu chuẩn',WOODEN_FLOOR:'Sàn gỗ',AVAILABLE:'Hoạt động',MAINTENANCE:'Bảo trì',CLOSED:'Đóng cửa',GOODS:'Hàng hóa',SERVICE:'Dịch vụ'};
const masterTabs=[['courts','Sân cầu'],['time-slots','Khung giờ & giá'],['categories','Danh mục'],['products','Hàng hóa & dịch vụ'],['product-promotions','Khuyến mãi']];
const dataNavTabs=[['accounts','Tài khoản'],...masterTabs];
const opTabs=[['invoices','Hóa đơn'],['pos','Bán tại quầy'],['checkout','Trả sân'],['inventory','Nhập kho'],['statistics','Thống kê'],['revenue-breakdown','Doanh thu']];
const allTabs=[...dataNavTabs,...opTabs];
const initial={courts:{branchId:'',branchName:'',courtCount:1,courtNumber:'',name:'',type:'STANDARD_MAT',status:'AVAILABLE',basePrice:100000,district:'',newDistrict:'',address:''},'time-slots':{startTime:'06:00',endTime:'07:00',priceMultiplier:1},categories:{categoryName:''},products:{categoryId:'',name:'',type:'GOODS',unit:'cái',price:0,stockQuantity:0}};
function validPosPhone(value){const text=value.trim(),digits=text.replace(/[^0-9]/g,'');return /^[+0-9][0-9 .-]{7,19}$/.test(text)&&/^[0-9]{8,15}$/.test(digits)&&!/^0+$/.test(digits)}
function defaultMultiplier(start,end){return start>='17:00'&&end<='21:00'?1.5:1;}

export default function App(){
 const [session,setSession]=useState(()=>{try{return JSON.parse(sessionStorage.getItem('bcm-session'))}catch{return null}});
 const isAdmin=!!session?.user?.roles?.includes('ADMIN');
 const isStaff=!!session?.user?.roles?.includes('STAFF');
 const canOpenTab=key=>isAdmin||(isStaff&&['pos','checkout','invoices','product-promotions'].includes(key));
 const [tab,setTab]=useState(()=>{const requested=new URLSearchParams(window.location.search).get('tab')||window.location.pathname.split('/')[1];return allTabs.some(([k])=>k===requested)&&(isAdmin||(isStaff&&['pos','checkout','invoices','product-promotions'].includes(requested)))?requested:(isAdmin?'accounts':'pos')}),[data,setData]=useState({courts:[],'time-slots':[],categories:[],products:[],'product-promotions':[]});
 useEffect(()=>{if(!session)return;if(!isAdmin&&!canOpenTab(tab)){setTab('pos');return}window.history.replaceState(null,'','/?tab='+tab)},[session,isAdmin,tab]);
 useEffect(()=>{const navigate=()=>{const requested=new URLSearchParams(location.search).get('tab')||location.pathname.split('/')[1];setTab(allTabs.some(([key])=>key===requested)&&canOpenTab(requested)?requested:(isAdmin?'accounts':'pos'))};window.addEventListener('popstate',navigate);return()=>window.removeEventListener('popstate',navigate)},[isAdmin,isStaff]);
 const [busy,setBusy]=useState(false),[saving,setSaving]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[query,setQuery]=useState(''),[filter,setFilter]=useState('');
 const [modal,setModal]=useState(null),[form,setForm]=useState({}),[fieldErrors,setFieldErrors]=useState({}),[deleteTarget,setDeleteTarget]=useState(null);
 const [credentials,setCredentials]=useState({email:'',password:''}),[quoteCourt,setQuoteCourt]=useState('');
 const [priceBranches,setPriceBranches]=useState([]);
 const [branchCount,setBranchCount]=useState(0),[slotPrices,setSlotPrices]=useState({}),[priceError,setPriceError]=useState('');

 // POS state
 const [posCart,setPosCart]=useState([]);
 const [posQuote,setPosQuote]=useState(null),[posQuoteBusy,setPosQuoteBusy]=useState(false),[posQuoteError,setPosQuoteError]=useState('');
 const [posSearch,setPosSearch]=useState('');
 const [posPhone,setPosPhone]=useState('');
 const [posBuyers,setPosBuyers]=useState([]),[posBuyerId,setPosBuyerId]=useState(''),[posBuyerBusy,setPosBuyerBusy]=useState(false),[posBuyerError,setPosBuyerError]=useState(''),[posBuyerLookup,setPosBuyerLookup]=useState(0);
 const [posQuoteVersion,setPosQuoteVersion]=useState(0);
 const [posHistory,setPosHistory]=useState([]);
 const [draftRefresh,setDraftRefresh]=useState(0);
 const [posMode,setPosMode]=useState('booking');
 const [posPaymentMethod,setPosPaymentMethod]=useState('CASH');
 const [posConfirmed,setPosConfirmed]=useState(false);
 const posAttempt=useRef(null);
 const [checkoutConfirmed,setCheckoutConfirmed]=useState(false);
 const [posPromotionCode,setPosPromotionCode]=useState('');
 const [posBookingPreview,setPosBookingPreview]=useState(null);

 // Checkout state
 const [openedInvoice,setOpenedInvoice]=useState(null);
 const [invoiceCustomer,setInvoiceCustomer]=useState(null);
 const [checkoutBookingId,setCheckoutBookingId]=useState('');
 const [posBookingId,setPosBookingId]=useState('');
 const [checkoutPaymentMethod,setCheckoutPaymentMethod]=useState('CASH');
 const [checkoutSlip,setCheckoutSlip]=useState(null);
 const [checkoutOpen,setCheckoutOpen]=useState(false);
 const checkoutHandoff=useRef(null);
 const checkoutPreview=useRef(null);
 const checkoutSavedSale=useRef(false);
 const [pendingBooking,setPendingBooking]=useState(null);
 const [receiptBooking,setReceiptBooking]=useState(null);
  const [activeBookings,setActiveBookings]=useState([]);
  const [activeBusy,setActiveBusy]=useState(false);
 const [activeLoaded,setActiveLoaded]=useState(false);
  const [activeError,setActiveError]=useState('');

 useEffect(()=>{setPosConfirmed(false);posAttempt.current=null;},[posCart,posMode,posBookingId,posPromotionCode,posPaymentMethod,posQuote?.totalAmount,posPhone,posBuyerId]);
 useEffect(()=>{setCheckoutConfirmed(false);},[checkoutSlip?.bookingId,checkoutSlip?.amountDue,checkoutPaymentMethod]);

 // Inventory state
 const [importOrders,setImportOrders]=useState([]);
 const [inventoryPeriod,setInventoryPeriod]=useState('ALL'),[inventoryMonth,setInventoryMonth]=useState('');
 const [inventoryRange,setInventoryRange]=useState({});
 const visibleImportOrders=importOrders.filter(o=>inPeriod(o.importDate,inventoryPeriod,inventoryMonth,undefined,inventoryRange));
 const [suppliers,setSuppliers]=useState([]);
 const [importModalOpen,setImportModalOpen]=useState(false);
 const [importForm,setImportForm]=useState({supplierName:'',productName:'',quantity:'',totalAmount:''});
 const [selectedImport,setSelectedImport]=useState(null);
 const [priceApprovalTarget,setPriceApprovalTarget]=useState(null),[approvalPrice,setApprovalPrice]=useState('');

 function isImportProduct(product){return product.priceApprovalManaged||data.categories.some(c=>c.id===product.categoryId&&c.categoryName.trim().toLocaleLowerCase('vi')==='hàng nhập kho');}
 async function approveProductPrice(e){
  e.preventDefault();setSaving(true);setError('');
  try{await api('/admin/products/'+priceApprovalTarget.id+'/approve-price','POST',{price:approvalPrice,version:priceApprovalTarget.version});setPriceApprovalTarget(null);setNotice('Đã duyệt giá niêm yết. Sản phẩm được phép bán tại quầy.');await load();}
  catch(e){setError(e.message);}finally{setSaving(false);}
 }

 function logout(){setReceiptBooking(null);sessionStorage.removeItem('bcm-session');setSession(null);setData({courts:[],'time-slots':[],categories:[],products:[],'product-promotions':[]});setModal(null);setDeleteTarget(null);}
 async function api(path,method='GET',body,token=session?.accessToken){
  const res=await fetch('/api'+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{})});
  let json;try{json=await res.json()}catch{throw new Error('Không thể đọc phản hồi máy chủ. Kiểm tra backend.');}
  if(!res.ok||!json.success){if(res.status===401){logout();}const e=new Error(json.message||'Không thực hiện được thao tác');e.fields=json.data;e.status=res.status;throw e;}return json.data;
 }

 async function load(){
  setBusy(true);setError('');
  try{
   if(!session?.user?.roles?.includes('ADMIN')){const [products,promotions]=await Promise.all([api('/pos/products'),api('/pos/product-promotions')]);setData({courts:[],'time-slots':[],categories:[],products,'product-promotions':promotions});return;}
   const [values,branches]=await Promise.all([Promise.all(masterTabs.map(([key])=>api('/admin/'+key))),api('/public/branches')]);
   setPriceBranches(branches);
   setBranchCount(new Set([...branches.map(b=>b.id),...values[0].map(c=>c.branchId).filter(Boolean)]).size);
   setData(Object.fromEntries(masterTabs.map(([key],i)=>[key,values[i]])));
  }catch(e){setError(e.message)}finally{setBusy(false)}
 }

 async function loadOperationalData(){
  try{
   if(tab==='inventory'){
    const [orders,supps]=await Promise.all([api('/import-orders'),api('/suppliers')]);
    setImportOrders(orders||[]);setSuppliers(supps||[]);
   }else if(tab==='checkout'){
        setActiveBusy(true);
         setActiveLoaded(false);
        setActiveError('');
        try{
          const data=await api('/checkout/active-bookings');
          setActiveBookings(data||[]);
           setActiveLoaded(true);
        }catch(e){setActiveError(e.message);}
        finally{setActiveBusy(false);}
   }
  }catch(err){if(tab==='inventory')setError(err.message);else console.error(err);}
 }

 useEffect(()=>{if(session)load()},[session]);
 useEffect(()=>{
  setQuery('');setFilter('');setNotice('');
  if(session)loadOperationalData();
 },[tab]);

 useEffect(()=>{
  let active=true;setSlotPrices({});setPriceError('');
  if(tab!=='time-slots'||!quoteCourt)return;
  Promise.all(data['time-slots'].map(async slot=>[slot.id,await api('/public/price-quote?courtId='+quoteCourt+'&timeSlotId='+slot.id)]))
   .then(entries=>{if(active)setSlotPrices(Object.fromEntries(entries))}).catch(e=>{if(active)setPriceError(e.message)});
  return()=>{active=false};
 },[tab,quoteCourt,data]);
 async function login(e){e.preventDefault();setSaving(true);setError('');try{const s=await api('/auth/login','POST',credentials,null);if(!s.user?.roles?.some(r=>['ADMIN','STAFF'].includes(r)))throw new Error('Tài khoản cần quyền ADMIN hoặc STAFF.');setTab(s.user.roles.includes('ADMIN')?'accounts':'pos');sessionStorage.setItem('bcm-session',JSON.stringify(s));setSession(s);setCredentials({email:'',password:''})}catch(e){const msg=e.message;if(!msg||/authentication failed/i.test(msg)){setError('Email hoặc mật khẩu không đúng.');}else{setError(msg);}}finally{setSaving(false)}}
 function open(item=null){setModal({id:item?.id||null});setForm(item?{...item,...(tab==='courts'?{courtNumber:item.branchCourtNumber??'',branchId:item.branchId??''}:{})}:{...initial[tab],...(tab==='products'?{categoryId:data.categories[0]?.id||''}:{})});setFieldErrors({});setError('');}
 function change(key,value){setForm(old=>{
  const next={...old,[key]:value};
  if(tab==='courts'){
   if(key==='district'){next.branchId=value==='__new_district__'?'__new__':'';next.newDistrict='';next.branchName='';next.courtNumber='';next.address='';next.name='';}
   if(key==='branchId'){
    const branch=priceBranches.find(b=>b.id===value);
    next.district=branch?.district||old.district;next.address=branch?.address||'';next.branchName='';
    if(modal.id&&branch){
     const used=new Set(data.courts.filter(c=>c.branchId===branch.id&&c.id!==modal.id).map(c=>c.branchCourtNumber));
     let number=1;while(used.has(number))number++;
     next.courtNumber=number;next.name=`${branch.name} · Sân ${String(number).padStart(2,'0')}`;
    }
   }
  }
  if(tab==='products'&&key==='type'&&value==='SERVICE')next.stockQuantity=0;
  if(tab==='time-slots'&&(key==='startTime'||key==='endTime'))next.priceMultiplier=defaultMultiplier(next.startTime.slice(0,5),next.endTime.slice(0,5));
  return next;
 });}
 async function save(e){e.preventDefault();setSaving(true);setFieldErrors({});setError('');try{
  let payload={...form},path='/admin/'+tab+(modal.id?'/'+modal.id:'');
  if(tab==='courts'&&!payload.branchId)throw new Error('Vui lòng chọn chi nhánh cho sân.');
  if(tab==='courts'&&!modal.id){
   const {branchId,branchName,district,address,courtCount,type,status,basePrice}=form;
   payload={branchId:branchId==='__new__'?null:branchId,branchName,district:district==='__new_district__'?form.newDistrict:district,address,courtCount:Number(courtCount),type,status,basePrice:Number(basePrice)};
   path='/admin/courts/batch';
  }
  for(const key of ['courtNumber','basePrice','priceMultiplier','price','stockQuantity'])if(key in payload)payload[key]=Number(payload[key]);
  await api(path,modal.id?'PUT':'POST',payload);setModal(null);setNotice(tab==='courts'&&!modal.id?`Đã tạo ${payload.courtCount} sân thành công.`:'Đã lưu dữ liệu thành công.');await load();
 }catch(e){setError(e.message);if(e.fields&&typeof e.fields==='object')setFieldErrors(e.fields)}finally{setSaving(false)}}
 async function remove(){setSaving(true);setError('');try{await api('/admin/'+tab+'/'+deleteTarget.id,'DELETE');setDeleteTarget(null);setNotice('Đã xóa dữ liệu thành công.');await load()}catch(e){setError(e.message)}finally{setSaving(false)}}

useEffect(()=>{
 let active=true;
 if(!session||tab!=='pos'||!posCart.length){setPosQuote(null);setPosQuoteBusy(false);setPosQuoteError('');return;}
 setPosQuote(null);setPosBookingPreview(null);setPosQuoteBusy(true);setPosQuoteError('');
 const timer=setTimeout(async()=>{try{
  const bookingId=posMode==='booking'?posBookingId.trim():null;
  if(posMode==='walk-in'&&(!validPosPhone(posPhone)||posBuyerBusy||posBuyerError||(posBuyers.length>1&&!posBuyerId)))throw new Error('Tra cứu và chọn khách hàng trước khi tính ưu đãi.');
  if(posMode==='booking'&&!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(bookingId))throw new Error('Vui lòng nhập mã đơn đặt sân (UUID) hợp lệ.');
  const [quote,preview]=await Promise.all([api('/pos/quote','POST',{bookingId,customerId:bookingId?null:posBuyerId||null,customerPhone:bookingId?null:posPhone.trim(),promotionCode:posPromotionCode.trim()||null,paymentMethod:posMode==='booking'?null:posPaymentMethod,items:posCart.map(i=>({productId:i.id,quantity:i.quantity}))}),bookingId?api('/checkout/'+bookingId):Promise.resolve(null)]);
  if(active){setPosQuote(quote);setPosBookingPreview(preview);}
 }catch(e){if(active)setPosQuoteError(e.message)}finally{if(active)setPosQuoteBusy(false)}},150);
 return ()=>{active=false;clearTimeout(timer)};
},[session,tab,posCart,posMode,posBookingId,posPromotionCode,posPaymentMethod,posQuoteVersion,posPhone,posBuyerId,posBuyerBusy,posBuyerError,posBuyers]);
 useEffect(()=>{
  let active=true;setPosBuyers([]);setPosBuyerId('');setPosBuyerError('');
  if(!session||tab!=='pos'||posMode!=='walk-in'||!validPosPhone(posPhone)){setPosBuyerBusy(false);return;}
  setPosBuyerBusy(true);
  const timer=setTimeout(()=>api('/pos/customers?phone='+encodeURIComponent(posPhone.trim())).then(rows=>{
   if(active){setPosBuyers(rows);if(rows.length===1)setPosBuyerId(rows[0].id);}
  }).catch(e=>{if(active)setPosBuyerError(e.message)}).finally(()=>{if(active)setPosBuyerBusy(false)}),200);
  return()=>{active=false;clearTimeout(timer)};
 },[session,tab,posMode,posPhone,posBuyerLookup]);
 // POS handlers
 function addToCart(p){
  setPosCart(old=>{
   const ex=old.find(x=>x.id===p.id);
   if(ex)return old.map(x=>x.id===p.id?{...x,quantity:x.quantity+1}:x);
   return [...old,{id:p.id,name:p.name,unit:p.unit,price:p.price,quantity:1,stockQuantity:p.stockQuantity}];
  });
 }
 function updateCartQuantity(id,delta){
  setPosCart(old=>old.map(x=>x.id===id?{...x,quantity:Math.max(1,x.quantity+delta)}:x));
 }
 function removeFromCart(id){
  setPosCart(old=>old.filter(x=>x.id!==id));
 }
 async function handlePosSale(){
  if(!posCart.length)return;
  setSaving(true);setError('');
  try{
   const bookingId=posMode==='booking'?posBookingId.trim():null;
   if(!bookingId&&!validPosPhone(posPhone))throw new Error('Nhập số điện thoại khách hàng hợp lệ.');
   if(posMode==='booking'&&(!bookingId||!posBookingPreview))throw new Error('Vui lòng kiểm tra mã đơn đặt sân trước khi thêm hàng.');
   const payload={
    customerId:bookingId?null:posBuyerId||null,customerPhone:bookingId?null:posPhone.trim(),
    bookingId,
    promotionCode:posPromotionCode.trim()||null,
    paymentMethod:posMode==='booking'?null:posPaymentMethod,
    courtFee:0,
    items:posCart.map(i=>({productId:i.id,quantity:i.quantity}))
   };
   if(!bookingId&&(posBuyerBusy||posBuyerError||(posBuyers.length>1&&!posBuyerId)))throw new Error('Tra cứu và chọn khách hàng trước khi thanh toán.');
   if(!bookingId&&!posConfirmed)throw new Error('Vui lòng xác nhận đã nhận tiền.');
   if(!posAttempt.current)posAttempt.current={...payload,idempotencyKey:crypto.randomUUID(),paymentConfirmed:posConfirmed,expectedTotal:posQuote.totalAmount};
   const inv=await api('/pos/sales','POST',posAttempt.current);
   if(!bookingId&&session.user?.roles?.includes('ADMIN')){setInvoiceCustomer(null);setOpenedInvoice(inv.id);setTab('invoices');}
   const totalAmt=inv.total_amount??inv.totalAmount;
   const discountAmt=inv.discountAmount??inv.discount_amount??0;
   setPosHistory(h=>[{id:inv.id||`#HD-${Date.now().toString().slice(-4)}`,time:new Date().toLocaleTimeString('vi-VN'),total:totalAmt,discount:discountAmt,status:inv.status,items:[...posCart]},...h]);
   setDraftRefresh(v=>v+1);
   setPosCart([]);posAttempt.current=null;setPosConfirmed(false);if(!bookingId)setPosPhone('');
   setPosPromotionCode('');
   setNotice(bookingId?'Đã thêm hàng vào đơn đặt sân. Xem bill gộp và xác nhận phần tiền còn phải thu.':'Bán hàng thành công! Hóa đơn chỉ gồm hàng hóa, không kèm tiền sân.');
   await load();
   if(bookingId){
    checkoutHandoff.current=bookingId;
    setTab('checkout');
   }
  }catch(e){setError(e.message);if(e.message.includes('tra cứu lại')){posAttempt.current=null;setPosBuyerLookup(v=>v+1);}if(e.message.includes('Báo giá')){posAttempt.current=null;setPosConfirmed(false);setPosQuoteVersion(v=>v+1);}}finally{setSaving(false);}
 }

 // Checkout handlers
 function closeCheckout(){
  if(checkoutPreview.current){
   checkoutPreview.current=null;
   setSaving(false);
  }
  setCheckoutOpen(false);
 }

 async function createCheckoutSlip(id=checkoutBookingId, savedSale=false){
  const request=Symbol();
  checkoutPreview.current=request;
  checkoutSavedSale.current=savedSale;
  setCheckoutBookingId(id);setCheckoutOpen(true);setCheckoutSlip(null);setCheckoutConfirmed(false);setCheckoutPaymentMethod('CASH');setError('');setSaving(true);
  try{
   const v=await api('/checkout/'+id);
   if(checkoutPreview.current===request){
    setCheckoutSlip({...v,id:'Xem trước',bookingId:v.bookingId||id,courtFee:v.court_fee,productFee:v.product_fee,totalAmount:v.total_amount,status:'DRAFT'});
   }
  }catch(e){
   if(checkoutPreview.current===request){
    setError(savedSale?'Đã lưu hàng vào đơn. Không tải được bill. '+e.message:e.message);
   }
  }finally{
   if(checkoutPreview.current===request){
    checkoutPreview.current=null;
    setSaving(false);
   }
  }
 }
 async function confirmCheckout(){
  if(!checkoutSlip||checkoutSlip.status==='PAID')return;
  setSaving(true);setError('');
  try{
   const res=await api('/checkout/'+checkoutSlip.bookingId,'POST',{paymentMethod:checkoutDue>0?checkoutPaymentMethod:null,paymentConfirmed:checkoutConfirmed,expectedAmountDue:checkoutDue});
   const paidSlip={...checkoutSlip,...res,status:'PAID',paymentMethod:res.paymentMethod,invoiceId:res.invoiceId,totalAmount:res.total_amount??res.totalAmount??checkoutSlip.totalAmount};
   setCheckoutSlip(paidSlip);
   setCheckoutOpen(false);
   setActiveBookings(rows=>rows.filter(b=>b.bookingId!==checkoutSlip.bookingId));
   setNotice('Kết toán thành công! Hóa đơn '+res.invoiceId+' gồm tiền sân và hàng tại quầy đã ghi nhận vào Doanh thu.');
   if(session.user?.roles?.includes('ADMIN')){setInvoiceCustomer(null);setOpenedInvoice(res.invoiceId);setTab('invoices');}
  }catch(e){
   setError(e.message);
   if(e.status===409){
    const bookingId=checkoutSlip.bookingId;
    setCheckoutConfirmed(false);setCheckoutSlip(null);
    try{
     const v=await api('/checkout/'+bookingId);
     setCheckoutSlip({...v,id:'Xem trước',bookingId:v.bookingId||bookingId,courtFee:v.court_fee,productFee:v.product_fee,totalAmount:v.total_amount,status:'DRAFT'});
     setError('Bill đã thay đổi. Đã tải lại số tiền mới; vui lòng kiểm tra và xác nhận lại trước khi thu tiền.');
    }catch(refreshError){setError('Không tải lại được bill. '+refreshError.message);}
   }
  }finally{setSaving(false);}
 }

 // Inventory handlers
 async function openImportDetail(order){
  setSelectedImport(order);setError('');setSaving(true);
  try{setSelectedImport(await api('/import-orders/'+order.id));}
  catch(e){setError(e.message);}finally{setSaving(false);}
 }
 async function handleCreateImportOrder(e){
  e.preventDefault();
  setSaving(true);setError('');
  try{
   if(!importForm.supplierName.trim()||!importForm.productName.trim())throw new Error('Vui lòng nhập nhà cung cấp và loại sản phẩm.');
   const payload={supplierName:importForm.supplierName.trim(),productName:importForm.productName.trim(),quantity:Number(importForm.quantity),totalAmount:importForm.totalAmount};
   await api('/import-orders/manual','POST',payload);
   setImportModalOpen(false);
   setNotice('Lập phiếu nhập thành công.');
   await load();
   await loadOperationalData();
  }catch(e){setError(e.message);}finally{setSaving(false);}
 }
 async function handleApproveImportOrder(orderId){
  setSaving(true);setError('');
  try{
   const approved=await api('/import-orders/'+orderId+'/approve','POST');
   setSelectedImport(approved);
   setNotice('Duyệt phiếu nhập thành công! Tồn kho đã được cập nhật.');
   await loadOperationalData();
   await load();
  }catch(e){setError(e.message);}finally{setSaving(false);}
 }

 useEffect(()=>{
  setModal(null);setSelectedImport(null);setImportModalOpen(false);closeCheckout();setPendingBooking(null);setPriceApprovalTarget(null);
  const bookingId=checkoutHandoff.current;
  checkoutHandoff.current=null;
  if(tab==='checkout'&&bookingId)void createCheckoutSlip(bookingId,true);
 },[tab]);
 const rows=data[tab]?data[tab].filter(x=>{const text=[x.name,x.categoryName,x.courtNumber,x.startTime,x.endTime,labels[x.type],labels[x.status]].join(' ').toLocaleLowerCase('vi');if(tab==='time-slots')return true;return text.includes(query.toLocaleLowerCase('vi'))&&(!filter||(tab==='products'?x.categoryId===filter:x.status===filter))}):[];
 const title=allTabs.find(([k])=>k===tab)?.[1]||'';
 const checkoutPaidCourt=Number(checkoutSlip?.paidCourtAmount||0);
 const checkoutDue=Math.max(0,Number(checkoutSlip?.totalAmount||0)-checkoutPaidCourt);
 const filteredBookings=activeBookings.filter(b=>[b.bookingId,b.shortId,b.courtDetails,b.customerName,b.customerPhone].join(' ').toLocaleLowerCase('vi').includes(query.trim().toLocaleLowerCase('vi')));
 const courtAssignmentLocked=!!modal?.id&&!!data.courts.find(c=>c.id===modal.id)?.branchId;
 const courtBatchStart=Math.max(0,...data.courts.filter(c=>c.branchId===form.branchId).map(c=>c.branchCourtNumber??0))+1;
 function field(key,label,type='text',extra={}){return <label className="field" key={key}>{label}<input aria-label={label} name={key} type={type} value={form[key]??''} onChange={e=>change(key,e.target.value)} required {...extra}/>{fieldErrors[key]&&<small className="invalid">{fieldErrors[key]}</small>}</label>}
 function select(key,label,options,extra={}){return <label className="field" key={key}>{label}<select aria-label={label} name={key} value={form[key]??''} onChange={e=>change(key,e.target.value)} required {...extra}>{options.map(([v,l,disabled])=><option key={v} value={v} disabled={!!disabled}>{l}</option>)}</select>{fieldErrors[key]&&<small className="invalid">{fieldErrors[key]}</small>}</label>}

 if(!session||(!isAdmin&&!isStaff))return <div className="login-layout"><section className="login-story"><div className="brand">BCM<span>COURT MANAGEMENT</span></div><div><span className="eyebrow">KHÔNG GIAN QUẢN TRỊ</span><h1>Mọi sân chơi.<br/>Một nơi quản lý.</h1><p>Quản lý sân, khung giờ và danh mục hàng hóa<br/>để vận hành câu lạc bộ mỗi ngày.</p><div className="court-illustration"><i/><b/></div></div><small>BADMINTON COURT MANAGEMENT</small></section><section className="login-panel"><form onSubmit={login}><span className="eyebrow">CHÀO MỪNG TRỞ LẠI</span><h2>Đăng nhập quản trị</h2><p className="muted">Sử dụng tài khoản Admin hoặc Nhân viên của bạn.</p><label className="field">Email<input type="email" required autoComplete="username" value={credentials.email} onChange={e=>setCredentials({...credentials,email:e.target.value})}/></label><label className="field">Mật khẩu<input type="password" required autoComplete="current-password" value={credentials.password} onChange={e=>setCredentials({...credentials,password:e.target.value})}/></label>{error&&<div role="alert" className="alert error">{error}</div>}

<button className="primary wide" disabled={saving}>{saving?'Đang đăng nhập…':'Đăng nhập →'}</button></form></section></div>;

 return <MainSub navigationKey={tab}><div className="app-shell"><aside className="sidebar"><div className="brand">BCM<span>COURT MANAGEMENT</span></div><span className="nav-caption">QUẢN LÝ DỮ LIỆU</span><nav>{dataNavTabs.map(([key,label])=><button key={key} className={tab===key?'nav active':'nav'} disabled={!canOpenTab(key)} title={!canOpenTab(key)?'Chức năng chỉ dành cho Quản lý':undefined} style={!canOpenTab(key)?{color:'#9ca3af',opacity:0.65,cursor:'not-allowed'}:undefined} onClick={()=>{if(canOpenTab(key))setTab(key)}}>{label}</button>)}</nav><span className="tab-section-label">VẬN HÀNH & POS</span><nav>{opTabs.map(([key,label])=><button key={key} className={tab===key?'nav active':'nav'} disabled={!canOpenTab(key)} title={!canOpenTab(key)?'Chức năng chỉ dành cho Quản lý':undefined} style={!canOpenTab(key)?{color:'#9ca3af',opacity:0.65,cursor:'not-allowed'}:undefined} onClick={()=>{if(canOpenTab(key))setTab(key)}}>{label}</button>)}</nav><div className="sidebar-bottom"><div className="avatar">A</div><div><strong>{session.user?.fullName||'Quản trị viên'}</strong><small>{session.user?.roles?.includes('ADMIN')?'Quản lý':'Thu ngân'}</small></div><button aria-label="Đăng xuất" title="Đăng xuất" onClick={logout}>↗</button></div></aside><main><header className="topbar"><span>{tab==='accounts'?'Quản lý dữ liệu':'Vận hành'} / <strong>{title}</strong></span><span className="live"><i/> Web Admin</span><button className="mobile-logout secondary" onClick={logout}>Đăng xuất</button></header><div className="workspace">

 {error&&!modal&&!deleteTarget&&<div role="alert" className="alert error">{error} <button onClick={load}>Thử lại</button></div>}

{notice&&<div role="status" className="alert success">{notice}</div>}



 {tab==='product-promotions'&&<ProductPromotions promotions={data['product-promotions']||[]} products={data.products} api={api} onChanged={load} canManage={session.user?.roles?.includes('ADMIN')}/>}
 {/* MASTER DATA TABS */}
 {['courts','time-slots','categories','products'].includes(tab)&&<>
 <div className="page-heading"><div><span className="eyebrow">MASTER DATA</span><h1>{title}</h1></div><button className="primary" onClick={()=>open()} disabled={busy||(tab==='products'&&!data.categories.length)}>＋ {tab==='courts'?'Thêm sân':tab==='time-slots'?'Thêm khung giờ':tab==='categories'?'Thêm danh mục':'Thêm sản phẩm'}</button></div>
 <div className={'stats'+(tab==='time-slots'?' three-stats':'')}><div><span>Tổng số sân</span><strong>{data.courts.length.toString().padStart(2,'0')}</strong><small>Trong hệ thống</small></div><div><span>Sân hoạt động</span><strong>{data.courts.filter(c=>c.status==='AVAILABLE').length.toString().padStart(2,'0')}</strong><small className="green">Sẵn sàng phục vụ</small></div><div><span>Khung giờ</span><strong>{data['time-slots'].length.toString().padStart(2,'0')}</strong><small>Cấu hình trong ngày</small></div>{!['courts','time-slots'].includes(tab)&&<div><span>Hàng hóa & dịch vụ</span><strong>{data.products.length.toString().padStart(2,'0')}</strong><small>{data.categories.length} danh mục</small></div>}{tab==='courts'&&<div><span>Chi nhánh</span><strong>{branchCount.toString().padStart(2,'0')}</strong><small>Trong hệ thống</small></div>}</div>
 {tab==='courts'?<CourtBrowser onEditingHidden={()=>setModal(null)} editingId={modal?.id} courts={data.courts} api={api} onEdit={open} onDelete={item=>{setError('');setDeleteTarget(item)}} busy={busy} onRefresh={load}/>:<>
  <div className="toolbar">{tab!=='time-slots'&&<label className="search"><span>⌕</span><input aria-label="Tìm kiếm" placeholder="Tìm kiếm…" value={query} onChange={e=>setQuery(e.target.value)}/></label>}{tab==='courts'&&<select aria-label="Lọc trạng thái" value={filter} onChange={e=>setFilter(e.target.value)}><option value="">Tất cả trạng thái</option>{['AVAILABLE','MAINTENANCE'].map(v=><option key={v} value={v}>{labels[v]}</option>)}</select>}{tab==='time-slots'&&<TimeSlotFilters courts={data.courts} branches={priceBranches} courtId={quoteCourt} onCourtChange={id=>{setQuoteCourt(id);setSlotPrices({});setPriceError('')}}/>}{tab==='products'&&<select aria-label="Lọc danh mục" value={filter} onChange={e=>setFilter(e.target.value)}><option value="">Tất cả danh mục</option>{data.categories.map(c=><option key={c.id} value={c.id}>{c.categoryName}</option>)}</select>}<span className="count">{rows.length} kết quả</span><button className="secondary" onClick={load} disabled={busy}>↻ Làm mới</button></div>
  <MainSubArea>
   <section className="content-panel">
 {busy?<div className="empty" role="status">Đang tải dữ liệu…</div>:rows.length===0?<div className="empty"><span>◇</span><h3>{query||filter?'Không tìm thấy kết quả':'Chưa có dữ liệu'}</h3><p>{tab==='products'&&!data.categories.length?'Tạo danh mục trước khi thêm sản phẩm.':'Thêm dữ liệu mới hoặc thay đổi bộ lọc để tiếp tục.'}</p></div>:<div className="table-scroll"><table><thead><tr>{(tab==='courts'?['Số sân','Tên sân','Loại sân','Trạng thái','Giá gốc / khung giờ']:tab==='time-slots'?['Khung giờ','Hệ số giá','Phân loại','Giá tiền']:tab==='categories'?['Tên danh mục','Số sản phẩm']:['Tên sản phẩm','Danh mục','Loại','Đơn vị','Giá niêm yết','Tồn kho','Duyệt giá']).map(h=><th key={h}>{h}</th>)}<th>Thao tác</th></tr></thead><tbody>{rows.map(x=><tr key={x.id} {...rowProps(modal?.id===x.id||priceApprovalTarget?.id===x.id,()=>open(x))}>{tab==='courts'?<><td>#{String(x.courtNumber).padStart(2,'0')}</td><td><strong>{x.name}</strong><p className='court-location'>{x.district||'Chưa cập nhật quận / huyện'}</p><p className='court-address'>Địa chỉ: {x.address||'Chưa cập nhật địa chỉ'}</p></td><td>{labels[x.type]||'Chưa xác minh'}</td><td><span className={'badge '+x.status}>{labels[x.status]}</span></td><td>{money(x.basePrice)}</td></>:tab==='time-slots'?<><td><strong>{x.startTime.slice(0,5)} — {x.endTime.slice(0,5)}</strong></td><td><span className={'badge '+(x.priceMultiplier>1?'MAINTENANCE':'AVAILABLE')}>×{Number(x.priceMultiplier).toFixed(2)}</span></td><td>{x.priceMultiplier>1?'Giá cao điểm':'Giá thông thường'}</td><td>{!quoteCourt?'Chọn sân để xem giá':slotPrices[x.id]?money(slotPrices[x.id].price):priceError?'Không tải được giá':'Đang tải…'}</td></>:tab==='categories'?<><td><strong>{x.categoryName}</strong></td><td>{data.products.filter(p=>p.categoryId===x.id).length}</td></>:<><td><strong>{x.name}</strong></td><td>{data.categories.find(c=>c.id===x.categoryId)?.categoryName||'—'}</td><td><span className="badge neutral">{labels[x.type]}</span></td><td>{x.unit}</td><td>{money(x.price)}</td><td>{x.type==='SERVICE'?'—':x.stockQuantity}</td><td>{isImportProduct(x)?<span className={'badge '+(Number(x.price)>0?'AVAILABLE':'MAINTENANCE')}>{Number(x.price)>0?'Đã duyệt':'Chờ duyệt giá'}</span>:'—'}</td></>}<td><div className="actions">{tab==='products'&&isImportProduct(x)&&<button onClick={()=>{setPriceApprovalTarget(x);setApprovalPrice(Number(x.price)>0?String(x.price):'');setError('');}}>Duyệt giá niêm yết</button>}<button onClick={()=>open(x)}>Sửa</button><button className="danger" onClick={()=>{setError('');setDeleteTarget(x)}}>Xóa</button></div></td></tr>)}</tbody></table></div>}


 {tab==='time-slots'&&priceError&&<p role="alert" className="alert error">{priceError}</p>}
 </section></MainSubArea></>}

 </>}

 {/* POS PANEL */}
 {tab==='pos'&&<div>
  <div className="page-heading"><div><span className="eyebrow">OPERATIONS</span><h1>Bán hàng tại quầy (POS)</h1></div></div>
  <div className="pos-layout">
   <div className="pos-catalog">
    <div className="toolbar" style={{padding:'0 0 16px',borderBottom:'1px solid #edf0e8'}}>
     <label className="search" style={{width:'100%'}}><span>⌕</span><input placeholder="Tìm mặt hàng hoặc dịch vụ…" value={posSearch} onChange={e=>setPosSearch(e.target.value)}/></label>
    </div>
    <div className="pos-product-grid">
     {data.products.filter(p=>(!isImportProduct(p)||Number(p.price)>0)&&p.name.toLocaleLowerCase('vi').includes(posSearch.toLocaleLowerCase('vi'))).map(p=><div className="pos-product-card" key={p.id}>
      <div><h4>{p.name}</h4><p>{labels[p.type]||p.type} · Đơn vị: {p.unit}</p><p>{p.type==='SERVICE'?'Dịch vụ không quản tồn':'Tồn kho: '+(p.stockQuantity??0)}</p></div>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginTop:'10px'}}>
       <span className="price">{money(p.price)}</span>
       <button className="primary" style={{padding:'7px 12px',fontSize:'11px'}} onClick={()=>addToCart(p)}>Thêm +</button>
      </div>
     </div>)}
    </div>
   </div>
   <div className="pos-cart-panel pos-order-panel">
    <div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}><h3>Đơn hàng hiện tại</h3><button className="secondary" style={{padding:'5px 10px',fontSize:'11px'}} onClick={()=>setPosCart([])} disabled={!posCart.length}>Xóa trắng</button></div>
    <div className="pos-cart-items">
     {!posCart.length?<p className="muted" style={{textAlign:'center',padding:'30px 0'}}>Chưa có sản phẩm trong đơn.</p>:posCart.map(item=><div className="pos-cart-item" key={item.id}>
      <div style={{flex:1}}><strong>{item.name}</strong><br/><small className="muted">{money(posQuote?.lines.find(l=>l.productId===item.id)?.unitPrice??item.price)} × {item.quantity}</small>{posQuote?.lines.find(l=>l.productId===item.id)?.promotionName&&<small className="promotion-applied">{posQuote.lines.find(l=>l.productId===item.id).promotionName}: −{money(posQuote.lines.find(l=>l.productId===item.id).discountAmount)}</small>}</div>
      <div className="pos-stepper">
       <button onClick={()=>updateCartQuantity(item.id,-1)}>−</button>
       <span>{item.quantity}</span>
       <button onClick={()=>updateCartQuantity(item.id,1)}>+</button>
       <button onClick={()=>removeFromCart(item.id)} style={{color:'#ad5743',marginLeft:'4px'}}>✕</button>
      </div>
     </div>)}
    </div>
    <div className="pos-summary">
     <div className="pos-summary-line"><span>Số lượng:</span><strong>{posCart.reduce((s,i)=>s+i.quantity,0)}</strong></div>
     <div className="pos-summary-line"><span>Tiền sản phẩm:</span><strong>{posQuote?money(posQuote.productFee):'—'}</strong></div><div className="pos-summary-line"><span>Khuyến mãi:</span><strong>{posQuote?'−'+money(posQuote.discountAmount):'—'}</strong></div><div className="pos-summary-total"><span>{posMode==='booking'?'Tiền hàng mới sau giảm:':'Tổng thanh toán:'}</span><span>{posQuoteBusy?'Đang tính…':posQuote?money(posQuote.totalAmount):'—'}</span></div>{posQuoteError&&<div className="alert error" role="alert">{posQuoteError}</div>}


     <fieldset className="pos-customer-mode" disabled={saving}>
      <legend>Khách hàng</legend>
      <div className="pos-customer-options">
       <label><input type="radio" name="pos-mode" checked={posMode==='booking'} onChange={()=>{setPosMode('booking');setPosQuote(null);setPosBookingPreview(null);}}/> Khách thuê sân</label>
       <label><input type="radio" name="pos-mode" checked={posMode==='walk-in'} onChange={()=>{setPosMode('walk-in');setPosQuote(null);setPosBookingPreview(null);setPosBookingId('');}}/> Khách vãng lai</label>
      </div>
      {posMode==='booking'?<label className="field">Mã đơn đặt sân (UUID)<input aria-label="Mã đơn đặt sân (UUID)" placeholder="Nhập UUID trong mục Trả sân" value={posBookingId} onChange={e=>{setPosBookingId(e.target.value.trim());setPosQuote(null);setPosBookingPreview(null);}}/></label>:<label className="field">Số điện thoại khách hàng<input aria-label="Số điện thoại khách hàng" aria-describedby="pos-phone-help" aria-invalid={Boolean(posPhone)&&!validPosPhone(posPhone)} type="tel" inputMode="tel" autoComplete="tel" required maxLength={20} placeholder="Ví dụ: 0912 345 678" value={posPhone} onChange={e=>setPosPhone(e.target.value)}/><small id="pos-phone-help" className={posPhone&&!validPosPhone(posPhone)?'invalid':'muted'}>{posPhone&&!validPosPhone(posPhone)?'Số điện thoại cần 8–15 chữ số, không chỉ gồm số 0.':''}</small></label>}
      {posMode==='walk-in'&&validPosPhone(posPhone)&&<div aria-live="polite">
       {posBuyerBusy?<p role="status">Đang tìm khách…</p>:posBuyerError?<p role="alert" className="alert error">{posBuyerError}</p>:posBuyers.length>0?<label className="field">Hồ sơ khách hàng<select aria-label="Hồ sơ khách hàng" value={posBuyerId} onChange={e=>setPosBuyerId(e.target.value)}>
        <option value="">Chọn khách hàng</option>{posBuyers.map(c=><option key={c.id} value={c.id}>{c.fullName} · {c.phone} · {c.kind==='REGISTERED'?'Có tài khoản':'Vãng lai'} · {c.id}</option>)}
       </select></label>:<p>Chưa có hồ sơ. Hồ sơ vãng lai sẽ được tạo khi lưu đơn thành công.</p>}
      </div>}
     </fieldset>
     <label className="field">Mã voucher<input aria-label="Mã voucher" placeholder="Nhập mã voucher (ví dụ: NEWMEMBER)" maxLength={50} value={posPromotionCode} disabled={saving} onChange={e=>{setPosPromotionCode(e.target.value.toUpperCase());setPosQuote(null);}}/></label>
     {posPromotionCode.trim()&&posQuote?.promotionCode===posPromotionCode.trim()&&!posQuoteBusy&&!posQuoteError&&<p className="promotion-applied" role="status">Đã áp dụng mã voucher {posPromotionCode.trim()}{posQuote.promotionName?` (${posQuote.promotionName})`:''}.</p>}
     {posQuote?.promotionName&&posQuote.promotionCode!==posPromotionCode.trim()&&!posQuoteBusy&&!posQuoteError&&<p className="promotion-applied" role="status">Đã áp dụng ưu đãi theo hóa đơn: {posQuote.promotionName}.{posPromotionCode.trim()?' Ưu đãi này có lợi hơn voucher đã nhập.':''}</p>}
     {posMode==='booking'&&posBookingPreview&&posQuote&&<div className="pos-combined-bill" aria-live="polite">
      <div className="pos-summary-line"><span>Tiền sân sau giảm:</span><strong>{money(Number(posBookingPreview.court_fee)-Number(posBookingPreview.courtDiscount||0))}</strong></div>
      <div className="pos-summary-line"><span>Tiền hàng:</span><strong>{money(Number(posBookingPreview.product_fee)+Number(posQuote.productFee))}</strong></div>
      {posPromotionCode.trim()&&<div className="pos-summary-line"><span>Tiền hàng sau giảm giá:</span><strong>{money(Math.max(0,Number(posBookingPreview.product_fee)+Number(posQuote.productFee)-Number(posBookingPreview.productDiscount||0)-Number(posQuote.discountAmount||0)))}</strong></div>}
      <div className="pos-summary-total"><span>Còn phải thu:</span><span>{money(Number(posBookingPreview.amountDue)+Number(posQuote.totalAmount))}</span></div>
     </div>}
     {posMode==='walk-in'&&<label className="field">Phương thức thanh toán<select aria-label="Phương thức POS" value={posPaymentMethod} disabled={saving} onChange={e=>setPosPaymentMethod(e.target.value)}><option value="CASH">Tiền mặt (CASH)</option><option value="VNPAY">VNPay · xác nhận thủ công (VNPAY)</option></select></label>}
     {posMode==='walk-in'&&<label className="pos-receipt-confirm"><input type="checkbox" checked={posConfirmed} disabled={saving||posQuoteBusy||!posQuote} onChange={e=>setPosConfirmed(e.target.checked)}/> Tôi xác nhận đã nhận {money(posQuote?.totalAmount)} từ khách</label>}
     <button className="primary wide" style={{marginTop:'14px'}} disabled={(posMode==='walk-in'&&(!posConfirmed||!validPosPhone(posPhone)||posBuyerBusy||!!posBuyerError||(posBuyers.length>1&&!posBuyerId)))||!posCart.length||saving||posQuoteBusy||!posQuote||!!posQuoteError||(posMode==='booking'&&!posBookingPreview)} onClick={handlePosSale}>{saving?'Đang xử lý…':posMode==='booking'?'Thêm hàng & xem bill gộp':`✓ Thu tiền hàng (${posPaymentMethod})`}</button>
    </div>
   </div>
  </div>
  {posHistory.length>0&&<div className="content-panel" style={{marginTop:'24px'}}><div style={{padding:'16px 20px',borderBottom:'1px solid #edf0e8'}}><h3>Giao dịch POS gần đây</h3></div><div className="table-scroll"><table><thead><tr><th>Mã giao dịch</th><th>Thời gian</th><th>Số món</th><th>Khuyến mãi</th><th>Tổng tiền</th><th>Trạng thái</th><th>Thao tác</th></tr></thead><tbody>{posHistory.map(h=><tr key={h.id}><td><strong>{h.id}</strong></td><td>{h.time}</td><td>{h.items.length} món</td><td>{money(h.discount||0)}</td><td><strong>{money(h.total)}</strong></td><td><span className={"badge "+(h.status==='DRAFT'?'MAINTENANCE':'AVAILABLE')}>{h.status==='DRAFT'?'Chờ kết toán':h.status==='CANCELLED'?'Đã hủy':'Đã thanh toán'}</span></td><td>{h.status==='DRAFT'&&<span>Quản lý tại danh sách đơn nháp bên dưới</span>}</td></tr>)}</tbody></table></div></div>}


 <PosDrafts api={api} refreshKey={draftRefresh} onCancelled={async id=>{setPosHistory(rows=>rows.map(r=>r.id===id?{...r,status:'CANCELLED'}:r));setCheckoutSlip(null);setPosQuoteVersion(v=>v+1);await load();}}/>
 </div>}



 {/* ACTIVE BOOKINGS PANEL */}
{tab==='checkout' && (
  <>
    <div className="page-heading">
      <div>
        <span className="eyebrow">OPERATIONS</span>
        <h1>Trả sân</h1>
        <p className="muted">Danh sách đơn đặt sân. Chọn Kết toán để xem bill và thu tiền.</p>
      </div>
    </div>
    <div className="toolbar">
      <label className="search"><span>⌕</span>
        <input aria-label="Tìm kiếm" placeholder="Tìm kiếm…" value={query} onChange={e=>setQuery(e.target.value)} />
      </label>
      <span className="count">{filteredBookings.length} kết quả</span>
      <button className="secondary" onClick={loadOperationalData} disabled={activeBusy}>↻ Làm mới</button>
    </div>
    <MainSubArea>
      <section className="content-panel">
      {activeBusy ? (
        <div className="empty" role="status">Đang tải dữ liệu…</div>
      ) : activeError ? (
        <div className="alert error" role="alert">{activeError}</div>
      ) : filteredBookings.length===0 ? (
        <div className="empty"><span>◇</span><h3>Chưa có sân đã đặt</h3></div>
      ) : (
        <div className="table-scroll">
          <table>
            <thead><tr><th>UUID</th><th>Sân</th><th>Khách</th><th>Thời gian</th><th>Tiền sân sau giảm</th><th>Thao tác</th></tr></thead>
            <tbody>
              {filteredBookings.map((b,i) => (
                <tr key={b.bookingId ?? i} {...rowProps(pendingBooking?.bookingId===b.bookingId||(checkoutOpen&&checkoutSlip?.bookingId===b.bookingId),()=>{if(b.status==='PENDING')setPendingBooking(b);else createCheckoutSlip(b.bookingId)})}>
                  <td><code title={b.bookingId}>{(b.bookingId ?? b.shortId)?.slice(0,8) ?? '—'}</code>{b.bookingId&&<button className="secondary" style={{marginLeft:8,padding:'4px 8px'}} aria-label="Sao chép UUID đầy đủ" title="Sao chép UUID đầy đủ để mua hàng hoặc kết toán" onClick={async()=>{try{await navigator.clipboard.writeText(b.bookingId);setNotice('Đã sao chép UUID đầy đủ.');}catch{setError('Không thể sao chép UUID.');}}}>Sao chép</button>}</td>
                  <td>{b.courtSchedules?.length?[...new Map(b.courtSchedules.map(r=>[r.courtId,r])).values()].map(r=><div key={r.courtId}>{r.courtName}</div>):'—'}</td>
                  <td>{b.customerName||'—'} ({b.customerPhone||'—'})</td>
                  <td>{b.courtSchedules?.length?b.courtSchedules.map((r,i)=><div key={i}>{r.bookingDate.split('-').reverse().join('/')} · {r.startTime.slice(0,5)}–{r.endTime.slice(0,5)}</div>):'Chưa có lịch chơi'}</td>
                  <td>{b.finalAmount==null?'—':money(b.finalAmount)}</td>
                  <td>{b.status==='PENDING'?<button className="primary" disabled={saving} onClick={()=>setReceiptBooking(b)}>Thu tiền tại quầy</button>:<button className="primary" disabled={saving} onClick={()=>createCheckoutSlip(b.bookingId)}>Kết toán</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
    {pendingBooking&&<InlinePanel onClose={()=>setPendingBooking(null)} valid={filteredBookings.some(b=>b.bookingId===pendingBooking.bookingId)} panelKey={pendingBooking.bookingId}><section aria-label="Chi tiết đặt sân chờ thanh toán"><div className="dialog-head"><h2>Đặt sân chờ thanh toán</h2><button aria-label="Đóng chi tiết chờ thanh toán" onClick={()=>setPendingBooking(null)}>X</button></div><dl className="invoice-detail-meta"><div><dt>Mã đặt sân</dt><dd>{pendingBooking.bookingId}</dd></div><div><dt>Khách hàng</dt><dd>{pendingBooking.customerName||'—'}</dd></div><div><dt>Số điện thoại</dt><dd>{pendingBooking.customerPhone||'—'}</dd></div><div><dt>Chi tiết sân</dt><dd>{pendingBooking.courtDetails||'—'}</dd></div><div><dt>Tiền sân</dt><dd>{money(pendingBooking.finalAmount??pendingBooking.courtFee)}</dd></div></dl><div className="dialog-foot"><button className="primary" disabled={saving} onClick={()=>setReceiptBooking(pendingBooking)}>Thu tiền tại quầy</button></div></section></InlinePanel>}
    {checkoutOpen&&<InlinePanel onClose={closeCheckout} busy={saving} panelKey={checkoutSlip?.bookingId} valid={!activeLoaded||!checkoutSlip||filteredBookings.some(b=>b.bookingId===checkoutSlip.bookingId)}><section className="dialog checkout-dialog" role="region" aria-labelledby="checkout-dialog-title">
     <div className="dialog-head"><h2 id="checkout-dialog-title">Chi tiết thanh toán trả sân</h2><button aria-label="Đóng bill" disabled={saving} onClick={()=>{closeCheckout();setError('');}}>✕</button></div>
     {error&&<div className="alert error" role="alert">{error}</div>}
     {saving&&!checkoutSlip&&<p role="status">Đang tải bill…</p>}
     {checkoutSlip?.status==='DRAFT'&&<button className="secondary" disabled={saving} onClick={()=>createCheckoutSlip()}>↻ Cập nhật bill</button>}
     {!checkoutSlip&&!saving&&<button className="secondary" onClick={()=>createCheckoutSlip(checkoutBookingId,checkoutSavedSale.current)}>Tải lại bill</button>}
     <div className="checkout-layout">
      <div className="invoice-paper">
       {checkoutSlip&&<div className="checkout-slip-content">
        <div className="checkout-slip-head">
         <div>
          <h2>{checkoutSlip.id==='Xem trước'||checkoutSlip.id==='preview'||!checkoutSlip.id?'Thông tin thanh toán':`Phiếu #${checkoutSlip.id}`}</h2>
          <p className="muted">Mã đặt sân: <strong>{checkoutSlip.bookingId}</strong></p>
         </div>
         <span className={'badge '+(checkoutSlip.status==='PAID'?'AVAILABLE':'MAINTENANCE')}>{checkoutSlip.status==='PAID'?'Đã thanh toán':'Chờ thanh toán'}</span>
        </div>
        <div className="checkout-bill-rows">
         <div className="invoice-row"><span>Tiền thuê sân:</span><strong>{money(checkoutSlip.courtFee)}</strong></div>
         <div className="invoice-row"><span>Tiền hàng / dịch vụ:</span><strong>{money(checkoutSlip.productFee)}</strong></div>
         <div className="invoice-row"><span>Giảm tiền sân:</span><strong>{Number(checkoutSlip.courtDiscount)>0?`-${money(checkoutSlip.courtDiscount)}`:money(0)}</strong></div>
         <div className="invoice-row"><span>Giảm sản phẩm:</span><strong>{Number(checkoutSlip.productDiscount)>0?`-${money(checkoutSlip.productDiscount)}`:money(0)}</strong></div>
         <div className="invoice-row paid-row"><span>Tiền sân đã thanh toán:</span><strong>{money(checkoutPaidCourt)}</strong></div>
         <div className={'invoice-row due-row '+(checkoutDue>0?'has-due':'zero-due')}><span>Còn phải thu:</span><strong>{money(checkoutDue)}</strong></div>
        </div>
        <div className="invoice-total-block">
         <div className="total-line"><span>TỔNG BILL SAU GIẢM:</span><span>{money(checkoutSlip?.totalAmount)}</span></div>
        </div>
       </div>}
      </div>

      <div className="pos-cart-panel checkout-action-panel">
       {checkoutSlip?.checkoutMessage&&<div className="checkout-alert-box alert error" role="alert"><span>⚠</span> <span>{checkoutSlip.checkoutMessage}</span></div>}
       <div className="checkout-action-head">
        <h3>{checkoutSlip&&checkoutDue===0?'Hoàn tất trả sân':'Thu tiền còn lại'}</h3>
        <p className="muted">{checkoutSlip&&checkoutDue===0?'Tiền sân đã được ghi nhận. Không có khoản phát sinh cần thu thêm.':'Chọn phương thức và xác nhận thu số tiền còn lại:'}</p>
       </div>
       {checkoutDue>0&&<div className="payment-picker">
        <button type="button" className={'payment-btn '+(checkoutPaymentMethod==='CASH'?'selected':'')} onClick={()=>setCheckoutPaymentMethod('CASH')}>
         <span>💵 Tiền mặt (CASH)</span>{checkoutPaymentMethod==='CASH'&&<span>✓</span>}
        </button>
        <button type="button" className={'payment-btn '+(checkoutPaymentMethod==='VNPAY'?'selected':'')} onClick={()=>setCheckoutPaymentMethod('VNPAY')}>
         <span>💳 VNPay</span>{checkoutPaymentMethod==='VNPAY'&&<span>✓</span>}
        </button>
       </div>}
       {checkoutDue>0&&<div className="checkout-inputs-group">
        <label className="checkout-confirm-check"><input type="checkbox" disabled={saving||checkoutSlip?.status==='PAID'} checked={checkoutConfirmed} onChange={e=>setCheckoutConfirmed(e.target.checked)}/><span>Tôi xác nhận đã nhận <strong>{money(checkoutDue)}</strong> còn lại</span></label>
       </div>}
       <button className="primary wide checkout-submit-btn" disabled={checkoutSlip?.checkoutEligible===false||(checkoutDue>0&&!checkoutConfirmed)||!checkoutSlip||checkoutSlip.status==='PAID'||saving} onClick={confirmCheckout}>{saving?'Đang xử lý…':checkoutSlip&&checkoutDue===0?'✓ Hoàn tất trả sân':'✓ Xác nhận & thu tiền'}</button>
      </div>
     </div>
    </section></InlinePanel>}
   </MainSubArea>
  </>
)}
{receiptBooking&&<CounterReceipt booking={receiptBooking} api={api} onClose={()=>{setReceiptBooking(null);loadOperationalData();}} onReceived={()=>{setReceiptBooking(null);setNotice('Đã xác nhận thu tiền sân.');loadOperationalData();}}/>}



 {isAdmin&&tab==='statistics'&&<Statistics api={api}/>}
 {isAdmin&&tab==='revenue-breakdown'&&<RevenueBreakdown api={api}/>}
 {/* INVENTORY PANEL */}
 {tab==='inventory'&&<div className="inventory-panel">
  <div className="page-heading"><div><span className="eyebrow">INVENTORY</span><h1>Nhập kho</h1></div><button className="primary" onClick={()=>{setImportForm({supplierName:'',productName:'',quantity:'',totalAmount:''});setError('');setImportModalOpen(true);}}>＋ Tạo phiếu nhập</button></div>
  <PeriodFilter showAll period={inventoryPeriod} month={inventoryMonth} range={inventoryRange} onRangeChange={r=>{setInventoryMonth('');setInventoryRange(r)}} onChange={(p,m)=>{setInventoryRange({});setInventoryPeriod(p);setInventoryMonth(m)}}/>
  <div className="stats three-stats">
   <div><span>Số phiếu nhập kho</span><strong>{visibleImportOrders.length}</strong></div>
   <div><span>Số nhà cung cấp</span><strong>{new Set(visibleImportOrders.map(o=>o.supplierId)).size}</strong></div>
   <div><span>Tổng giá trị nhập</span><strong>{money(visibleImportOrders.filter(o=>o.status!=='CANCELLED').reduce((s,o)=>s+Number(o.totalAmount||0),0))}</strong><small>Không gồm phiếu đã hủy</small></div>
  </div>
  <MainSubArea>
   <section className="content-panel">
    <div className="table-scroll"><table><thead><tr><th>Mã phiếu</th><th>Ngày nhập</th><th>Tổng tiền</th><th>Trạng thái</th></tr></thead><tbody>
     {!visibleImportOrders.length?<tr><td colSpan="4" style={{textAlign:'center',padding:'30px'}}>Không có phiếu nhập trong kỳ đã chọn.</td></tr>:visibleImportOrders.map(o=><tr key={o.id} {...rowProps(selectedImport?.id===o.id,()=>openImportDetail(o))}>
      <td><code title={o.id}>{o.id}</code><button className="secondary" style={{marginLeft:12}} disabled={saving} onClick={()=>openImportDetail(o)}>Chi tiết</button></td>
      <td>{o.importDate}</td>
      <td><strong>{money(o.totalAmount)}</strong></td>
      <td><span className={'badge '+(o.status==='RECEIVED'?'AVAILABLE':'MAINTENANCE')}>{({DRAFT:'Chưa duyệt',CONFIRMED:'Đã xác nhận',RECEIVED:'Đã duyệt',CANCELLED:'Đã hủy'})[o.status]||o.status}</span></td>
     </tr>)}
    </tbody></table></div>
   </section>
   {selectedImport&&<InlinePanel onClose={()=>setSelectedImport(null)} busy={saving} panelKey={selectedImport.id} valid={visibleImportOrders.some(o=>o.id===selectedImport.id)}><section className="dialog import-detail-panel" role="region" aria-labelledby="import-detail-title"><div className="dialog-head"><h2 id="import-detail-title">Chi tiết phiếu nhập</h2><button aria-label="Đóng chi tiết phiếu nhập" disabled={saving} onClick={()=>setSelectedImport(null)}>✕</button></div><dl className="invoice-detail-meta"><div className="invoice-meta-col"><div><dt>Mã phiếu</dt><dd><div className="invoice-code-row"><code className="clickable-code" title={`Sao chép mã đầy đủ: ${selectedImport.id}`} onClick={()=>navigator.clipboard?.writeText(selectedImport.id)}>#{selectedImport.id.slice(0,8)}</code><span className="copy-hint" title={selectedImport.id} onClick={()=>navigator.clipboard?.writeText(selectedImport.id)}>(Sao chép)</span></div></dd></div><div><dt>Ngày nhập</dt><dd>{selectedImport.importDate}</dd></div></div><div className="invoice-meta-col"><div><dt>Nhà cung cấp</dt><dd><strong>{suppliers.find(s=>s.id===selectedImport.supplierId)?.name||'—'}</strong></dd></div><div><dt>Trạng thái</dt><dd><span className={'badge '+(selectedImport.status==='RECEIVED'?'AVAILABLE':selectedImport.status==='CANCELLED'?'CLOSED':'MAINTENANCE')}>{({DRAFT:'Chờ duyệt',CONFIRMED:'Đã xác nhận',RECEIVED:'Đã nhập kho',CANCELLED:'Đã hủy'})[selectedImport.status]||selectedImport.status}</span></dd></div></div></dl><h3>Mặt hàng nhập</h3><div className="table-scroll invoice-table-card"><table className="import-detail-table"><thead><tr><th>Mặt hàng</th><th style={{textAlign:'right'}}>SL</th><th style={{textAlign:'right'}}>Đơn giá</th><th style={{textAlign:'right'}}>Thành tiền</th></tr></thead><tbody>{(!selectedImport.details||!selectedImport.details.length)?<tr><td colSpan="4" style={{textAlign:'center',padding:'14px'}}>Không có chi tiết mặt hàng.</td></tr>:selectedImport.details.map((d,idx)=>{const name=data.products.find(p=>p.id===d.productId)?.name||d.productName||(d.productId?.slice(0,8)?`#${d.productId.slice(0,8)}`:'Sản phẩm');const qty=Number(d.quantity)||0;const price=Number(d.importPrice)||0;const lineTotal=qty*price;return <tr key={d.id||idx}><td title={name}>{name}</td><td style={{textAlign:'right'}}>{qty}</td><td style={{textAlign:'right'}}>{money(price)}</td><td style={{textAlign:'right'}}><strong>{money(lineTotal)}</strong></td></tr>;})}</tbody></table></div><div className="invoice-row import-total-row"><span>Tổng tiền:</span><strong>{money(selectedImport.totalAmount)}</strong></div>{error&&<p className="alert error" role="alert">{error}</p>}{selectedImport.status==='DRAFT'&&<div className="dialog-foot"><button className="primary" disabled={saving} onClick={()=>handleApproveImportOrder(selectedImport.id)}>{saving?'Đang duyệt…':'Duyệt nhập kho'}</button></div>}</section></InlinePanel>}
  </MainSubArea>

  {importModalOpen&&<InlinePanel onClose={()=>setImportModalOpen(false)} busy={saving} ><section className="dialog" role="region" aria-labelledby="import-title"><div className="dialog-head"><h2 id="import-title">Tạo phiếu nhập</h2><button aria-label="Đóng phiếu nhập" disabled={saving} onClick={()=>setImportModalOpen(false)}>✕</button></div><form onSubmit={handleCreateImportOrder}><fieldset className="form-grid import-fields" disabled={saving}>
   <label className="field">Nhà cung cấp<input aria-label="Nhà cung cấp" placeholder="Nhập tên nhà cung cấp" maxLength={255} value={importForm.supplierName} onChange={e=>setImportForm({...importForm,supplierName:e.target.value})} required/></label>
   <label className="field">Loại sản phẩm<input aria-label="Loại sản phẩm" placeholder="Nhập tên sản phẩm nhập kho" maxLength={255} value={importForm.productName} onChange={e=>setImportForm({...importForm,productName:e.target.value})} required/></label>
   <label className="field">Số lượng<input aria-label="Số lượng" type="number" min="1" max="2147483647" step="1" value={importForm.quantity} onChange={e=>setImportForm({...importForm,quantity:e.target.value})} required/></label>
   <label className="field">Tổng tiền<input aria-label="Tổng tiền" type="number" min="0" max="99999999.99" step="0.01" value={importForm.totalAmount} onChange={e=>setImportForm({...importForm,totalAmount:e.target.value})} required/></label>
  </fieldset>{error&&<p className="alert error" role="alert">{error}</p>}<div className="dialog-foot"><button type="button" className="secondary" disabled={saving} onClick={()=>setImportModalOpen(false)}>Hủy</button><button className="primary" disabled={saving||!importForm.supplierName.trim()||!importForm.productName.trim()||!importForm.quantity||importForm.totalAmount===''}>{saving?'Đang tạo…':'Tạo phiếu nhập'}</button></div></form></section></InlinePanel>}


 </div>}



 {/* ANALYTICS PANEL */}
 {isAdmin&&tab==='accounts'&&<Accounts api={api} currentUserId={session.user?.id} onViewInvoices={customer=>{setOpenedInvoice(null);setInvoiceCustomer(customer);setTab('invoices')}}/>}
 {(isAdmin||isStaff)&&tab==='invoices'&&<RevenueInvoices key={(invoiceCustomer?.id||'')+':'+(openedInvoice||'')} customer={invoiceCustomer} onClearCustomer={()=>setInvoiceCustomer(null)} openId={openedInvoice} api={api} params="from=1900-01-01&to=2100-12-31"/>}




 </div><footer>BCM · Master Data & Operations Desk <span>Sân cầu · Khung giờ · Danh mục · Hàng hóa · POS · Trả sân · Kho</span></footer></main>

 {modal&&<InlinePanel onClose={()=>{setModal(null);setError('')}} busy={saving} panelKey={modal.id} valid={!modal.id||tab==='courts'||rows.some(r=>r.id===modal.id)}><section className="dialog" role="region" aria-labelledby="dialog-title"><div className="dialog-head"><h2 id="dialog-title">{modal.id?'Chỉnh sửa':'Thêm mới'} · {title}</h2><button aria-label="Đóng" disabled={saving} onClick={()=>{setModal(null);setError('')}}>✕</button></div><form onSubmit={save}><div className="form-grid">{tab==='courts'?<>{select('district','Quận / Huyện',[['','Chọn quận / huyện'],...[...new Set(priceBranches.map(b=>b.district))].sort((a,b)=>a.localeCompare(b,'vi',{numeric:true})).map(d=>[d,d]),...(!modal.id?[['__new_district__','＋ Thêm quận / huyện mới']]:[])],{disabled:courtAssignmentLocked})}{!modal.id&&form.district==='__new_district__'&&field('newDistrict','Tên quận / huyện mới','text',{maxLength:150,placeholder:'Ví dụ: Bình Tân'})}{select('branchId','Chi nhánh',[['','Chọn chi nhánh'],...(!modal.id?[['__new__','＋ Tạo chi nhánh mới']]:[]),...priceBranches.filter(b=>b.district===form.district).map(b=>[b.id,b.name])],{disabled:!form.district||courtAssignmentLocked})}{!modal.id&&form.branchId==='__new__'&&field('branchName','Tên chi nhánh mới','text',{maxLength:200})}{modal.id?select('courtNumber','Số sân',[[form.courtNumber,`Sân ${String(form.courtNumber).padStart(2,'0')}`]],{disabled:true}):select('courtCount','Số lượng sân',Array.from({length:1000},(_,i)=>[i+1,`${i+1} sân`]))}{modal.id&&field('name','Tên sân','text',{maxLength:255})}{field('address',!modal.id&&form.branchId==='__new__'?'Địa chỉ chi nhánh mới':'Địa chỉ chi nhánh','text',{maxLength:500,readOnly:modal.id||form.branchId!=='__new__',required:!modal.id&&form.branchId==='__new__'})}{!modal.id?<p className="form-help" role="status">{form.branchId?`Sẽ tạo ${form.courtCount} sân, từ Sân ${String(courtBatchStart).padStart(2,'0')} đến Sân ${String(courtBatchStart+Number(form.courtCount)-1).padStart(2,'0')}. `:''}Tên sân được đặt tự động theo chi nhánh. Loại sân, trạng thái và giá bên dưới áp dụng cho tất cả sân mới. Mỗi lần thêm tối đa 1.000 sân; có thể thêm tiếp vào cùng chi nhánh.</p>:<p className="form-help">Chi nhánh và số sân được giữ cố định để bảo toàn lịch sử. Quận và địa chỉ lấy từ chi nhánh.</p>}{select('type','Loại sân',['STANDARD_MAT','WOODEN_FLOOR'].map(v=>[v,labels[v]]))}{select('status','Trạng thái',['AVAILABLE','MAINTENANCE'].map(v=>[v,labels[v]]))}{field('basePrice','Giá gốc (VNĐ / khung giờ)','number',{min:0.01,max:99999999.99,step:0.01})}</>:tab==='time-slots'?<>{field('startTime','Giờ bắt đầu','time')}{field('endTime','Giờ kết thúc','time')}{field('priceMultiplier','Hệ số giá','number',{min:0.01,max:9.99,step:0.01})}<p className="form-help">Mặc định 17:00–21:00 ×1.5, giờ khác ×1.0. Có thể điều chỉnh hệ số riêng. Khung giờ không được chồng lấn.</p></>:tab==='categories'?field('categoryName','Tên danh mục','text',{maxLength:255}):<>{field('name','Tên hàng hóa / dịch vụ','text',{maxLength:255})}{select('categoryId','Danh mục',data.categories.map(c=>[c.id,c.categoryName]))}{select('type','Loại',['GOODS','SERVICE'].map(v=>[v,labels[v]]))}{field('unit','Đơn vị tính','text',{maxLength:50})}{field('price','Giá niêm yết (VNĐ)','number',{min:0,max:99999999.99,step:0.01,disabled:isImportProduct(form)})}{field('stockQuantity',modal.id?'Tồn kho hiện tại':'Tồn ban đầu','number',{min:0,max:2147483647,step:1,disabled:!!modal.id||form.type==='SERVICE'})}<p className="form-help">Tồn ban đầu chỉ nhập khi tạo sản phẩm. Dịch vụ không theo dõi tồn kho. Điều chỉnh tồn sau này thuộc phân hệ kho.</p></>}</div>{error&&<div className="alert error" role="alert">{error}</div>}

<div className="dialog-foot"><button type="button" className="secondary" disabled={saving} onClick={()=>{setModal(null);setError('')}}>Hủy</button><button className="primary" disabled={saving}>{saving?'Đang lưu…':'Lưu thay đổi'}</button></div></form></section></InlinePanel>}


 {deleteTarget&&<div className="overlay"><section className="dialog small" role="dialog" aria-modal="true" aria-labelledby="delete-title"><h2 id="delete-title">Xóa dữ liệu?</h2><p>Bạn muốn xóa <strong>{deleteTarget.name||deleteTarget.categoryName||deleteTarget.startTime+' – '+deleteTarget.endTime}</strong> khỏi danh sách?</p>{error&&<div className="alert error" role="alert">{error}</div>}

<div className="dialog-foot"><button className="secondary" disabled={saving} onClick={()=>{setDeleteTarget(null);setError('')}}>Hủy</button><button className="primary delete" disabled={saving} onClick={remove}>{saving?'Đang xóa…':'Xác nhận xóa'}</button></div></section></div>}


 {priceApprovalTarget&&<InlinePanel onClose={()=>setPriceApprovalTarget(null)} busy={saving} valid={rows.some(r=>r.id===priceApprovalTarget.id)}><section className="dialog small" role="region" aria-labelledby="approve-price-title"><div className="dialog-head"><h2 id="approve-price-title">Duyệt giá niêm yết</h2><button aria-label="Đóng duyệt giá" disabled={saving} onClick={()=>setPriceApprovalTarget(null)}>✕</button></div><p>{priceApprovalTarget.name}</p><form onSubmit={approveProductPrice}><label className="field">Giá niêm yết (VNĐ)<input aria-label="Giá niêm yết cần duyệt" type="number" min="0.01" max="99999999.99" step="0.01" value={approvalPrice} disabled={saving} required onChange={e=>setApprovalPrice(e.target.value)}/></label>{error&&<p role="alert" className="alert error">{error}</p>}<div className="dialog-foot"><button type="button" className="secondary" disabled={saving} onClick={()=>setPriceApprovalTarget(null)}>Hủy</button><button className="primary" disabled={saving||!approvalPrice||Number(approvalPrice)<=0}>{saving?'Đang duyệt…':'Duyệt & cho phép bán'}</button></div></form></section></InlinePanel>}
 </div></MainSub>;
}
