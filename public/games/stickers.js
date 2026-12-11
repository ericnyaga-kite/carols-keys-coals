var $=CKC.$,N=window.CKCNumbers;
var nextN=CKC.load('ckc-numbers-next',1),scanned=[];
function paint(){
  $('next').value=nextN;$('bignum').textContent=nextN;
  var nums=Object.keys(N.map).map(function(k){return N.map[k];}).sort(function(a,b){return a-b;});
  $('count').textContent=nums.length;
  $('list').textContent=nums.length?ranges(nums):'None yet.';
}
function ranges(a){var out=[],s=a[0],p=a[0];for(var i=1;i<=a.length;i++){if(a[i]===p+1){p=a[i];continue;}out.push(s===p?s:s+'–'+p);s=p=a[i];}return out.join(', ');}
function setNext(n){nextN=Math.max(1,Math.min(199,n|0));CKC.save('ckc-numbers-next',nextN);paint();$('last').textContent='Hold sticker number '+nextN+' to the tablet.';}
CKC.onTag(function(t){
  var had=N.of(t.id);
  if(had){$('last').textContent='That one is already number '+had+'.';CKC.beep(330,200);return;}
  N.set(t.id,nextN);scanned.push(t.id);CKC.beep(1175,120);
  $('last').textContent='✅ Number '+nextN+' saved. Next: '+(nextN+1)+'.';
  nextN++;CKC.save('ckc-numbers-next',nextN);paint();N.sync();
  $('bignum').classList.remove('pop');void $('bignum').offsetWidth;$('bignum').classList.add('pop');
});
$('next').onchange=function(){setNext(+this.value);};
$('phones').onclick=function(){setNext(1);};
$('cards').onclick=function(){setNext(101);};
$('undo').onclick=function(){var id=scanned.pop();if(!id)return;var n=N.map[id];delete N.map[id];N.save();setNext(n);};
$('sync').onclick=function(){$('syncmsg').textContent='Sharing…';N.sync(function(ok){$('syncmsg').textContent=ok?'Shared. The zone tablets pick it up when they open.':'Could not reach the recital server. Numbers are saved on this tablet; try again on Wi-Fi.';paint();});};
$('wipe').onclick=function(){if(this.dataset.armed){N.map={};N.save();scanned=[];setNext(1);this.textContent='Forget all numbers on this tablet';delete this.dataset.armed;}else{this.dataset.armed=1;this.textContent='Tap again to forget';}};
CKC.statusPill($('pill'));
CKC.bridge.start(30);
paint();
