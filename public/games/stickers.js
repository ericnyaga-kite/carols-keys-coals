var $=CKC.$,N=window.CKCNumbers;
var nextN=CKC.load('ckc-numbers-next',1),last=null,justSaved=false; // last = {id, n} saved by the most recent Read
function paint(){
  $('next').value=nextN;
  if(!justSaved){$('what').textContent='Sticker number';$('bignum').textContent=nextN;$('stage').classList.remove('saved');}
  $('read').textContent='Read sticker '+nextN;
  $('redo').hidden=!last;if(last)$('redo').textContent='Read number '+last.n+' again';
  var nums=Object.keys(N.map).map(function(k){return N.map[k];}).sort(function(a,b){return a-b;});
  $('count').textContent=nums.length;
  $('list').textContent=nums.length?ranges(nums):'None yet.';
}
function ranges(a){var out=[],s=a[0],p=a[0];for(var i=1;i<=a.length;i++){if(a[i]===p+1){p=a[i];continue;}out.push(s===p?s:s+'–'+p);s=p=a[i];}return out.join(', ');}
function setNext(n){justSaved=false;nextN=Math.max(1,Math.min(199,n|0));CKC.save('ckc-numbers-next',nextN);last=null;paint();$('last').textContent='Hold sticker number '+nextN+' against the reader after you press.';}
function read(){
  if(CKC.isCapturing())return;
  var n=nextN;justSaved=false;paint();
  $('stage').classList.add('reading');$('read').disabled=true;$('redo').disabled=true;$('read').textContent='Reading… hold it still';
  $('last').textContent='Listening for one sticker…';
  CKC.capture(function(r){
    $('stage').classList.remove('reading');$('read').disabled=false;$('redo').disabled=false;
    $('eLast').textContent=r.rssi!=null?'Last read: strongest '+r.rssi+' dBm'+(r.next!=null?', next '+r.next+' dBm':'')+'.':'';
    if(!r.ok){CKC.beep(330,250);paint();$('last').textContent='⚠️ '+CKC.captureMsg(r)+' Nothing was saved.';return;}
    var had=N.of(r.id);
    if(had&&had!==n){CKC.beep(330,250);paint();$('last').textContent='That one is already number '+had+'. Put it aside and hold sticker '+n+'.';return;}
    N.set(r.id,n);last={id:r.id,n:n};justSaved=true;CKC.beep(1175,120);
    nextN=n+1;CKC.save('ckc-numbers-next',nextN);paint();N.sync();
    $('what').textContent='Saved as number';$('bignum').textContent=n;$('stage').classList.add('saved');
    $('bignum').classList.remove('pop');void $('bignum').offsetWidth;$('bignum').classList.add('pop');
    $('last').textContent='✅ Write '+n+' on it if it is not printed. Then press Read for number '+nextN+'.';
  });
}
$('read').onclick=read;
$('redo').onclick=function(){ // forget the last one and read that number again
  if(!last||CKC.isCapturing())return;
  if(N.map[last.id]===last.n)N.forget(last.id);
  nextN=last.n;CKC.save('ckc-numbers-next',nextN);last=null;paint();read();
};
$('next').onchange=function(){setNext(+this.value);};
$('phones').onclick=function(){setNext(1);};
$('cards').onclick=function(){setNext(101);};
$('sync').onclick=function(){$('syncmsg').textContent='Sharing…';N.sync(function(ok){$('syncmsg').textContent=ok?'Shared. The zone tablets pick it up when they open.':'Could not reach the recital server. Numbers are saved on this tablet; try again on Wi-Fi.';paint();});};
$('wipe').onclick=function(){if(this.dataset.armed){N.map={};N.save();setNext(1);this.textContent='Forget all numbers on this tablet';delete this.dataset.armed;}else{this.dataset.armed=1;this.textContent='Tap again to forget';}};
/* a typed reader or NFC tap outside a Read: say what to do, never number it */
CKC.onTag(function(){ $('last').textContent='Press “Read sticker '+nextN+'” first, then hold it to the reader.'; });
var ec=CKC.enrolCfg();$('ePower').value=ec.power;$('eFloor').value=ec.floor;$('eMargin').value=ec.margin;
['ePower','eFloor','eMargin'].forEach(function(k){$(k).onchange=function(){var key={ePower:'enrolPower',eFloor:'enrolFloor',eMargin:'enrolMargin'}[k];CKC.cfg[key]=+this.value;CKC.saveCfg();};});
CKC.statusPill($('pill'));
CKC.bridge.start(30);
paint();
