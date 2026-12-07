import * as React from "react"
import { addPropertyControls, ControlType } from "framer"

// The scroll-drawn stroke is inspired by Skiper UI 19 by @gurvinder-singh02.
// Adjacent sections share endpoints. The route is measured in section coordinates.
const stories=["Hero","Answer","Measures","Setup","Agency","FAQ","Trial","Footer"]
interface Props {chapter?:string;style?:React.CSSProperties}
interface Piece {start:number;end:number;d:string;setupStop?:number}
interface Hole {x:number;y:number;width:number;height:number;radius:number}
interface Layout {w:number;h:number;anchors:Record<string,number>;holes:Hole[];stickyHoles:Hole[]}
const selectors:Record<string,Record<string,string>>={
 Hero:{preview:".mqh-board",mention:".mqh-answer-copy mark"}, Answer:{mention:".mx-saved-answer mark",excerpt:".mx-saved-answer",summary:".mx-next-card", sources:'.mx-reading[data-chapter="2"]'},
 Measures:{rank:'[data-framer-name="Visibility & ranking"]',sources:'[data-framer-name="Competitors & gaps"]',visibility:'[data-framer-name="Cited sources"]'},
 Setup:{prompt:'[data-framer-name="Northwind’s next check"]',brand:'[data-framer-name="Add your brand"] h3',question:'[data-framer-name="Choose buyer questions"] h3',run:'[data-framer-name="Run and review"] h3',steps:'[data-framer-name="Three steps"]',actions:'[data-framer-name="Brand and agency setup actions"]'},
 Agency:{report:'[data-framer-name="Two example client checks"]'}, FAQ:{questions:".mtx-faq-list"},
 Trial:{prompt:'[data-framer-name="Northwind’s trial question"]'},Footer:{nav:'[data-framer-name="Footer navigation"]'}
}
function route({w,h,anchors}:Layout,chapter:string):Piece[]{
 const small=w<700, pieces:Piece[]=[]
 const stops=[.76,.5,.32,.71,.25,.72,.31,.58,.12]
 const index=Math.max(0,stories.indexOf(chapter))
 let x=stops[index]*w, y=0
 // Each cubic ends with a vertical tangent so the next curve joins smoothly.
 function bend(to:number,at:number,depth=.53){
    const endY=Math.min(h,Math.max(y,at)),dy=endY-y
    if(dy<.1)return
    const next=to*w
    pieces.push({start:y,end:endY,d:`M ${x} ${y} C ${x} ${y+dy*depth}, ${next} ${endY-dy*depth}, ${next} ${endY}`})
    x=next;y=endY
 }
 const anchor=(key:string,fallback:number)=>anchors[key]??h*fallback
 switch(chapter){
 case "Hero":{
    const board=anchor("preview",.56)
    bend(small ? .94:.87,board*.54);bend(small ? .14:.32,board-6,.7)
    if(anchors.mention!==undefined&&anchors.previewRight!==undefined){
        bend(Math.min(.99,(anchors.previewRight+6)/w),anchors.mention,.64)
        bend(small ? .91:.83,h-(small?42:58))
    }else bend(small ? .055:.098,h-(small?42:58))
    bend(.5,h,.77);break
 }
 case "Answer":{
    const b=Math.max(64,Math.min(w*.08,105))
    const end=small ? .13:.16
    pieces.push({start:0,end:b,d:`M ${x} 0 C ${w*.50} ${b*.29} ${w*.59} ${b*.36} ${w*.66} ${b*.30} C ${w*.75} ${b*.21} ${w*.82} ${b*.08} ${w*.82} ${b*.34} C ${w*.82} ${b*.60} ${w*.66} ${b*.64} ${w*.65} ${b*.40} C ${w*.64} ${b*.15} ${w*.75} ${b*.18} ${w*.79} ${b*.40} C ${w*.85} ${b*.77} ${w*.72} ${b*.83} ${w*.54} ${b*.67} C ${w*.35} ${b*.52} ${w*end} ${b*.45} ${w*end} ${b}`})
    x=w*end;y=b
    if(anchors.mention!==undefined&&anchors.excerptLeft!==undefined){
        bend(Math.max(.015,(anchors.excerptLeft-4)/w),anchors.mention,.57)
    }
    const summary=anchor("summary",.88)
    bend(small ? .87:.53,summary*.30);bend(small ? .12:.37,summary*.55);bend(small ? .91:.78,summary*.78);bend(.22,summary);bend(.32,h);break
 }
 case "Measures":
    if(["rank","sources","visibility"].every(key=>anchors[key]!==undefined)){
        for(const [i,key] of ["rank","sources","visibility"].entries()){
            const right=Math.max(4,anchors[key+"Left"]-(small?8:11))
            const target=anchors[key]
            if(i===0){bend(right/w,target,.55);continue}
            const bow=Math.max(3,right-(small?8:19)),dy=target-y
            if(dy<=0)continue
            pieces.push({start:y,end:target,d:`M ${x} ${y} C ${x} ${y+dy*.23}, ${bow} ${y+dy*.25}, ${bow} ${y+dy*.5} S ${right} ${target-dy*.22}, ${right} ${target}`})
            x=right;y=target
        }
    }else{bend(.42,h*.34);bend(.26,h*.74)}
    bend(.71,h,.68);break
 case "Setup":{
    const keys=["prompt","brand","question","run"]
    if(keys.every(key=>anchors[key]!==undefined)){
        const across=Math.abs(anchors.brand-anchors.question)<12&&anchors.questionLeft>anchors.brandLeft
        for(const [slot,key] of keys.entries()){
            const toX=across&&slot>0?anchors[key+"Left"]+12:Math.max(4,anchors[key+"Left"]-9)
            const toY=across&&slot>0?anchors.steps-6:(anchors[key]+anchors[key+"End"])/2
            const rise=toY-y
            const path=across&&slot>1
                ?`M ${x} ${y} C ${x+(toX-x)*.32} ${y-8}, ${x+(toX-x)*.68} ${toY-8}, ${toX} ${toY}`
                :`M ${x} ${y} C ${x} ${y+rise*.45}, ${toX} ${toY-rise*.44}, ${toX} ${toY}`
            pieces.push({start:y,end:Math.max(y+1,toY),d:path,setupStop:slot})
            x=toX;y=toY
        }
    }else bend(small ? .1:.91,anchor("steps",.45)-12)
    bend(.40,anchor("actions",.82)+12);bend(.25,h);break
 }
 case "Agency":
    bend(small ? .92:.44,small?anchor("report",.45)-10:h*.29);bend(small ? .17:.54,h*.67);bend(.72,h,.64);break
 case "FAQ":
    if(small){bend(.96,Math.max(20,anchor("questions",.30)-10));bend(.986,anchor("questionsEnd",.83));bend(.31,h,.7)}else{bend(.31,h*.3);bend(.20,h*.68);bend(.31,h,.65)}break
 case "Trial":
    bend(small ? .94:.64,anchor("prompt",.46)-6);bend(small ? .13:.79,h*.74);bend(.58,h,.66);break
 default:{
    bend(small ? .91:.72,h*.28);bend(small ? .24:.46,anchor("nav",.72)-4);bend(.12,h-(small?9:14));break
 }}
 return pieces
}
const shield='h1,h2,h3,h4,p,a,button,input,summary,figure,.mqh-domain-group,.mx-paper,.mx-next-card,.mx-chapter-nav,.mx-tabs,.mx-suptitle,.mx-smallcap,[data-framer-name="Two example client checks"],[data-framer-name="Northwind’s trial question"],[data-framer-name="Closing Metrix mark"]'
/** @framerSupportedLayoutWidth any
 * @framerSupportedLayoutHeight any */
export default function PageWire({chapter="Measures",style}:Props){
 const svg=React.useRef<SVGSVGElement>(null)
 const moving=React.useRef<HTMLElement|null>(null)
 const floating=React.useRef<SVGGElement>(null)
 const maskId="wire-"+chapter+"-"+React.useId().replace(/[^a-zA-Z0-9_-]/g,"")
 const [layout,setLayout]=React.useState<Layout>({w:390,h:800,anchors:{},holes:[],stickyHoles:[]})
 React.useLayoutEffect(()=>{
    const el=svg.current
    if(!el)return
    const section=el.closest("section,footer")||el.parentElement
    if(!section)return
    let frame=0,disposed=false
    function measure(){
        frame=0
        if(!el||!section||disposed)return
        const box=el.getBoundingClientRect()
        if(!box.width||!box.height)return
        const holes:Hole[]=[],stickyHoles:Hole[]=[],anchors:Record<string,number>={}
        for(const [name,sel] of Object.entries(selectors[chapter]||{})){
            const node=section.querySelector(sel)
            const target=chapter==="Setup"&&name==="prompt"?Array.from(node?.querySelectorAll("p")||[]).pop()||node
                :chapter==="Measures"?(node?.querySelector("h3")||node):node
            const b=target?.getBoundingClientRect()
            if(b?.width&&b.height){
                // Measure the resting text position even if a step is in its entrance animation.
                const card=chapter==="Setup"?target?.closest('[data-framer-name="Northwind’s next check"],[data-framer-name="Add your brand"],[data-framer-name="Choose buyer questions"],[data-framer-name="Run and review"]'):null
                const lift=card?parseFloat(getComputedStyle(card).translate.split(" ")[1])||0:0
                anchors[name]=b.top-box.top-lift+(name==="mention"||chapter==="Measures"?b.height/2:0)
                anchors[name+"End"]=b.bottom-box.top-lift
                anchors[name+"Left"]=b.left-box.left
                anchors[name+"Right"]=b.right-box.left
            }
        }
        moving.current=Array.from(section.querySelectorAll<HTMLElement>(".mx-pinned,.mx-chapter-nav")).find(n=>n.offsetWidth>0)||null
        const stickyTop=moving.current?.getBoundingClientRect().top??0
        const covered=new Set<Element>()
        section.querySelectorAll(shield).forEach(node=>{
            for(let parent=node.parentElement;parent&&parent!==section;parent=parent.parentElement){if(covered.has(parent))return}
            const r=node.getBoundingClientRect()
            if(!r.width||!r.height)return
            const sticky=moving.current?.contains(node)
            const text=node.matches("p,h1,h2,h3,h4")&&!node.querySelector("button,a")
            let rects:DOMRect[]=[r]
            if(text){const range=document.createRange();range.selectNodeContents(node);const lines=Array.from(range.getClientRects()).filter(v=>v.width&&v.height);if(lines.length){const left=Math.min(...lines.map(l=>l.left)),right=Math.max(...lines.map(l=>l.right)),top=Math.min(...lines.map(l=>l.top)),bottom=Math.max(...lines.map(l=>l.bottom));rects=[new DOMRect(left,top,right-left,bottom-top)]}}
            else covered.add(node)
            for(const b of rects){const pad=node.matches(".mqh-board")?10:text?5:3;(sticky?stickyHoles:holes).push({x:b.left-box.left-pad,y:b.top-(sticky?stickyTop:box.top)-pad,width:b.width+2*pad,height:b.height+2*pad,radius:text?4:6})}
        })
        setLayout({w:box.width,h:box.height,anchors,holes,stickyHoles})
    }
    function schedule(){if(!disposed&&!frame)frame=requestAnimationFrame(measure)}
    measure()
    const ro=new ResizeObserver(schedule);ro.observe(el);ro.observe(section)
    const mo=new MutationObserver(records=>{if(records.some(rec=>!el.contains(rec.target)))schedule()})
    mo.observe(section,{subtree:true,childList:true,characterData:true})
    section.addEventListener("toggle",schedule,true);window.addEventListener("resize",schedule)
    document.fonts?.ready.then(schedule)
    return ()=>{disposed=true;ro.disconnect();mo.disconnect();cancelAnimationFrame(frame);section.removeEventListener("toggle",schedule,true);window.removeEventListener("resize",schedule)}
 },[chapter])
 const pieces=React.useMemo(()=>route(layout,chapter),[layout,chapter])
 React.useLayoutEffect(()=>{
    const el=svg.current
    if(!el)return
    const media=window.matchMedia("(prefers-reduced-motion: reduce)")
    const strokes=el.querySelectorAll<SVGPathElement>("[data-ink]")
    let frame=0
    function draw(){
        frame=0;if(!el)return
        const top=el.getBoundingClientRect().top
        if(floating.current&&moving.current)floating.current.setAttribute("transform",`translate(0 ${moving.current.getBoundingClientRect().top-top})`)
        const y=Math.max(0,window.scrollY)
        const reveal=Math.min(1,y/56)
        el.style.setProperty("--wire-reveal",String(reveal))
        const remaining=Math.max(0,document.documentElement.scrollHeight-y-window.innerHeight)
        const lead=Math.max(window.innerHeight*.68,window.innerHeight-remaining)-top
        const entry=chapter==="Hero"?Math.min(1,y/Math.max(1,window.innerHeight*.35)):1
        const cut=y===0?-Infinity:media.matches?Infinity:lead*entry
        pieces.forEach((p,i)=>{const offset=1-Math.max(0,Math.min(1,(cut-p.start)/Math.max(1,p.end-p.start)));strokes[i]?.style.setProperty("stroke-dashoffset",String(offset))})
    }
    function queue(){if(!frame)frame=requestAnimationFrame(draw)}
    draw();window.addEventListener("scroll",queue,{passive:true});window.addEventListener("resize",queue);media.addEventListener("change",queue)
    return ()=>{cancelAnimationFrame(frame);window.removeEventListener("scroll",queue);window.removeEventListener("resize",queue);media.removeEventListener("change",queue)}
 },[pieces,chapter])
 const dark=["Answer","Footer","Trial"].includes(chapter), small=layout.w<700
 const holes=(list:Hole[])=>list.map((b,i)=><rect key={i} x={b.x} y={b.y} width={b.width} height={b.height} rx={b.radius} fill="black"/>)
 return <svg ref={svg} className="metrix-page-wire" data-chapter-wire={chapter} aria-hidden="true" focusable="false" viewBox={`0 0 ${layout.w} ${layout.h}`} preserveAspectRatio="none" style={{...style,width:"100%",height:"100%",display:"block",pointerEvents:"none",overflow:"hidden"}}>
    <defs><mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width={layout.w} height={layout.h}><rect width="100%" height="100%" fill="white"/>{holes(layout.holes)}<g ref={floating}>{holes(layout.stickyHoles)}</g></mask></defs>
    <g mask={`url(#${maskId})`} style={{opacity:"var(--wire-reveal, 0)"}}>{pieces.map((p,i)=><g key={i} fill="none" strokeLinecap="round">
        <path d={p.d} stroke={dark?"#c18a72":"#b57757"} opacity={chapter==="Hero"?0:small ? .09:.14} strokeWidth="1" vectorEffect="non-scaling-stroke"/>
        <path data-ink="" d={p.d} pathLength="1" strokeDasharray="1" strokeDashoffset="1" stroke={dark?"#ef9873":"#bc6b45"} opacity={chapter==="Answer"&&i===0 ? .87:small ? .46:.64} strokeWidth={small?1.25:1.8} vectorEffect="non-scaling-stroke"/>
        {p.setupStop!==undefined&&<path data-setup-stop={p.setupStop} d={p.d} pathLength="1" opacity="0" stroke="#ae542d" strokeDasharray="1" strokeWidth={small?1.35:1.8} vectorEffect="non-scaling-stroke"/>}
        {chapter==="Measures"&&layout.anchors.visibility!==undefined&&i<3&&<path data-measure-stop={i} d={p.d} pathLength="1" opacity="0" stroke="#ae542d" strokeDasharray="1" strokeWidth={small?1.4:2} vectorEffect="non-scaling-stroke"/>}
        {chapter==="Answer"&&i===1&&layout.anchors.mention!==undefined&&<path data-answer-guide="" d={p.d} pathLength="1" opacity="0" stroke="#ffc09d" strokeDasharray="1" strokeWidth={small?1.5:2} vectorEffect="non-scaling-stroke"/>}
        {i===0&&chapter!=="Setup"&&<path data-arrival-trace="" d={p.d} pathLength="1" opacity="0" stroke={dark?"#ffd3b8":"#ae542d"} strokeWidth={small?1.65:2.3} vectorEffect="non-scaling-stroke"/>}
    </g>)}</g>
 </svg>
}
addPropertyControls(PageWire,{chapter:{type:ControlType.Enum,title:"Section",options:stories,defaultValue:"Measures"}})
