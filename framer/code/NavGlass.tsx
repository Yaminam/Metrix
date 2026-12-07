import * as React from "react"
import { addPropertyControls, ControlType } from "framer"

const grain = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='128' height='128' viewBox='0 0 128 128'%3E%3Cfilter id='g'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.82' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Cpath fill='%23888' filter='url(%23g)' d='M0 0h128v128H0z'/%3E%3C/svg%3E\")"
const glass = `
.mx-nav-glass {position:relative;isolation:isolate;overflow:hidden;pointer-events:none;width:100%;height:100%;background:
 radial-gradient(ellipse 36% 145% at 6% 95%,rgba(238,178,135,.29),transparent 74%),
 radial-gradient(ellipse 28% 125% at 89% 12%,rgba(157,175,202,.29),transparent 85%),
 linear-gradient(173deg,#ffffff94 0%,#ffffff28 42%,#e7e9ec26 54%,#ffffff61 100%)}
.mx-nav-glass::before,.mx-nav-glass::after{content:"";position:absolute;inset:0;pointer-events:none;border-radius:inherit}
.mx-nav-glass::before{background-image:var(--mx-nav-grain);opacity:.092;mix-blend-mode:multiply}
.mx-nav-glass::after{padding:1.5px;background:linear-gradient(164deg,#fff 2%,#ffe2c6 16%,#fff9 33%,#a4afbd87 51%,#fff 65%,#e7c5aa 83%,#fff 98%);-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);mask-composite:exclude}
@media(prefers-reduced-transparency:reduce){.mx-nav-glass{background:#f7f6f3}.mx-nav-glass::before{opacity:0}}
@media(forced-colors:active){.mx-nav-glass{background:Canvas}.mx-nav-glass::before,.mx-nav-glass::after{display:none}}

.mx-nav-sample{position:absolute;inset:0;pointer-events:none;border-radius:inherit;background-color:var(--mx-sampled,transparent);opacity:.12}
.mx-nav-glider{display:none}
@media(min-width:810px){
 .mx-nav-glider{position:absolute;left:0;top:0;display:block;pointer-events:none;box-sizing:border-box;border-radius:999px;opacity:0;
  background:linear-gradient(165deg,#ffffffcf 0%,#fff9 34%,#f8e8d4a8 100%);border:1px solid #a783684d;
  box-shadow:inset 0 1px 1px #fff, inset 0 -1px 1px #f4d8c39c,0 2px 4px -2px #4c362b50}
 .mx-nav-glider[data-placed]{opacity:1}
}
@media(min-width:810px) and (prefers-reduced-motion:no-preference){
 .mx-nav-glider[data-glide]{transition:transform 260ms cubic-bezier(.23,1,.32,1),width 220ms cubic-bezier(.23,1,.32,1),height 220ms cubic-bezier(.23,1,.32,1)}
}
@media(prefers-reduced-transparency:reduce){.mx-nav-glider{background:#f3e6d9}}
@media(forced-colors:active){.mx-nav-glider{display:none}}
@media(max-width:809.98px){
nav[data-mx-section] a[data-mx-current]:not([data-mx-current="home"]):not([data-mx-current="trial"]){background-color:#914b2314!important;box-shadow:inset 0 0 0 1px #955c351f}
nav[data-mx-section] a[data-mx-current="trial"]{box-shadow:inset 0 0 0 1.5px #edaa86!important}

 .mx-nav-sample{opacity:.08}
 nav[data-mx-section]:not([data-mx-label=""]) [data-framer-name="Metrix wordmark"]{transform:translateY(-4px);overflow:visible!important}
 nav[data-mx-section]:not([data-mx-label=""]) [data-framer-name="Metrix wordmark"]::after{content:var(--mx-mobile-label);position:absolute;left:0;bottom:-10px;color:#654737;white-space:nowrap;font:600 9px/1 Inter,Arial,sans-serif;letter-spacing:.01em}
 nav[data-mx-section] a[data-mx-current]:not([data-mx-current="home"]):not([data-mx-current="trial"])::after{display:none}
}
@media(prefers-reduced-motion:no-preference){.mx-nav-sample{transition:background-color .22s ease}}
@media(prefers-reduced-transparency:reduce),(forced-colors:active){.mx-nav-sample{display:none}}
@media(forced-colors:active){nav[data-mx-section] a[data-mx-current]{outline:1px solid Highlight;outline-offset:-2px}}
`
const chapters=[
 {name:"Hero",section:"hero",label:"",destination:"home"},
 {name:"Follow one AI answer",section:"how-it-works",label:"How it works",destination:"how-it-works"},
 {name:"What Metrix measures",section:"product",label:"Product",destination:"product"},
 {name:"Set up brand tracking",section:"brand-setup",label:"Brand setup",destination:"product"},
 {name:"For agencies",section:"agencies",label:"For agencies",destination:"agencies"},
 {name:"FAQ",section:"faq",label:"FAQ",destination:"faq"},
 {name:"Start tracking",section:"start-tracking",label:"Start tracking",destination:"trial"},
 {name:"Footer",section:"site-footer",label:"Start tracking",destination:"trial"}
]
// Both responsive nav instances share the chapters experienced on this page visit.
const arrivalsByPage=new WeakMap<HTMLElement,Set<string>>()
// Order the actual content panels, including the two layouts of the answer walkthrough.
const namedCard=(name:string)=>'[data-framer-name="'+name+'"]'
const sectionCards:Record<string,string[]>={
 hero:[".mqh-cards > :nth-child(1)",".mqh-cards > :nth-child(2)"],
 "how-it-works":['.mx-desk-layout, .mx-reading[data-chapter="0"]',...["1","2","3"].map(i=>'.mx-reading[data-chapter="'+i+'"]'),".mx-next-card"],
 product:["Visibility & ranking","Competitors & gaps","Cited sources"].map(namedCard),
 "brand-setup":["Northwind’s next check","Add your brand","Choose buyer questions","Run and review"].map(namedCard),
 agencies:["Northwind Running","Ridgeline Packs","Repeat for each client"].map(namedCard),
 faq:[".mtx-faq-list details"],
 "start-tracking":[namedCard("Northwind’s trial question")]
}
function useScrollGlass(ref:React.RefObject<HTMLDivElement | null>){
 React.useEffect(()=>{
  const film=ref.current, nav=film?.closest<HTMLElement>("nav")
  if(!film||!nav)return
  let frame=0,previous="",previousTint="",points: {node:HTMLElement;chapter:typeof chapters[number]}[]=[]
  const desktop=matchMedia("(min-width:810px)")
  const glider=film.querySelector<HTMLElement>(".mx-nav-glider")
  const canHover=matchMedia("(min-width:810px) and (any-hover:hover) and (any-pointer:fine)")
  let hovered:HTMLAnchorElement|undefined
  let measurePill=true,placed=false
  function preview(target:EventTarget|null){
   const anchor=target instanceof Element?target.closest<HTMLAnchorElement>("a[href]"):null
   const next=canHover.matches&&anchor&&nav!.contains(anchor)?anchor:undefined
   if(next===hovered)return
   hovered=next;measurePill=true;queue()
  }
  function over(event:PointerEvent){if(event.pointerType==="mouse"||event.pointerType==="pen")preview(event.target)}
  function out(event:PointerEvent){if(event.pointerType==="mouse"||event.pointerType==="pen")preview(event.relatedTarget)}
  function reset(){preview(null)}
  function down(event:PointerEvent){if(event.pointerType==="touch")reset()}
  function placePill(link?:HTMLAnchorElement){
   if(!glider)return
   if(!desktop.matches||!link){
    delete glider.dataset.placed;delete glider.dataset.glide;placed=false
    return
   }
   const target=link.getBoundingClientRect(),surface=film!.getBoundingClientRect()
   if(!target.width||!surface.width)return
   // The logo has no link padding. Leave a narrow glass rim around the dark signup CTA.
   const kind=link.getAttribute("data-framer-name")==="Metrix wordmark"?"home":link.pathname.replace(/\/$/,"")==="/signup"?"trial":"section"
   const padX=kind==="home"?9:kind==="trial"?3:0
   const padY=kind==="home"?5:kind==="trial"?3:0
   if(placed)glider.dataset.glide=""
   glider.style.transform=`translate3d(${target.left-surface.left-padX}px,${target.top-surface.top-padY}px,0)`
   glider.style.width=(target.width+2*padX)+"px"
   glider.style.height=(target.height+2*padY)+"px"
   glider.dataset.placed="";placed=true
  }
  let journey:typeof points[number]|undefined
  let travelFrame=0
  let lastScrollY=window.scrollY
  const page=document.getElementById("main")||document.body
  const seen=arrivalsByPage.get(page)??new Set<string>()
  arrivalsByPage.set(page,seen)
  const titles=new WeakMap<HTMLElement,HTMLElement>()
  function heading(section:HTMLElement){
   const cached=titles.get(section)
   if(cached?.isConnected&&cached.offsetWidth&&cached.offsetHeight)return cached
   const title=Array.from(section.querySelectorAll<HTMLElement>("h1,h2")).find(node=>node.offsetWidth&&node.offsetHeight)
   if(title)titles.set(section,title)
   return title
  }
  const reduced=matchMedia("(prefers-reduced-motion: reduce)")
  function clearance(){
   const bar=nav!.querySelector<HTMLElement>(".mx-mobile-bar")||nav!
   return Math.max(0,bar.getBoundingClientRect().bottom)+14
  }
  let arrival:Animation[]=[]
  const nextCardTime=new Map<string,number>()
  const cardCache=new WeakMap<HTMLElement,{node:HTMLElement;key:string;slot:number}[]>()
  function visibleCards(point:typeof points[number],quiet=false){
   const id=point.chapter.section
   const selectors=sectionCards[id]
   if(!selectors||(!seen.has(id)&&id!=="hero"&&id!=="brand-setup"))return
   const section=point.node.getBoundingClientRect()
   const edge=innerHeight*.92
   const top=clearance()
   if(section.top>=edge||section.bottom<=top)return
   let cards=cardCache.get(point.node)
   if(!cards?.length||cards.some(card=>!card.node.isConnected)){
    cards=selectors.flatMap((selector,slot)=>Array.from(point.node.querySelectorAll<HTMLElement>(selector))
     .filter(node=>node.offsetWidth&&node.offsetHeight)
     .filter((node,_index,all)=>!all.some(parent=>parent!==node&&parent.contains(node)))
     .map((node,index)=>({node,key:id+"/card/"+slot+"/"+index,slot})))
    cardCache.set(point.node,cards)
   }
   const compact=!desktop.matches
   const now=performance.now()
   const stagger=compact?30:55
   for(const {node,key,slot} of cards){
    if(seen.has(key)||(id==="brand-setup"&&slot>0&&!seen.has(id)))continue
    const box=node.getBoundingClientRect()
    if(!box.width||!box.height||box.bottom<=top||box.top>=edge)continue
    seen.add(key)
    if(quiet||reduced.matches||node.contains(document.activeElement))continue
    let start=Math.max(now,nextCardTime.get(id)??0)
    const attribute=id==="product"?"data-measure-stop":id==="brand-setup"?"data-setup-stop":""
    const stop=attribute?point.node.querySelector<SVGPathElement>("["+attribute+'="'+slot+'"]'):null
    if(stop){
     const duration=compact?160:220
     arrival.push(stop.animate([
      {strokeDashoffset:"1",opacity:0},{opacity:compact?.45:.8,offset:.2},
      {strokeDashoffset:"0",opacity:compact?.45:.8,offset:.78},{strokeDashoffset:"0",opacity:0}
     ],{duration,delay:start-now,fill:"backwards",easing:"ease-out"}))
     start+=duration*.8
    }
    nextCardTime.set(id,start+(stop?(compact?125:170):stagger))
    const effect=node.animate([
     {opacity:stop?(compact?.76:.62):(compact?.93:.84),translate:stop?(compact?"0 1px":"0 3px"):(compact?"0 2px":"0 5px")},
     {opacity:1,translate:"0 0px"}
    ],{delay:start-now,duration:compact?160:220,easing:"cubic-bezier(0.23, 1, 0.32, 1)",fill:"backwards"})
    arrival.push(effect)
    if(node.hasAttribute("data-northwind-score"))node.dispatchEvent(new CustomEvent("metrix-score-arrival",{detail:start}))
   }
  }
  let evidenceAt=0
  function showSavedAnswer(point:typeof points[number]){
   if(point.chapter.section!=="how-it-works"||!seen.has("how-it-works")||seen.has("saved-answer/sources"))return
   const panel=point.node.querySelector<HTMLElement>(".mx-saved-answer")
   if(!panel)return
   const compact=!desktop.matches
   const visible=(node:Element)=>{
    const rect=node.getBoundingClientRect()
    return rect.width>0&&rect.bottom>clearance()&&rect.top<innerHeight*.91
   }
   const now=performance.now()
   const mark=panel.querySelector("mark")
   if(!mark)return
   if(!seen.has("saved-answer/mention")){
    if(!visible(mark))return
    seen.add("saved-answer/mention")
    const delay=Math.max(0,evidenceAt-now)
    const guide=point.node.querySelector<SVGPathElement>("[data-answer-guide]")
    const lead=guide?(compact?165:245):0
    if(!reduced.matches){
     if(guide)arrival.push(guide.animate([
      {strokeDashoffset:"1",opacity:0},{opacity:compact?.45:.78,offset:.2},
      {strokeDashoffset:"0",opacity:compact?.45:.78,offset:.78},{strokeDashoffset:"0",opacity:0}
     ],{duration:lead,delay,easing:"ease-out"}))
     arrival.push(mark.animate([{backgroundColor:"transparent"},{backgroundColor:"#fae7dc"}],{
      duration:compact?150:200,delay:delay+lead,fill:"backwards",easing:"ease-out"
     }))
    }
    evidenceAt=now+delay+lead+(compact?150:200)
   }
   for(const field of ["rank","sources"]){
    const key="saved-answer/"+field
    if(seen.has(key))continue
    const node=panel.querySelector("[data-answer-"+field+"]")
    if(!node||!visible(node))break
    seen.add(key)
    const delay=Math.max(0,evidenceAt-now)
    if(!reduced.matches)arrival.push(node.animate([
     {opacity:0,translate:compact?"0 1px":"0 3px"},{opacity:1,translate:"0 0px"}
    ],{duration:compact?150:190,delay,fill:"backwards",easing:"cubic-bezier(.23,1,.32,1)"}))
    evidenceAt=now+delay+(compact?70:100)
   }
  }
  function clearArrival(){
   arrival.forEach(animation=>animation.cancel())
   arrival=[]
  }
  function cueArrival(point:typeof points[number],animate=true){
   const {node:section,chapter}=point
   if(seen.has(chapter.section))return
   const title=heading(section)
   if(!title)return
   seen.add(chapter.section)
   if(!animate||reduced.matches){visibleCards(point,true);return}
   arrival=arrival.filter(effect=>effect.playState==="running"||effect.pending)
   const home=chapter.section==="hero"
   const compact=!desktop.matches
   const timing={easing:"cubic-bezier(0.23, 1, 0.32, 1)"}
   const trace=section.querySelector<SVGPathElement>("[data-arrival-trace]")
   let led=false
   if(trace&&!home){
    const matrix=trace.getScreenCTM(), length=trace.getTotalLength()
    if(matrix&&length>0){
     // Aim for the closest part of the existing curve beside the title's actual text.
     const range=document.createRange()
     range.selectNodeContents(title)
     const bounds=range.getBoundingClientRect()
     let end=0,best=Infinity
     for(let i=1;i<=48;i++){
      const fraction=i/48
      const p=trace.getPointAtLength(length*fraction).matrixTransform(matrix)
      const dx=Math.max(bounds.left-p.x,0,p.x-bounds.right)
      const dy=p.y-(bounds.top+bounds.height*.5)
      const score=dx*dx+3*dy*dy
      if(score<best){end=fraction;best=score}
     }
     const span=Math.min(end,(compact?16:34)/length)
     const start=Math.max(0,end-(compact?64:132)/length)
     const dash=span+" "+(2-span)
     const alpha=compact?.46:.82
     arrival.push(trace.animate([
      {strokeDasharray:dash,strokeDashoffset:String(-start),opacity:0},
      {strokeDasharray:dash,opacity:alpha,offset:.24},
      {strokeDasharray:dash,strokeDashoffset:String(-Math.max(start,end-span)),opacity:alpha,offset:.52},
      {strokeDasharray:dash,strokeDashoffset:String(-Math.max(start,end-span)),opacity:0}
     ],{duration:compact?250:320,easing:"ease-in-out"}))
     led=true
    }
   }
   arrival.push(title.animate([
    {translate:"0 "+(compact?2:6)+"px",opacity:compact?.90:.80},
    {translate:"0 0px",opacity:1}
   ],{...timing,duration:compact?160:250,delay:led?(compact?130:165):0,fill:"backwards"}))
   if(chapter.section==="how-it-works")evidenceAt=performance.now()+(led?(compact?155:200):0)
   nextCardTime.set(chapter.section,performance.now()+(led?(compact?290:415):(compact?160:250)))
  }
  function stopTravel(){
   if(!journey)return
   clearArrival()
   cancelAnimationFrame(travelFrame);travelFrame=0;journey=undefined;measurePill=true;queue()
  }
  function interruptKey(e:KeyboardEvent){
   if(["ArrowUp","ArrowDown","PageUp","PageDown","Home","End"," ","Escape","Tab"].includes(e.key))stopTravel()
  }
  function navigate(e:MouseEvent){
   if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||!(e.target instanceof Element))return
   const link=e.target.closest<HTMLAnchorElement>("a[href]")
   if(!link||!nav!.contains(link)||link.hasAttribute("download")||(link.target&&link.target!=="_self"))return
   const url=new URL(link.href)
   if(url.origin!==location.origin||url.pathname.replace(/\/$/,"")!==location.pathname.replace(/\/$/,"")||(url.search&&url.search!==location.search))return
   const home=link.getAttribute("data-framer-name")==="Metrix wordmark"&&!url.hash
   if(!home&&!url.hash)return
   collect()
   const destination=points.find(p=>p.chapter.section===(home?"hero":url.hash.slice(1)))
   if(!destination)return
   e.preventDefault();e.stopPropagation()
   nav!.dispatchEvent(new Event("metrix-section-chosen"))
   stopTravel();hovered=undefined;journey=destination;measurePill=true
   if(location.hash!==url.hash)history.pushState(history.state,"",location.pathname+location.search+url.hash)
   const start=window.scrollY
   const top=()=>home?0:Math.max(0,Math.min(document.documentElement.scrollHeight-innerHeight,window.scrollY+destination.node.getBoundingClientRect().top-clearance()))
   const distance=Math.abs(top()-start)
   const duration=Math.min(640,Math.max(240,200+Math.sqrt(distance)*6))
   let cued=false
   const begin=performance.now()
   function tick(now:number){
    if(journey!==destination)return
    const t=reduced.matches||distance<2?1:Math.max(0,Math.min(1,(now-begin)/duration))
    const ease=t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2
    window.scrollTo({top:start+(top()-start)*ease,behavior:"instant" as ScrollBehavior})
    if(!cued&&t>=.66&&Math.abs(top()-window.scrollY)<innerHeight*.3){
     cued=true
     cueArrival(destination,e.detail>0)
    }
    if(t<1){travelFrame=requestAnimationFrame(tick);return}
    if(e.detail===0){const node=destination.node;if(!node.hasAttribute("tabindex"))node.tabIndex=-1;node.focus({preventScroll:true})}
    journey=undefined;travelFrame=0;measurePill=true;queue()
   }
   queue();tick(begin)
  }
  const modified=new Set<HTMLAnchorElement>()
  function clearLinks(){
   modified.forEach(link=>{delete link.dataset.mxCurrent;if(link.getAttribute("aria-current")==="location")link.removeAttribute("aria-current")})
   modified.clear()
  }
  function collect(){
   points=chapters.flatMap(chapter=>{
    const nodes=document.querySelectorAll<HTMLElement>('[id="'+chapter.section+'"],[data-framer-name="'+chapter.name+'"]')
    const visible=Array.from(nodes).filter(n=>!n.closest("nav")&&n.offsetHeight>0&&n.offsetWidth>0)
    const node=visible.find(n=>n.id===chapter.section)||visible.find(n=>n.matches("section,footer")||n.querySelector("[data-chapter-wire]"))
    return node?[{node,chapter}]:[]
   })
  }
  function sync(){
   frame=0
   const box=nav!.getBoundingClientRect()
   if(box.width===0)return
   if(!points.length)collect()
   if(!points.length)return
   const y=Math.max(0,Math.min(innerHeight-1,box.top+Math.min(30,box.height/2)))
   const below=window.scrollY>0 && window.scrollY+innerHeight>=document.documentElement.scrollHeight-2
   const underBar=below?points[points.length-1]:[...points].reverse().find(p=>p.node.getBoundingClientRect().top<=clearance()+2)||points[0]
   const scrolled=window.scrollY!==lastScrollY
   lastScrollY=window.scrollY
   if(!journey&&scrolled){
    const edge=innerHeight*(desktop.matches ? .78 : .82)
    const topEdge=clearance()
    for(const candidate of points){
     if(seen.has(candidate.chapter.section)||candidate.chapter.section==="hero")continue
     const box=candidate.node.getBoundingClientRect()
     if(box.top>edge||box.bottom<=topEdge)continue
     const title=heading(candidate.node)
     if(!title)continue
     const bounds=title.getBoundingClientRect()
     if(bounds.top<=edge&&bounds.bottom>topEdge)cueArrival(candidate)
    }
   }
   for(const group of journey?[journey]:points){
    if(window.scrollY>0||group.chapter.section==="hero")visibleCards(group)
    showSavedAnswer(group)
   }
   const point=journey||underBar
   const key=point.chapter.section
   if(previous!==key){
    previous=key;measurePill=true;clearLinks()
    nav!.dataset.mxSection=key
    nav!.setAttribute("data-mx-label",point.chapter.label)
    nav!.style.setProperty("--mx-mobile-label",JSON.stringify(point.chapter.label))
    for(const link of nav!.querySelectorAll<HTMLAnchorElement>("a[href]")){
     const href=new URL(link.href,location.href)
     const target=point.chapter.destination
     const local=href.origin===location.origin
     const match=target==="home"?local&&!href.hash&&link.getAttribute("data-framer-name")==="Metrix wordmark":target==="trial"?href.pathname.replace(/\/$/,"")==="/signup":local&&href.hash==="#"+target
     if(match){link.dataset.mxCurrent=target;if(target!=="trial")link.setAttribute("aria-current","location");modified.add(link)}
    }
   }
   if(measurePill){placePill((!journey&&canHover.matches&&hovered?.isConnected?hovered:undefined)??modified.values().next().value);measurePill=false}
   // Sample an opaque surface under the center of the pill. The native blur
   // supplies the continuous artwork and gradient colors between flat surfaces.
   const hit=document.elementsFromPoint(Math.min(innerWidth-1,box.left+box.width*.52),y)
   const backdrop=hit.find(n=>!nav!.closest("header")?.contains(n)&&underBar.node.contains(n)&&!n.closest("svg")&&/^rgb\(/.test(getComputedStyle(n).backgroundColor))
   const tone=getComputedStyle(backdrop||underBar.node).backgroundColor
   if(previousTint!==tone){film!.style.setProperty("--mx-sampled",tone);previousTint=tone}
  }
  function queue(){if(!frame)frame=requestAnimationFrame(sync)}
  function resize(){measurePill=true;for(const p of points)cardCache.delete(p.node);collect();queue()}
  const observer=new ResizeObserver(resize);observer.observe(nav);observer.observe(document.documentElement)
  if(glider)nav.querySelectorAll("a[href]").forEach(a=>observer.observe(a))
  nav.addEventListener("pointerover",over);nav.addEventListener("pointerout",out);nav.addEventListener("pointercancel",reset);nav.addEventListener("pointerdown",down);window.addEventListener("blur",reset);canHover.addEventListener("change",reset)
  nav.addEventListener("click",navigate,true)
  window.addEventListener("wheel",stopTravel,{passive:true});window.addEventListener("touchstart",stopTravel,{passive:true});window.addEventListener("pointerdown",stopTravel,{passive:true});window.addEventListener("keydown",interruptKey);window.addEventListener("popstate",stopTravel)
  reduced.addEventListener("change",clearArrival)
  collect();sync();window.addEventListener("scroll",queue,{passive:true});window.addEventListener("resize",resize);window.addEventListener("pageshow",resize)
  return ()=>{clearArrival();reduced.removeEventListener("change",clearArrival);cancelAnimationFrame(travelFrame);nav.removeEventListener("click",navigate,true);window.removeEventListener("wheel",stopTravel);window.removeEventListener("touchstart",stopTravel);window.removeEventListener("pointerdown",stopTravel);window.removeEventListener("keydown",interruptKey);window.removeEventListener("popstate",stopTravel);nav.removeEventListener("pointerover",over);nav.removeEventListener("pointerout",out);nav.removeEventListener("pointercancel",reset);nav.removeEventListener("pointerdown",down);window.removeEventListener("blur",reset);canHover.removeEventListener("change",reset);observer.disconnect();cancelAnimationFrame(frame);window.removeEventListener("scroll",queue);window.removeEventListener("resize",resize);window.removeEventListener("pageshow",resize);clearLinks();delete nav.dataset.mxSection;delete nav.dataset.mxLabel;nav.style.removeProperty("--mx-mobile-label")}
 },[ref])
}
/** @framerSupportedLayoutWidth any
 * @framerSupportedLayoutHeight any */
export default function NavGlass({style,open=false}:{style?:React.CSSProperties;open?:boolean}){
 const ref=React.useRef<HTMLDivElement>(null)
 useScrollGlass(ref)
 return <div ref={ref} aria-hidden="true" className="mx-nav-glass" style={{...style,borderRadius:open?29:999,pointerEvents:"none","--mx-nav-grain":grain} as React.CSSProperties}><style>{glass}</style><span aria-hidden="true" className="mx-nav-sample"/><span aria-hidden="true" className="mx-nav-glider"/></div>
}

addPropertyControls(NavGlass,{open:{type:ControlType.Boolean,title:"Drawer",defaultValue:false}})
