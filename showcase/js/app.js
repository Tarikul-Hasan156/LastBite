
(()=>{
const root=document.getElementById('lastbite-real'), el=k=>root.querySelector('#real-'+k);
const photos=["assets/screenshots/0.webp", "assets/screenshots/1.webp", "assets/screenshots/2.webp", "assets/screenshots/3.webp", "assets/screenshots/4.webp", "assets/screenshots/5.webp", "assets/screenshots/6.webp", "assets/screenshots/7.webp", "assets/screenshots/8.webp", "assets/screenshots/9.webp", "assets/screenshots/10.webp", "assets/screenshots/11.webp", "assets/screenshots/12.webp", "assets/screenshots/13.webp", "assets/screenshots/14.webp", "assets/screenshots/15.webp", "assets/screenshots/16.webp", "assets/screenshots/17.webp"];
const flows=[
[[0,'Food details','Choose a free portion','Reserve food',[68.5,20.5,25.8,4.2],'The seller sets a pickup window and a limit of one portion per person.'],
[1,'Confirmation','Reservation confirmed','My reservations',[50.3,73.5,19.6,6.4],'The reservation now has a private pickup ticket.'],
[2,'My reservations','Find your pickup ticket','Start over',null,'Ticket codes stay private. The pickup tour uses a separate bakery order.']],
[[3,'Dashboard','Seller workspace','Create post',[69.7,22.3,26.2,4.5],'The dashboard brings together today’s orders, listings and pickup schedule.'],
[7,'Photos','Choose a cover photo','Basics',[53.8,83.2,15.5,4.1],'This saved bakery-workspace example shows how a seller edits a post.'],
[8,'Basics','Set the quantity and price','Food info',[43.2,78,20.5,5.5],'Sellers choose whether to sell or share each listing for free.'],
[9,'Food info','Add ingredients and storage details','Pickup review',[43.4,79.7,20.5,5.2],'The next screen switches to a separate banana listing to demonstrate the produce-only step.'],
[10,'Pickup & review','Select the produce before publishing','ML report',[37.3,85.1,14.9,4.6],'For supported produce, the next step saves a private draft and opens the assessment.'],
[11,'ML report','Check the saved cover photo','Check photo',[36,46.2,11.6,5.1],'The next screen shows a recorded CPU result. No live prediction is requested.'],
[17,'Pending','Waiting for the visual estimate','View result',null,'Publication stays disabled while the private assessment is running.'],
[12,'Result','Review the Fresh prediction','Publish post',[68.6,68.4,11,4.9],'The seller reviews the current cover and decides whether to publish.'],
[13,'Published','The post is live in the test shop','View listing',[39.9,61.1,11.6,5.5],'Open the consumer view to see the same 87.8% score.'],
[14,'Food details','See the published freshness report','Start over',null,'Customers see the estimate and its limits, without any seller controls.']],
[[12,'Seller · Fresh','A seller reviews the banana photo','Public view',[68.6,68.4,11,4.9],'Fresh · 87.8% model score. A result alone never publishes the listing.'],
[14,'Consumer · Fresh','The same result on Food Details','Rotten example',null,'The current report sits between the reservation panel and the seller’s declarations.'],
[15,'Mobile · Rotten','A warning on the seller’s phone','Public warning',null,'Rotten · 98.7% model score. An excerpt from the mobile layout in dark mode.'],
[16,'Consumer · Rotten','Customers see the warning too','Start over',null,'Visual estimate only. This model cannot determine whether food is safe to eat.']],
[[4,'Ticket','Enter the code or scan the QR','Verify pickup',[61,62.8,35.2,6.2],'A separate sample order shows the seller’s side of pickup. Private codes are omitted.'],
[5,'Verified','The ticket matches the order','Hand over',[43.8,73.4,18.5,6.7],'Verification comes before handover. The seller confirms once the food changes hands.'],
[6,'Collected','Handover complete','Start over',null,'The order is marked Collected. This tour uses recorded screens only.']]
];
let f=0,s=0,zoom=false;
const names=['Consumer','Seller','Visual freshness','Seller pickup'];
el('cover').src='assets/images/cover.svg';
const roles=root.querySelectorAll('[data-flow]'), strip=root.querySelector('.steps'), spot=el('spot'), frame=root.querySelector('.frame');
function render(){
const data=flows[f],v=data[s],pos=v[4];
roles.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===f)));
el('where').textContent=names[f]+'   /   '+(s+1)+' of '+data.length;
el('title').textContent=v[2];el('caption').textContent=v[5];el('next').querySelector('span').textContent=v[3];
el('next').setAttribute('aria-label', (s===data.length-1?'Restart':'Next')+': '+v[3]);el('back').disabled=s===0;el('view').alt='LastBite — '+v[2];el('view').src=photos[v[0]];
el('tour').classList.toggle('full',zoom);el('zoom').setAttribute('aria-pressed',String(zoom));el('zoom').querySelector('span').textContent=zoom?'Fit':'Zoom';
root.querySelector('.screen').classList.toggle('phone',v[0]===15);frame.scrollLeft=0;
spot.hidden=!pos;spot.setAttribute('aria-label',v[3]);
if(pos)Object.assign(spot.style,{left:pos[0]+'%',top:pos[1]+'%',width:pos[2]+'%',height:pos[3]+'%'});
strip.replaceChildren(...data.map((a,i)=>{let b=document.createElement('button');b.className='cursor-interaction';b.textContent=(i+1)+'  '+a[1];if(i===s)b.setAttribute('aria-current','step');b.onclick=()=>{go(f,i,true);strip.children[i].focus({preventScroll:true})};return b}));
}
function go(i,j,focus=false){f=i;s=j;zoom=false;render();if(focus)el('tour').scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})}
roles.forEach((b,i)=>b.onclick=()=>go(i,0));
function advance(){if(s+1<flows[f].length)go(f,s+1,true);else go(f,0,true)}
el('next').onclick=spot.onclick=advance;el('back').onclick=()=>go(f,Math.max(0,s-1));el('zoom').onclick=()=>{zoom=!zoom;render()};
root.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>{const k=b.dataset.go;if(['start','sell','report'].includes(k)){go(['start','sell','report'].indexOf(k),0,true);return}const t=k==='home'?root:el(k);if(t.tagName==='DETAILS')t.open=true;t.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'})});
root.querySelectorAll('button,summary').forEach(b=>b.classList.add('cursor-interaction'));

el('theme').onclick=()=>{
 const page=document.documentElement;
 const scheme=page.style.colorScheme;
 page.style.colorScheme=(scheme?scheme==='dark':matchMedia('(prefers-color-scheme: dark)').matches)?'light':'dark';
};
el('tour').onkeydown=e=>{
 if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
 e.preventDefault();
 if(e.key==='ArrowRight') advance(); else el('back').click();
 strip.children[s].focus({preventScroll:true});
 }
};
render();
})();
