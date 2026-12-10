var $=CKC.$;
var S=CKC.load('ckc-applause',null)||{acts:['Mwenda','Sifu','Shangwe','Kainyu','Tutu','Biko','Tina'],cur:0,open:false,crowd:40,rank:false,claps:{}};
function persist(){CKC.save('ckc-applause',S);}
var liveClaps=null;
CKC.live(function(L){L.onState(function(s){if(s&&s.claps){liveClaps=s.claps;paint();}});});
function rec(i){return S.claps[i]||(S.claps[i]={ids:{},taps:0});}
function total(i){var r=S.claps[i];return r?Object.keys(r.ids).length+r.taps:0;}

function paint(){
  var n=total(S.cur);
  $('actno').textContent='Act '+(S.cur+1)+' of '+S.acts.length;
  $('actname').textContent=S.acts[S.cur]||'';
  $('state').textContent=S.open?'Clapping is open! 👏':'Clapping opens after the act.';
  $('count').textContent=n;
  var w=liveClaps&&S.cur<7?liveClaps[S.cur]:null;
  $('withphones').textContent=w!=null?'With phones: '+w+' claps 📱':'';
  $('fill').style.height=Math.min(100,Math.round(n/Math.max(1,S.crowd)*100))+'%';
  $('open').classList.toggle('hidden',S.open);$('close').classList.toggle('hidden',!S.open);
  $('clap').disabled=!S.open;$('clap').style.opacity=S.open?1:.4;
  var max=1;S.acts.forEach(function(_,i){max=Math.max(max,total(i));});
  var rows=S.acts.map(function(a,i){return{a:a,i:i,n:total(i)};});
  if(S.rank)rows=rows.slice().sort(function(x,y){return y.n-x.n;});
  $('board').innerHTML='<h3 class="x7">'+(S.rank?'🏆 People’s choice':'⭐ Tonight’s claps')+'</h3>'+rows.map(function(r,k){
    return '<div class="r'+(r.i===S.cur?' cur':'')+'"><span class="nm">'+(S.rank&&r.n?['🥇','🥈','🥉'][k]||'':'')+' '+CKC.esc(r.a)+'</span><span class="mini"><i data-w="'+Math.round(r.n/max*100)+'"></i></span><span>'+r.n+'</span></div>';}).join('');
  [].forEach.call($('board').querySelectorAll('[data-w]'),function(e){e.style.width=e.dataset.w+'%';});
}
function burst(){
  var e=document.createElement('div');e.className='float';e.textContent=['👏','🎉','⭐','❤️','🎶'][Math.floor(Math.random()*5)];
  e.style.left=(20+Math.random()*60)+'vw';e.style.top='70vh';document.body.appendChild(e);setTimeout(function(){e.remove();},1500);
  $('count').classList.remove('flash');void $('count').offsetWidth;$('count').classList.add('flash');
}
function clap(id){
  if(!S.open)return;var r=rec(S.cur);
  if(id){if(r.ids[id])return;r.ids[id]=1;}else r.taps++;
  persist();paint();burst();CKC.beep(700+Math.random()*500,70,'triangle');
  // the live server keeps one clap total per player (0..6), shared with the phones' clap buttons
  if(S.cur<7)CKC.live(function(L){L.clap(S.cur,1);});
}
var lastTap=0;
$('clap').onclick=function(){var t=Date.now();if(t-lastTap<350)return;lastTap=t;clap(null);};
$('open').onclick=function(){S.open=true;persist();CKC.bridge.reset();paint();};
$('close').onclick=function(){S.open=false;persist();paint();CKC.cheer();};
$('next').onclick=function(){if(S.cur<S.acts.length-1){S.cur++;S.open=false;persist();paint();}};
$('prev').onclick=function(){if(S.cur>0){S.cur--;S.open=false;persist();paint();}};

CKC.onTag(function(t){
  if(t.info)return; // team, star or deck cards are not programme stickers
  clap(t.id);
});

$('acts').value=S.acts.join('\n');$('crowd').value=S.crowd;$('rank').checked=S.rank;
$('acts').onchange=function(){var a=this.value.split('\n').map(function(s){return s.trim();}).filter(Boolean);if(a.length){S.acts=a;S.cur=Math.min(S.cur,a.length-1);persist();paint();}};
$('crowd').onchange=function(){S.crowd=Math.max(5,+this.value||40);persist();paint();};
$('rank').onchange=function(){S.rank=this.checked;persist();paint();};
$('wipe').onclick=function(){if(this.dataset.armed){S.claps={};S.cur=0;S.open=false;persist();paint();this.textContent='Clear all claps';delete this.dataset.armed;}else{this.dataset.armed=1;this.textContent='Tap again to clear';}};

// people wave programmes from a little further away than a tap
CKC.floorOffset=-8;
CKC.statusPill($('pill'));
CKC.bridge.start(3);
paint();
