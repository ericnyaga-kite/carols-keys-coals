var $=CKC.$,N=window.CKCNumbers,Z=window.CKCZones;
var zone=(new URLSearchParams(location.search).get('zone')||CKC.load('ckc-zone','')||'').toLowerCase();
var live=null;                                     // latest live state (for "who is playing now")
var visits=CKC.load('ckc-zone-visits',{});         // offline fallback: "zone:n" -> count
var recent={},timer=null;
var COOLDOWN=45000;                                // the same number at the same zone, at most once per 45 s

function screen(id){['pick','idle','phone','show'].forEach(function(s){$(s).classList.toggle('hidden',s!==id);});if(id==='idle'&&CKC.acts&&!CKC.acts.stickers)$('pad').closest('details').open=true;}
// stickers switched off: the number pad is the way in, so keep it open
CKC.onActs(function(a){var d=$('pad')&&$('pad').closest('details');if(d)d.open=!a.stickers;});
// with stickers off, a typed number is just a number
function lbl(n){return CKC.acts.stickers?(Z.isCard(n)?'Card ':'Sticker ')+n:'Number '+n;}
function home(){clearTimeout(timer);screen('idle');}
function later(ms){clearTimeout(timer);timer=setTimeout(home,ms);}

function setZone(z){
  zone=z;CKC.save('ckc-zone',z);var d=Z.ZONES[z];
  document.title=d.name;$('title').textContent=d.icon+' '+d.name;$('zicon').textContent=d.icon;$('zname').textContent=d.name;
  home();
}
function pick(){
  screen('pick');$('title').textContent=CKC.acts.stickers?'Sticker zone':'Zone';
  $('zones').innerHTML=Object.keys(Z.ZONES).map(function(k){var d=Z.ZONES[k];return '<button data-z="'+k+'"><span>'+d.icon+'</span>'+CKC.esc(d.name)+'</button>';}).join('');
}
$('zones').onclick=function(e){var b=e.target.closest('button');if(b)setZone(b.dataset.z);};

function ctx(){var n=live?live.now:-1;if(CKC.liveNow)n=CKC.liveNow(n,live&&live.nowAt&&live.srv?Date.now()-(live.seen-live.srv)-live.nowAt:undefined);return{now:n,PERF:CKC.PERF||[],PIECE:CKC.PIECE||{}};}

function arrive(n,how){
  if(!n||!zone)return;
  var key=zone+':'+n,now=Date.now();
  if(recent[key]&&now-recent[key]<COOLDOWN){$('lastmsg').textContent=lbl(n)+' was just here. Try another zone!';return;}
  recent[key]=now;CKC.beep(988,120);
  var localK=visits[key]=(visits[key]||0)+1;CKC.save('ckc-zone-visits',visits);
  if(window.CKCLive&&window.CKCLive.zone&&window.CKCLive.online){
    var done=false;
    window.CKCLive.zone(zone,n).then(function(j){if(done)return;done=true;result(n,j,localK);});
    setTimeout(function(){if(!done){done=true;result(n,null,localK);}},2500); // slow Wi-Fi: show it here
  }else result(n,null,localK);
}
function result(n,j,localK){
  var k=(j&&j.k)||localK;
  // a phone sticker that a phone has claimed: the phone shows the reveal
  if(j&&j.nick&&!Z.isCard(n)){
    $('phonetxt').textContent=j.nick+', check your phone!';
    $('phonesub').textContent=lbl(n)+' · '+Z.ZONES[zone].icon+' '+Z.ZONES[zone].name+(j.spirit&&j.spirit.refilled?' · ✨ Christmas spirit refilled!':'');
    screen('phone');CKC.cheer();later(5000);return;
  }
  var r=Z.reveal(zone,n,k,ctx());
  $('who').textContent=lbl(n);
  $('ricon').textContent=r.icon;$('rtitle').textContent=r.title;$('rbody').textContent=r.body;
  $('link').textContent=(j&&j.nick)?'This also popped up on '+j.nick+'’s phone.'+(j.spirit&&j.spirit.refilled?' ✨ Their Christmas spirit is full again!':''):
    (CKC.acts.stickers?'Tip: add number '+n+' under Sticker zones on the Play tab of the recital app, and next time this pops up on your phone too.':'');
  $('cover').classList.toggle('hidden',!r.secret);$('rv').classList.toggle('hidden',!!r.secret);
  screen('show');CKC.cheer();later(r.secret?30000:20000);
}
$('peek').onclick=function(){$('cover').classList.add('hidden');$('rv').classList.remove('hidden');later(15000);};
$('done').onclick=home;

CKC.onTag(function(t){
  if(!zone||t.info)return;                 // game cards (stars, teams, decks) are not zone stickers
  if($('idle').classList.contains('hidden'))return;
  var n=N.of(t.id);
  if(!n){$('lastmsg').textContent='That sticker has no number yet. A grown-up can add it on the "Number the stickers" page.';CKC.beep(330,200);return;}
  arrive(n,'tag');
});

// number pad fallback
var typed='';
function padPaint(){$('pad').innerHTML='<div class="shown">'+(typed||'&nbsp;')+'</div>'+[1,2,3,4,5,6,7,8,9,'⌫',0,'Go'].map(function(k){return '<button class="'+(k==='Go'?'go':'')+'" data-k="'+k+'"'+(k==='⌫'?' aria-label="Delete"':'')+'>'+(k==='Go'?'Enter':k)+'</button>';}).join('');}
$('pad').onclick=function(e){var b=e.target.closest('button');if(!b)return;var k=b.dataset.k;
  if(k==='⌫')typed=typed.slice(0,-1);else if(k==='Go'){var n=+typed;typed='';padPaint();if(n>=1&&n<=199){$('pad').closest('details').open=false;arrive(n,'pad');}return;}else if(typed.length<3)typed+=k;padPaint();};

CKC.live(function(L){L.onState(function(s){if(s&&s.srv)s.seen=Date.now();live=s;});});
setInterval(function(){$('offline').textContent=(window.CKCLive&&window.CKCLive.online)?'':'Offline: reveals show on this screen until the Wi-Fi is back.';},3000);
N.sync();
CKC.statusPill($('pill'));
CKC.bridge.start(10);
padPaint();
if(Z.ZONES[zone])setZone(zone);else pick();
