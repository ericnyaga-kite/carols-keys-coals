var $=CKC.$;
var COLORS=['#c8283d','#1f8a4c','#2563eb','#d97706'];
var EMOJI=['🔔','🎄','⛄','🦌'];
/* Opening phrases of public-domain carols. note:beats */
var TUNES=[
 {t:'Jingle Bells',bpm:200,n:'E4:1 E4:1 E4:2 E4:1 E4:1 E4:2 E4:1 G4:1 C4:1.5 D4:.5 E4:4'},
 {t:'Silent Night',bpm:150,n:'G4:1.5 A4:.5 G4:1 E4:3 G4:1.5 A4:.5 G4:1 E4:3 D5:2 D5:1 B4:3 C5:2 C5:1 G4:3'},
 {t:'Deck the Halls',bpm:220,n:'G4:1.5 F4:.5 E4:1 D4:1 C4:1 D4:1 E4:1 C4:1 D4:.5 E4:.5 F4:.5 D4:.5 E4:1.5 D4:.5 C4:1 B3:1 C4:2'},
 {t:'We Wish You a Merry Christmas',bpm:200,n:'D4:1 G4:1 G4:.5 A4:.5 G4:.5 F#4:.5 E4:1 E4:1 E4:1 A4:1 A4:.5 B4:.5 A4:.5 G4:.5 F#4:1 D4:1 D4:1 B4:1 B4:.5 C5:.5 B4:.5 A4:.5 G4:1 E4:1 D4:.5 D4:.5 E4:1 A4:1 F#4:1 G4:2'},
 {t:'Joy to the World',bpm:170,n:'C5:2 B4:1.5 A4:.5 G4:3 F4:1 E4:2 D4:2 C4:3'},
 {t:'O Christmas Tree',bpm:170,n:'D4:1 G4:1.5 G4:.5 G4:1.5 A4:1 B4:1.5 B4:.5 B4:1.5 B4:1 A4:1 B4:1 C5:2 F#4:1 A4:1 G4:2'},
 {t:'The First Noel',bpm:180,n:'E4:1 D4:1 C4:1.5 D4:.5 E4:1 F4:1 G4:3 A4:1 B4:1 C5:2 B4:1 A4:2 G4:3'},
 {t:'Hark! The Herald Angels Sing',bpm:170,n:'D4:1 G4:1 G4:1.5 F#4:.5 G4:1 B4:1 B4:1 A4:1 D5:1 D5:1 D5:1.5 C5:.5 B4:1 A4:1 B4:2'},
 {t:'Good King Wenceslas',bpm:180,n:'G4:1 G4:1 G4:1 A4:1 G4:1 G4:1 D4:2 E4:1 D4:1 E4:1 F#4:1 G4:2 G4:2'},
 {t:'O Come, All Ye Faithful',bpm:170,n:'G4:1 G4:2 D4:1 G4:1 A4:2 D4:2 B4:1 A4:1 B4:1 C5:1 B4:2 A4:1'}
];
var S=CKC.load('ckc-tune',null)||{n:4,names:['Bells','Trees','Snowmen','Reindeer'],score:[0,0,0,0],order:null,idx:-1};
if(!S.order)S.order=CKC.shuffle(TUNES.map(function(_,i){return i;}));
function persist(){CKC.save('ckc-tune',S);}

var phase='idle',buzzed=null,out={},openAt=0,liveScore=null;
function score(i){return liveScore?liveScore[i]||0:S.score[i]||0;}
function pushTeams(extra){CKC.live(function(L){L.teams(Object.assign({names:S.names.slice(0,4),n:S.n},extra||{}));});}
CKC.live(function(L){L.onState(function(s){if(s&&s.teams&&s.teams.score){liveScore=s.teams.score;renderTeams();}});});
function slots(){var a=[];for(var i=0;i<S.n;i++)a.push({slot:i+1,label:EMOJI[i]+' '+(S.names[i]||'Team '+(i+1))+' card'});return a;}

function renderTeams(){
  var h='';
  for(var i=0;i<S.n;i++){
    h+='<button class="team bg'+i+(out[i]?' out':'')+(buzzed===i?' buzz':'')+'" data-i="'+i+'">'+
      '<div class="em">'+EMOJI[i]+'</div><div class="nm">'+CKC.esc(S.names[i]||'Team '+(i+1))+'</div><div class="sc">'+score(i)+'</div></button>';
  }
  $('teams').innerHTML=h;
}
$('teams').onclick=function(e){var b=e.target.closest('.team');if(b)buzz(+b.dataset.i);};

function show(ids){['next','play','yes','no','reveal'].forEach(function(id){$(id).classList.toggle('hidden',ids.indexOf(id)<0);});}
function tune(){return TUNES[S.order[S.idx%S.order.length]];}
function setStage(r,b,s){$('round').innerHTML=r;$('big').innerHTML=b;$('small').innerHTML=s;}

function next(){
  S.idx++;persist();out={};buzzed=null;phase='open';openAt=Date.now();
  CKC.bridge.reset();
  setStage('Tune '+(S.idx+1),'👂 Listen…','Pianist plays now. Buzzers are open!');
  $('peek').innerHTML='Host only, if the tablet plays: <b>'+CKC.esc(tune().t)+'</b> <span class="faint">(hidden in 4s)</span>';
  setTimeout(function(){$('peek').innerHTML='';},4000);
  show(['play','reveal']);renderTeams();
  // the same question goes to guests' phones as a 4-way guess
  CKC.live(function(L){L.ask(Object.assign({game:'tune',prompt:'Which carol is it?'},L.options(tune().t,TUNES.map(function(t){return t.t;}))));});
}
function buzz(i){
  if(phase!=='open'||i>=S.n||out[i])return;
  phase='buzzed';buzzed=i;CKC.buzz();
  setStage('Tune '+(S.idx+1),'<span class="c'+i+'">'+EMOJI[i]+' '+CKC.esc(S.names[i]||'Team '+(i+1))+'!</span>',
    $('kidsfirst').checked?'Youngest player answers first: you have 5 seconds, then the whole team can help.':'What’s the tune?');
  show(['yes','no']);renderTeams();
}
function right(){
  S.score[buzzed]=(S.score[buzzed]||0)+1;persist();CKC.cheer();
  var team=buzzed;CKC.live(function(L){L.addPoints(team,1);L.close();});
  phase='done';setStage('Tune '+(S.idx+1),'🎉 '+CKC.esc(tune().t),'Point to '+CKC.esc(S.names[buzzed]||'Team '+(buzzed+1))+'. Everyone sing a line!');
  show(['next']);renderTeams();var el=document.querySelector('.team[data-i="'+buzzed+'"]');if(el)el.classList.add('flash');
}
function wrong(){
  out[buzzed]=1;buzzed=null;CKC.beep(220,250,'sawtooth');
  var left=0;for(var i=0;i<S.n;i++)if(!out[i])left++;
  if(!left){reveal();return;}
  phase='open';CKC.bridge.reset();
  setStage('Tune '+(S.idx+1),'👂 Anyone else?','Buzzers open for the other teams. The pianist can play a bit more.');
  show(['play','reveal']);renderTeams();
}
function reveal(){CKC.live(function(L){L.close();});phase='done';buzzed=null;setStage('Tune '+(S.idx+1),'🎶 '+CKC.esc(tune().t),'Nobody got that one. Let’s all sing it!');show(['next']);renderTeams();}

$('next').onclick=next;$('yes').onclick=right;$('no').onclick=wrong;$('reveal').onclick=reveal;
$('play').onclick=function(){playTune(tune());};

function freq(n){var m=/^([A-G])(#|b)?(\d)$/.exec(n),k={C:0,D:2,E:4,F:5,G:7,A:9,B:11}[m[1]]+(m[2]==='#'?1:m[2]==='b'?-1:0);return 440*Math.pow(2,(k+12*(+m[3]+1)-69)/12);}
function playTune(t){
  var ac=CKC.audio();if(!ac)return;var spb=60/t.bpm,at=ac.currentTime+.1;
  t.n.split(' ').forEach(function(x){var p=x.split(':'),d=+p[1]*spb,o=ac.createOscillator(),g=ac.createGain();
    o.type='triangle';o.frequency.value=freq(p[0]);
    g.gain.setValueAtTime(.0001,at);g.gain.exponentialRampToValueAtTime(.35,at+.02);g.gain.exponentialRampToValueAtTime(.0001,at+d*.95);
    o.connect(g);g.connect(ac.destination);o.start(at);o.stop(at+d);at+=d;});
}

CKC.onTag(function(t){if(t.info&&t.info.kind==='team')buzz(t.info.slot-1);});

// setup
$('nteams').value=S.n;$('names').value=S.names.slice(0,S.n).join('\n');
$('nteams').onchange=function(){S.n=+this.value;persist();pushTeams();en.setSlots(slots());renderTeams();};
$('names').onchange=function(){var a=this.value.split('\n').map(function(s){return s.trim();});for(var i=0;i<4;i++)if(a[i])S.names[i]=a[i];persist();pushTeams();en.setSlots(slots());renderTeams();};
$('reset').onclick=function(){S.score=[0,0,0,0];pushTeams({score:[0,0,0,0]});CKC.live(function(L){L.clear();});S.idx=-1;S.order=CKC.shuffle(TUNES.map(function(_,i){return i;}));persist();phase='idle';out={};buzzed=null;setStage('Get your team cards ready!','🎄 Ready?','Host: press <b>Next tune</b> to begin.');show(['next']);renderTeams();};
$('tunelist').innerHTML=TUNES.map(function(t){return CKC.esc(t.t);}).join(' · ');
var en=CKC.enrolList($('enrol'),'team',slots());

CKC.statusPill($('pill'));
CKC.bridge.start(2);
renderTeams();
