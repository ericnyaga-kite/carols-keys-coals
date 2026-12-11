var $=CKC.$;
CKC.statusPill($('pill'));
CKC.bridge.start(1);
$('minRssi').value=CKC.cfg.minRssi;
$('sound').checked=!!CKC.cfg.sound;
$('minRssi').onchange=function(){CKC.cfg.minRssi=+this.value;CKC.saveCfg();};
$('sound').onchange=function(){CKC.cfg.sound=this.checked;CKC.saveCfg();try{JasTapUHF.setBeep(this.checked);}catch(e){}};
$('forget').onclick=function(){CKC.tags={};CKC.saveTags();$('test').textContent='All stickers forgotten.';};
CKC.onFar=function(id,rssi){$('far').textContent='Last too-far read: '+id.slice(-6)+' at '+rssi+' dBm (ignored).';};
CKC.onTag(function(t){
  var i=t.info,what=i?i.label:'not set up for any game yet';
  $('test').innerHTML='✅ <b>'+CKC.esc(t.id.slice(-8))+'</b> via '+t.source+(t.rssi!=null?' · '+t.rssi+' dBm':'')+' · '+CKC.esc(what);
  $('test').classList.remove('flash');void $('test').offsetWidth;$('test').classList.add('flash');
  CKC.beep(988,120);
});
CKC.onActs(function(a){$('allOff').hidden=!!(a.quest||a.tune||a.charades||a.cheer||a.zones);});
