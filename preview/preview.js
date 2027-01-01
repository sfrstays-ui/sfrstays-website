/* SFR Stays redesign preview: shared behaviour */
(function(){
  var hd=document.querySelector('.hd');
  if(hd && !hd.classList.contains('solid-always')){
    var onScroll=function(){hd.classList.toggle('is-solid',window.scrollY>40)};
    onScroll();addEventListener('scroll',onScroll,{passive:true});
  }
  var burger=document.querySelector('.burger'),sheet=document.getElementById('sheet'),close=document.querySelector('.sheet-close');
  function setSheet(open){if(!sheet)return;sheet.classList.toggle('open',open);sheet.setAttribute('aria-hidden',open?'false':'true');burger.setAttribute('aria-expanded',open?'true':'false');document.body.style.overflow=open?'hidden':'';(open?close:burger).focus();}
  if(burger){burger.addEventListener('click',function(){setSheet(true)});close.addEventListener('click',function(){setSheet(false)});
    sheet.addEventListener('click',function(e){if(e.target.closest('a'))setSheet(false)});
    addEventListener('keydown',function(e){if(e.key==='Escape'&&sheet.classList.contains('open'))setSheet(false)});}
  var bar=document.querySelector('.bookbar');
  if(bar && bar.dataset.mode!=='always'){
    var hero=document.querySelector('.hero');
    var upd=function(){var y=hero?hero.offsetHeight*0.6:300;bar.classList.toggle('show',window.scrollY>y)};
    upd();addEventListener('scroll',upd,{passive:true});
  } else if(bar){bar.classList.add('show')}
  var rv=document.querySelectorAll('.reveal');
  if('IntersectionObserver' in window){var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}})},{rootMargin:'0px 0px -8% 0px'});rv.forEach(function(el){io.observe(el)})}
  else rv.forEach(function(el){el.classList.add('in')});
  document.querySelectorAll('[data-year]').forEach(function(el){el.textContent=new Date().getFullYear()});
  /* guide chips highlight */
  var chips=[].slice.call(document.querySelectorAll('.chip'));
  if(chips.length && 'IntersectionObserver' in window){
    var secs=chips.map(function(c){return document.querySelector(c.getAttribute('href'))}).filter(Boolean);
    var so=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){chips.forEach(function(c){c.classList.toggle('on',c.getAttribute('href')==='#'+e.target.id)})}})},{rootMargin:'-30% 0px -60% 0px'});
    secs.forEach(function(s){so.observe(s)});
  }
})();
