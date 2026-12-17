(function(){"use strict";var ROOT_CLASS="divija-reveal",ATTR="data-divija-reveal",DONE_CLASS="is-revealed",ORDER_PROP="--divija-reveal-order",html=document.documentElement;if(!html.classList.contains(ROOT_CLASS))return;
var observer=new IntersectionObserver(function(entries){for(var i=0;i<entries.length;i++)entries[i].isIntersecting&&(entries[i].target.classList.add(DONE_CLASS),observer.unobserve(entries[i].target))},{rootMargin:"0px 0px -4% 0px"});
function revealAll(){
  var existing=document.querySelectorAll("["+ATTR+"]:not(."+DONE_CLASS+")");
  var vh=window.innerHeight;
  for(var i=0;i<existing.length;i++){
    var el=existing[i];
    var rect=el.getBoundingClientRect();
    if(rect.top<vh){
      el.classList.add(DONE_CLASS);
    }else{
      observer.observe(el);
    }
  }
}
document.readyState==="loading"?document.addEventListener("DOMContentLoaded",revealAll,{once:!0}):revealAll();
window.addEventListener("scroll",revealAll,{passive:!0});
})();
//# sourceMappingURL=/cdn/shop/t/2/assets/divija-reveal.js.map?v=52823766910628037001787423677
