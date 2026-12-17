customElements.get("divija-testimonials-carousel")||customElements.define("divija-testimonials-carousel",class extends HTMLElement{
  connectedCallback(){
    this.track=this.querySelector(".divija-testimonials__grid");
    this.slides=Array.from(this.querySelectorAll(".divija-testimonials__cell"));
    if(!this.track||this.slides.length<2) return;
    this.nav=this.querySelector(".divija-testimonials__nav");
    this.buildDots();
    this.observer=new IntersectionObserver(entries=>{
      entries.forEach(entry=>{
        if(entry.isIntersecting){
          this.setActive(this.slides.indexOf(entry.target));
        }
      });
    },{root:this.track,threshold:0.6});
    this.slides.forEach(slide=>this.observer.observe(slide));
    this.syncOverflow();
    this.resizeObserver=new ResizeObserver(()=>this.syncOverflow());
    this.resizeObserver.observe(this.track);
  }
  disconnectedCallback(){
    this.observer?.disconnect();
    this.resizeObserver?.disconnect();
  }
  buildDots(){
    if(!this.nav) return;
    this.nav.innerHTML='';
    this.dots=this.slides.map((slide,index)=>{
      const dot=document.createElement("button");
      dot.type="button";
      dot.className="divija-testimonials__dot"+(index===0?" is-active":"");
      dot.setAttribute("aria-label",`Review ${index+1} of ${this.slides.length}`);
      if(index===0) dot.setAttribute("aria-current","true");
      dot.addEventListener("click",()=>this.goTo(index));
      this.nav.appendChild(dot);
      return dot;
    });
    this.setActive(0);
  }
  setActive(index){
    if(index<0||index===this.active) return;
    this.active=index;
    this.dots?.forEach((dot,i)=>{
      dot.classList.toggle("is-active",i===index);
      if(i===index) dot.setAttribute("aria-current","true");
      else dot.removeAttribute("aria-current");
    });
  }
  goTo(index){
    const slide=this.slides[index];
    if(!slide) return;
    const reduced=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.track.scrollTo({left:slide.offsetLeft-this.track.offsetLeft,behavior:reduced?"auto":"smooth"});
  }
  syncOverflow(){
    const scrollable=this.track.scrollWidth-this.track.clientWidth>4;
    this.toggleAttribute("data-scrollable",scrollable);
    if(scrollable){
      this.track.setAttribute("tabindex","0");
      this.track.setAttribute("role","group");
      this.track.setAttribute("aria-label","Customer reviews");
    }else{
      this.track.removeAttribute("tabindex");
      this.track.removeAttribute("role");
      this.track.removeAttribute("aria-label");
    }
  }
});
