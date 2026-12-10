var $=CKC.$;
var TIERS=[
 {k:'little',em:'🧸',nm:'Little ones',sub:'pictures',how:'Show us with your body and face!'},
 {k:'middle',em:'🎒',nm:'Big kids',sub:'actions',how:'Act out the whole thing.'},
 {k:'grown',em:'🎓',nm:'Grown-ups',sub:'carols & films',how:'Hold up fingers for the number of words.'}
];
var DECK={
 little:[['⛄','Snowman'],['🦌','Reindeer'],['🎅','Father Christmas'],['🔔','Ringing bell'],['🐧','Penguin'],['😴','Sleeping'],['🎁','Opening a present'],['🧦','Hanging a stocking'],['🍪','Eating a biscuit'],['❄️','Being cold'],['🐑','Sheep'],['⭐','Twinkling star'],['👼','Angel'],['🐴','Donkey'],['🎹','Playing the piano'],['🍗','Eating a big dinner']],
 middle:[['⛸️','Ice skating'],['🛷','Sledging down a hill'],['🎄','Decorating the tree'],['📦','Wrapping a present'],['⛄','Building a snowman'],['🔥','Toasting marshmallows on the coals'],['🎶','Singing carols at a door'],['🧤','Snowball fight'],['🍳','Cooking Christmas dinner'],['🎅','Squeezing down a chimney'],['🦌','Pulling a sleigh'],['🥧','Burning your tongue on a mince pie'],['🎺','Playing in a brass band'],['💃','Dancing at a party'],['👑','Three kings on camels'],['📮','Posting a letter to the North Pole']],
 grown:[['🎵','Silent Night'],['🎵','Deck the Halls'],['🎵','Jingle Bells'],['🎵','The Twelve Days of Christmas'],['🎵','Good King Wenceslas'],['🎵','O Come, All Ye Faithful'],['🎵','Away in a Manger'],['🎵','We Three Kings'],['🎵','God Rest Ye Merry, Gentlemen'],['🎵','Hark! The Herald Angels Sing'],['📖','A Christmas Carol'],['📖','The Nutcracker'],['🎵','I Saw Three Ships'],['🎵','The Holly and the Ivy'],['🎵','Joy to the World'],['🎵','O Little Town of Bethlehem']]
};
var S=CKC.load('ckc-charades',null)||{tier:'little',secs:60,used:{little:[],middle:[],grown:[]},guessed:0,goes:0};
function persist(){CKC.save('ckc-charades',S);}
var cur=null,timer=null,left=0;

function screen(id){['pick','secret','act','done'].forEach(function(s){$(s).classList.toggle('hidden',s!==id);});}
function paintTiers(){
  $('tiers').innerHTML=TIERS.map(function(t){return '<button class="tier'+(S.tier===t.k?' sel':'')+'" data-k="'+t.k+'"><div class="em">'+t.em+'</div><div class="nm">'+t.nm+'</div><small>'+t.sub+'</small></button>';}).join('');
  $('tally').textContent=S.goes?('Guessed '+S.guessed+' of '+S.goes+' so far 🎉'):'';
}
$('tiers').onclick=function(e){var b=e.target.closest('.tier');if(!b)return;S.tier=b.dataset.k;persist();paintTiers();CKC.beep(660,80);};

function draw(tier){
  tier=tier||S.tier;
  var list=DECK[tier],used=S.used[tier];
  if(used.length>=list.length){used.length=0;}
  var pool=[];list.forEach(function(_,i){if(used.indexOf(i)<0)pool.push(i);});
  var i=pool[Math.floor(Math.random()*pool.length)];used.push(i);persist();
  cur={tier:tier,i:i,em:list[i][0],word:list[i][1]};
  showSecret();
}
function showSecret(){
  var t=TIERS.filter(function(x){return x.k===cur.tier;})[0];
  $('pic').textContent=cur.em;$('word').textContent=cur.word;$('how').textContent=t.how;
  $('pic').classList.remove('pop');void $('pic').offsetWidth;$('pic').classList.add('pop');
  screen('secret');CKC.beep(784,120);
}
function start(){
  var c=cur;CKC.live(function(L){L.ask(Object.assign({game:'charades',prompt:'What are they acting?'},L.options(c.word,DECK[c.tier].map(function(d){return d[1];}))));});
  left=S.secs;$('clock').textContent=left;$('clock').classList.remove('low');screen('act');
  clearInterval(timer);timer=setInterval(function(){left--;$('clock').textContent=left;
    if(left<=10)$('clock').classList.add('low');if(left<=5&&left>0)CKC.beep(600,90);
    if(left<=0)finish(false,true);},1000);
}
function finish(ok,timeout){
  clearInterval(timer);CKC.live(function(L){L.close();});S.goes++;if(ok)S.guessed++;persist();
  $('dpic').textContent=ok?'🎉':(timeout?'⏰':'👋');$('dword').textContent='It was: '+cur.word+' '+cur.em;
  $('dmsg').textContent=ok?'Brilliant acting! Give them a round of applause.':(timeout?'Time’s up! Great try.':'Passed. Next time!');
  if(ok)CKC.cheer();else CKC.beep(330,300,'triangle');
  screen('done');
}
$('draw').onclick=function(){draw();};
$('swap').onclick=function(){draw(cur.tier);};
$('go').onclick=start;
$('got').onclick=function(){finish(true);};
$('pass').onclick=function(){finish(false);};
$('again').onclick=function(){cur=null;screen('pick');paintTiers();};

CKC.onTag(function(t){
  var onPick=!$('pick').classList.contains('hidden');
  if(!onPick)return; // ignore cards while someone is acting
  if(t.info&&t.info.kind==='deck'){S.tier=TIERS[t.info.slot-1].k;persist();paintTiers();draw(S.tier);return;}
  if(t.info)return; // a sticker set up for another game
  draw(S.tier);
});

$('secs').value=S.secs;$('secs').onchange=function(){S.secs=Math.max(20,+this.value||60);persist();};
$('resetdeck').onclick=function(){S.used={little:[],middle:[],grown:[]};S.guessed=0;S.goes=0;persist();paintTiers();};
CKC.enrolList($('enrol'),'deck',TIERS.map(function(t,i){return{slot:i+1,label:t.em+' '+t.nm+' deck card'};}));

CKC.statusPill($('pill'));
CKC.bridge.start(3);
paintTiers();
