var $=CKC.$;
/* One shared cheer total for the room. Nothing here is counted per player or per piece. */
var S=CKC.load('ckc-cheer',null)||{open:false,round:0,seen:{},local:0,target:300,lit:0};
function persist(){CKC.save('ckc-cheer',S);}
var liveCheers=null;
CKC.live(function(L){L.onState(function(s){if(s&&typeof s.cheers==='number'){liveCheers=s.cheers;paint();}});});
// with the live link, the server total already includes this tablet's cheers and the phones'
function total(){return liveCheers!=null?Math.max(liveCheers,0):S.local;}

function paint(){
  var n=total(),t=Math.max(1,S.target),stars=Math.floor(n/t);
  $('state').textContent=S.open?'Cheer for everyone! 👏':'Cheering opens after each piece';
  $('goal').textContent=stars?('⭐ × '+stars+' · next star at '+(stars+1)*t):('Light the star at '+t+' cheers');
  $('count').textContent=n;
  $('fill').style.height=Math.round((n%t)/t*100)+'%';
  $('open').classList.toggle('hidden',S.open);$('close').classList.toggle('hidden',!S.open);
  $('clap').disabled=!S.open;$('clap').classList.toggle('off',!S.open);
  if(stars>S.lit){S.lit=stars;persist();starburst(n);}
}
function starburst(n){$('startxt').textContent=n+' cheers from the whole room!';$('star').classList.remove('hidden');[0,600,1200].forEach(function(d){setTimeout(CKC.cheer,d);});}
$('starok').onclick=function(){$('star').classList.add('hidden');};
function burst(){
  var e=document.createElement('div');e.className='float';e.textContent=['👏','🎉','⭐','❤️','🎶'][Math.floor(Math.random()*5)];
  e.style.left=(20+Math.random()*60)+'vw';e.style.top='70vh';document.body.appendChild(e);setTimeout(function(){e.remove();},1500);
  $('count').classList.remove('flash');void $('count').offsetWidth;$('count').classList.add('flash');
}
function cheer(id){
  if(!S.open)return;
  if(id){if(S.seen[id])return;S.seen[id]=1;}
  S.local++;persist();
  if(liveCheers!=null)liveCheers++; // show it now; the server confirms shortly
  CKC.live(function(L){L.clap(0,1);});
  paint();burst();CKC.beep(700+Math.random()*500,70,'triangle');
}
var lastTap=0;
$('clap').onclick=function(){var t=Date.now();if(t-lastTap<350)return;lastTap=t;cheer(null);};
$('open').onclick=function(){S.open=true;S.round++;S.seen={};persist();CKC.bridge.reset();paint();};
$('close').onclick=function(){S.open=false;persist();paint();CKC.cheer();};

CKC.onTag(function(t){
  if(t.info)return; // team, star or deck cards are not programme stickers
  cheer(t.id);
});

$('target').value=S.target;
$('target').onchange=function(){S.target=Math.max(20,+this.value||300);S.lit=Math.floor(total()/S.target);persist();paint();};
$('wipe').onclick=function(){if(this.dataset.armed){S.local=0;S.lit=0;S.seen={};S.open=false;persist();paint();this.textContent="Clear this tablet's cheers";delete this.dataset.armed;}else{this.dataset.armed=1;this.textContent='Tap again to clear';}};

// people wave programmes from a little further away than a tap
CKC.floorOffset=-8;
CKC.statusPill($('pill'));
CKC.bridge.start(3);
paint();
