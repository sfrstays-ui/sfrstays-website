/* Preview booking flow: instant price, no extra Continue step. Hands the chosen dates to the live booking page. */
(function(){
  var booked=new Set(), today=new Date(); today.setHours(0,0,0,0);
  var view=new Date(today.getFullYear(), today.getMonth(), 1);
  var cin=null, cout=null, guests=2, dogs=0;
  var $=function(id){return document.getElementById(id)};
  function iso(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
  function parse(s){var p=s.split('-').map(Number);return new Date(p[0],p[1]-1,p[2])}
  function add(s,n){var d=parse(s);d.setDate(d.getDate()+n);return iso(d)}
  function rate(s){ if(s>='2027-12-23'&&s<='2028-01-05') return 355; var d=parse(s).getDay(), wk=(d===5||d===6), m=Number(s.slice(5,7));
    if(m>=1&&m<=3) return wk?297:255; if(m>=4&&m<=6) return wk?325:295; if(m>=7&&m<=8) return wk?345:320; return wk?297:270; }
  function festive(a,b){ for(var d=a; d<b; d=add(d,1)) if(d>='2027-12-23'&&d<='2028-01-05') return true; return false; }
  function nightsBetween(a,b){ return Math.round((parse(b)-parse(a))/864e5); }
  function fmt(s){ return new Intl.DateTimeFormat('en-GB',{weekday:'short',day:'numeric',month:'short'}).format(parse(s)); }
  function money(n){ return '£'+n.toLocaleString('en-GB'); }

  function render(){
    var y=view.getFullYear(), m=view.getMonth();
    $('cal-title').textContent=new Intl.DateTimeFormat('en-GB',{month:'long',year:'numeric'}).format(view);
    var first=new Date(y,m,1), lead=(first.getDay()+6)%7, dim=new Date(y,m+1,0).getDate();
    var html='';
    for(var i=0;i<lead;i++) html+='<span class="day past" aria-hidden="true"></span>';
    for(var d=1; d<=dim; d++){
      var s=iso(new Date(y,m,d)), dt=parse(s), past=dt<today, b=booked.has(s);
      var cls='day'+(b?' booked':'')+(s===iso(today)?' today':'');
      if(cin && cout && s>cin && s<cout) cls+=' in';
      if(s===cin) cls+=' start'; if(s===cout) cls+=' end';
      var dis=past||b;
      // a booked night can still be a departure morning if the nights before are free
      if(b && cin && !cout && s>cin){ var ok=true; for(var n=cin;n<s;n=add(n,1)) if(booked.has(n)) ok=false; if(ok) dis=false; }
      var label=new Intl.DateTimeFormat('en-GB',{weekday:'long',day:'numeric',month:'long'}).format(dt)+(b?', booked':'');
      html+='<button type="button" class="'+cls+'" data-d="'+s+'" aria-label="'+label+'"'+(dis?' disabled':'')+'><span>'+d+'</span>'+(b||past?'':'<small>'+money(rate(s))+'</small>')+'</button>';
    }
    $('days').innerHTML=html;
    var minMonth=new Date(today.getFullYear(), today.getMonth(),1);
    $('prev').disabled = view<=minMonth;
    $('next').disabled = (y>2027) || (y===2027 && m>=11);
  }

  function price(){
    if(!cin||!cout) return null;
    var total=0, n=0; for(var d=cin; d<cout; d=add(d,1)){ total+=rate(d); n++; }
    return {nights:n, stay:total, dogs:dogs*25, total:total+dogs*25};
  }

  function update(){
    $('s-in').textContent=cin?fmt(cin):'Add date';
    $('s-out').textContent=cout?fmt(cout):'Add date';
    var p=price(), lines=$('lines'), go=$('go'), det=$('details');
    var barT=document.querySelector('[data-bar-title]'), barS=document.querySelector('[data-bar-sub]'), barC=document.querySelector('[data-bar-cta]');
    if(!cin){ $('hint').textContent='Select an arrival date, then the morning you leave.'; }
    else if(!cout){ $('hint').textContent='Now choose the morning you leave.'; }
    else { $('hint').textContent=p.nights+(p.nights===1?' night':' nights')+' · '+money(p.total)+' · cleaning included'; }
    if(p){
      lines.hidden=false;
      lines.innerHTML='<div><dt>'+p.nights+' nights</dt><dd>'+money(p.stay)+'</dd></div>'+(dogs?'<div><dt>'+dogs+(dogs>1?' dogs':' dog')+' × £25</dt><dd>'+money(p.dogs)+'</dd></div>':'')+'<div class="total"><dt>Total</dt><dd>'+money(p.total)+'</dd></div>';
      det.hidden=false;
      go.textContent='Continue to secure payment'; go.setAttribute('aria-disabled','false');
      $('st2').classList.add('on');
      barT.textContent=money(p.total)+' · '+p.nights+' nights'; barS.textContent=fmt(cin)+' – '+fmt(cout); barC.textContent='Continue';
    } else {
      lines.hidden=true; det.hidden=true; $('st2').classList.remove('on');
      go.textContent=cin?'Choose your departure':'Choose your dates'; go.setAttribute('aria-disabled','true');
      barT.textContent='From £255 a night'; barS.textContent='Book direct · no booking fees'; barC.textContent='Choose dates';
    }
  }

  $('days').addEventListener('click', function(e){
    var b=e.target.closest('.day'); if(!b||b.disabled) return;
    var s=b.dataset.d;
    if(!cin || cout || s<=cin){ if(booked.has(s)) return; cin=s; cout=null; }
    else {
      var clash=false; for(var n=cin;n<s;n=add(n,1)) if(booked.has(n)) clash=true;
      if(clash){ if(!booked.has(s)){ cin=s; cout=null; } }
      else {
        var nn=nightsBetween(cin,s), min=festive(cin,s)?3:2;
        if(nn<min){ $('hint').textContent=min===3?'Christmas and New Year stays need at least 3 nights.':'Two nights is the minimum.'; return; }
        cout=s;
      }
    }
    render(); update();
    if(cout && window.innerWidth<980){ setTimeout(function(){ document.querySelector('.summary-wrap').scrollIntoView({behavior:'smooth',block:'start'}); },50); }
  });
  $('prev').addEventListener('click', function(){ view=new Date(view.getFullYear(), view.getMonth()-1, 1); render(); });
  $('next').addEventListener('click', function(){ view=new Date(view.getFullYear(), view.getMonth()+1, 1); render(); });
  document.querySelectorAll('[data-g]').forEach(function(b){ b.addEventListener('click', function(){ guests=Math.min(8,Math.max(1,guests+Number(b.dataset.g))); $('guests').textContent=guests; }); });
  document.querySelectorAll('[data-d]').forEach(function(b){ b.addEventListener('click', function(){ dogs=Math.min(2,Math.max(1,dogs+Number(b.dataset.d))); $('dogs').textContent=dogs; update(); }); });
  document.querySelectorAll('[data-pets]').forEach(function(b){ b.addEventListener('click', function(){ var yes=b.dataset.pets==='1'; document.querySelectorAll('[data-pets]').forEach(function(x){x.setAttribute('aria-pressed', (x===b)?'true':'false')}); dogs=yes?Math.max(1,dogs):0; $('dog-row').hidden=!yes; $('dogs').textContent=Math.max(1,dogs); update(); }); });

  function proceed(e){
    if(!cin||!cout){ e.preventDefault(); document.querySelector('.cal').scrollIntoView({behavior:'smooth',block:'start'}); return; }
    var url='../book.html?check_in='+cin+'&check_out='+cout+'&guests='+guests+'#enquiry';
    if(e.currentTarget.id==='go'){
      var msg=$('msg'); msg.hidden=true;
      if(!$('name').value.trim()){ e.preventDefault(); msg.textContent='Please enter your name.'; msg.hidden=false; $('name').focus(); return; }
      if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test($('email').value.trim())){ e.preventDefault(); msg.textContent='Please enter a valid email address.'; msg.hidden=false; $('email').focus(); return; }
      if(!$('agree').checked){ e.preventDefault(); msg.textContent='Please agree to the booking terms to continue.'; msg.hidden=false; $('agree').focus(); return; }
    }
    e.currentTarget.href=url;
  }
  $('go').addEventListener('click', proceed);
  document.querySelector('[data-bar-cta]').addEventListener('click', function(e){ if(!cout){ e.preventDefault(); document.querySelector('.cal').scrollIntoView({behavior:'smooth'}); return; } this.href='../book.html?check_in='+cin+'&check_out='+cout+'&guests='+guests+'#enquiry'; });

  fetch('../availability.json').then(function(r){return r.json()}).then(function(j){ (j.booked||[]).forEach(function(d){booked.add(d)}); render(); }).catch(function(){ render(); });
  render(); update();
})();
