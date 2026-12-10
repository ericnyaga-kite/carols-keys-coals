var $=CKC.$;
var ICONS=['🔔','🕯️','🎁','🦌','⛄','🌟','🎄','🧦','🍪','👼'];
var PRESETS={
  'Silent Night':['Silent night, holy night','All is calm, all is bright','Round yon virgin mother and child','Holy infant so tender and mild','Sleep in heavenly peace','Sleep in heavenly peace'],
  'Jingle Bells':['Jingle bells, jingle bells','Jingle all the way','Oh what fun it is to ride','In a one-horse open sleigh, hey!','Jingle bells, jingle bells','Jingle all the way'],
  'Deck the Halls':['Deck the halls with boughs of holly','Fa la la la la, la la la la','’Tis the season to be jolly','Fa la la la la, la la la la','Don we now our gay apparel','Fa la la, la la la, la la la'],
  'We Wish You a Merry Christmas':['We wish you a merry Christmas','We wish you a merry Christmas','We wish you a merry Christmas','And a happy New Year','Good tidings we bring','To you and your kin'],
  'Joy to the World':['Joy to the world, the Lord is come','Let earth receive her King','Let every heart prepare him room','And heaven and nature sing','And heaven and nature sing','And heaven, and heaven and nature sing']
};
var S=CKC.load('ckc-quest',null)||{title:'Jingle Bells',lines:PRESETS['Jingle Bells'],found:{}};
function persist(){CKC.save('ckc-quest',S);}
// stars found so far, and their lines in carol order, shown on guests' phones
function pushQuest(){var lines=[];S.lines.forEach(function(l,i){if(S.found[i+1])lines.push(l);});CKC.live(function(L){L.quest({found:lines.length,total:S.lines.length,lines:lines});});}
function slots(){return S.lines.map(function(l,i){return{slot:i+1,label:'Star '+(i+1)+' '+ICONS[i%ICONS.length]};});}

// setup
Object.keys(PRESETS).forEach(function(k){var o=document.createElement('option');o.textContent=k;$('preset').appendChild(o);});
var o=document.createElement('option');o.textContent='My own lines';$('preset').appendChild(o);
$('preset').value=PRESETS[S.title]?S.title:'My own lines';
$('lines').value=S.lines.join('\n');$('title').value=S.title;
$('preset').onchange=function(){if(PRESETS[this.value]){S.title=this.value;S.lines=PRESETS[this.value].slice();$('lines').value=S.lines.join('\n');$('title').value=S.title;S.found={};persist();en.setSlots(slots());render();}};
$('lines').onchange=function(){S.lines=this.value.split('\n').map(function(s){return s.trim();}).filter(Boolean).slice(0,10);S.found={};persist();en.setSlots(slots());render();};
$('title').onchange=function(){S.title=this.value.trim()||'Mystery carol';persist();};
var en=CKC.enrolList($('enrol'),'star',slots(),render);

function render(){
  var h='';
  S.lines.forEach(function(l,i){
    var n=i+1,f=S.found[n];
    h+='<button class="star'+(f?' found':'')+'" data-n="'+n+'" id="star'+n+'"><div class="em">'+ICONS[i%ICONS.length]+'</div>'+
       '<div class="n">Star '+n+'</div><div class="ln">'+(f?'“'+CKC.esc(l)+'”':'? ? ?')+'</div></button>';
  });
  $('stars').innerHTML=h;
}
$('stars').onclick=function(e){var b=e.target.closest('.star');if(b)found(+b.dataset.n);};

function found(n){
  if(!n||n>S.lines.length)return;
  var el=$('star'+n);
  if(S.found[n]){$('msg').textContent='You already found star '+n+'. Keep looking!';CKC.beep(440,120);return;}
  S.found[n]=Date.now();persist();render();pushQuest();
  el=$('star'+n);el.classList.add('pop');
  CKC.cheer();
  var left=S.lines.length-Object.keys(S.found).length;
  $('msg').innerHTML='⭐ Star '+n+' says: <b>“'+CKC.esc(S.lines[n-1])+'”</b>'+(left?' · '+left+' to go!':'');
  if(!left)setTimeout(win,1200);
}
function win(){
  $('wtitle').textContent=S.title;
  $('wlyr').innerHTML=S.lines.map(CKC.esc).join('<br>');
  $('win').classList.remove('hidden');
  [0,700,1400].forEach(function(t){setTimeout(CKC.cheer,t);});
}
function restart(){S.found={};persist();render();pushQuest();$('win').classList.add('hidden');$('msg').textContent='Walk around the garden. When the meter gets hot, a star is close.';}
$('restart').onclick=function(){if(confirmTwice(this))restart();};
$('again').onclick=restart;
function confirmTwice(b){if(b.dataset.armed){delete b.dataset.armed;b.textContent='Start again';return true;}b.dataset.armed=1;b.textContent='Tap again to clear';setTimeout(function(){delete b.dataset.armed;b.textContent='Start again';},3000);return false;}

// close read = found
CKC.onTag(function(t){
  if(t.info&&t.info.kind==='star')found(t.info.slot);
  else if(t.source!=='tap'){$('msg').textContent='That sticker isn’t one of the stars. Grown-ups can set it up below.';}
});

// warmer / colder from any read of a not-yet-found star, near or far
var best=-99,bestAt=0;
CKC.onSignal(function(id,rssi){
  var i=CKC.tagInfo(id);if(!i||i.kind!=='star'||S.found[i.slot])return;
  if(rssi>best||Date.now()-bestAt>1500){best=rssi;bestAt=Date.now();}
});
setInterval(function(){
  if(!CKC.hasBridge&&!/sim=1/.test(location.search)){$('meter').classList.add('hidden');return;}
  var r=(Date.now()-bestAt<2500)?best:-99, txt, pct;
  if(r>=-38){txt='🔥 Red hot!';}else if(r>=-48){txt='♨️ Warm';}else if(r>=-58){txt='🌤️ Getting warmer';}else if(r>-99){txt='🧊 Chilly';}else{txt='❄️ Cold';}
  pct=r<=-70?3:Math.min(100,Math.round((r+70)/40*100));
  $('heat').textContent=txt;$('heatbar').style.width=pct+'%';
},400);

CKC.statusPill($('pill'));
CKC.bridge.start(1);
render();
