// Mutating smoke test, deliberately restricted to the isolated QA API port.
import assert from 'node:assert/strict';
const base=process.env.BCM_CHECKOUT_TEST_API||'http://127.0.0.1:58098/api';
assert.equal(base,'http://127.0.0.1:58098/api','Use only the dedicated QA backend');
let token;
async function api(path,body){
 const response=await fetch(base+path,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
 const result=await response.json();
 assert.equal(response.status,200,`${path}: ${result.message}`);
 assert.equal(result.success,true);
 return result.data;
}
token=(await api('/auth/login',{email:'admin@bcm.test',password:'Demo@123'})).accessToken;
const checkoutIds=JSON.parse(process.env.BCM_CHECKOUT_BOOKING_IDS||'null');
const checkoutBookings=async()=>(await api('/checkout/active-bookings'))
  .filter(booking=>!checkoutIds||checkoutIds.includes(booking.bookingId));
const active=await checkoutBookings();
assert.equal(active.length,3);
assert.equal(active.filter(b=>b.status==='PAID').length,2);
assert.equal(active.filter(b=>b.status==='PENDING').length,1);
const waterBefore=(await api('/admin/products')).find(p=>p.name==='Nước suối 500ml').stockQuantity;
const invoices=new Set();
let addedReceipts=0;
for(const booking of active){
 if(booking.status==='PENDING'){
  const body={paymentMethod:'CASH',paymentConfirmed:true,expectedAmount:booking.finalAmount};
  await Promise.all([api(`/pos/bookings/${booking.bookingId}/receive`,body),api(`/pos/bookings/${booking.bookingId}/receive`,body)]);
  addedReceipts+=1;
 }
 const preview=await api(`/checkout/${booking.bookingId}`);
 assert.equal(preview.checkoutEligible,true);
 const body={paymentMethod:'CASH',paymentConfirmed:true,expectedAmountDue:preview.amountDue};
 const [first,retry]=await Promise.all([api(`/checkout/${booking.bookingId}`,body),api(`/checkout/${booking.bookingId}`,body)]);
 assert.equal(first.remainingDue,0);
 assert.deepEqual(first,retry);
 assert(first.invoiceId);
 invoices.add(first.invoiceId);
 if(preview.amountDue>0)addedReceipts+=1;
}
assert.equal(invoices.size,active.length);
assert.equal((await checkoutBookings()).length,0);
assert.equal((await api('/admin/products')).find(p=>p.name==='Nước suối 500ml').stockQuantity,waterBefore,'Checkout must not deduct the draft stock twice');
console.log('PASS: all three scenarios, concurrent receipt/checkout retries and no double stock deduction');
console.log(JSON.stringify({ finalizedBookings:active.length, addedReceipts }));
