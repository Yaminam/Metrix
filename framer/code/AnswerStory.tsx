import * as React from "react"

const chapters = [
    { step: "Question", title: "Start with a buyer’s question.", copy: "A runner asks for marathon shoe recommendations. Northwind tracks the question to see which brands make the shortlist." },
    { step: "Answer", title: "See who gets recommended.", copy: "Pacer Athletics comes first. Northwind appears second. The saved answer shows exactly how each shoe was described." },
    { step: "Sources", title: "Follow the citations.", copy: "Stride Review and Run Journal are the two pages a runner could follow from this answer." },
    { step: "Visibility", title: "Measure the bigger picture.", copy: "This recommendation counts once. Across 100 tracked answers, Northwind appears in 64." },
]
const question = "What are the best running shoes for marathon training?"
const wideQuery = "(min-width: 900px) and (min-height: 690px) and (prefers-reduced-motion: no-preference)"

/* ChapterProgress is adapted from VengeanceUI's progress.tsx:
https://github.com/Ashutoshx7/VengeanceUI/blob/main/src/components/ui/progress.tsx
MIT License

Copyright (c) 2025-2026 Ashutoshx7

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
// Original Metrix path inspired by the Skiper UI 19 scroll-stroke example by @gurvinder-singh02.
function ChapterProgress({index}:{index:number}) {
    const value = (index+1)/chapters.length*100
    return <div className="mx-chapter-progress" data-slot="progress" role="progressbar" aria-label="Walkthrough progress" aria-valuemin={1} aria-valuemax={chapters.length} aria-valuenow={index+1} aria-valuetext={chapters[index].step}>
        <span data-slot="progress-indicator" style={{transform:"translateX(-"+(100-value)+"%)"}}/>
    </div>
}
const css = `
.mx-trail{max-width:1200px;margin:auto;width:100%;height:clamp(64px,8vw,105px);pointer-events:none;--trail-offset:0}
.mx-story-start{display:grid;grid-template-columns:minmax(0,.84fr) minmax(0,1.16fr);align-items:center;gap:clamp(24px,5vw,72px);padding:16px 0 24px}
.mx-saved-answer{margin:0;padding:18px 20px;background:#f8f8f6;color:#252a2a;border-radius:13px}
.mx-saved-answer blockquote{margin:0;font:500 clamp(16px,1.5vw,20px)/1.45 Inter,Arial,sans-serif;letter-spacing:-.017em}
.mx-saved-answer mark{color:#292b28;background:#fae7dc;border-radius:3px;font-weight:650}
.mx-saved-answer figcaption{display:flex;flex-wrap:wrap;gap:5px 14px;margin-top:12px;font:550 12px/1.45 Inter,Arial,sans-serif;color:#51595c}
.mx-saved-answer [data-answer-rank]{color:#843f27;font-weight:700}
.mx-story .mx-linear{padding-top:0}
@media(max-width:809px){.mx-story-start{grid-template-columns:1fr;gap:17px;padding:8px 0 18px}.mx-saved-answer{padding:14px 16px}.mx-saved-answer figcaption{margin-top:8px}}
.mx-chapter-nav{position:sticky;top:var(--mx-top);z-index:2;background:#171a1ff5;border:1px solid #42474b;border-radius:12px;overflow:hidden;margin:0 0 10px;box-shadow:0 4px 12px #1112}
.mx-chapter-nav nav{display:grid;grid-template-columns:repeat(4,minmax(0,1fr))}
.mx-chapter-nav a{display:grid;place-items:center;min-height:44px;padding:0 2px;color:#c0c5ca;text-decoration:none;font:600 12px/1.25 Inter,Arial,sans-serif}
.mx-chapter-nav a[aria-current=step]{color:#fff0e6;background:#302923}
.mx-chapter-nav a:focus-visible{outline:2px solid #f8a187;outline-offset:-3px;border-radius:6px}
.mx-chapter-progress{height:2px;overflow:hidden;background:#454a50}
.mx-chapter-progress span{display:block;height:100%;width:100%;background:#f49b7c}
.mx-reading[data-chapter]{scroll-margin-top:calc(var(--mx-top) + 58px)}
@media(prefers-reduced-motion:no-preference){.mx-chapter-progress span{transition:transform 200ms cubic-bezier(.23,1,.32,1)}}
@media(max-width:680px){.mx-story{--mx-top:74px}}
.mx-story{--ink:#171a1f;--accent:#f05a36;--mx-top:86px;color:#f8f8f5;background:#171a1f;font-family:Inter,Arial,sans-serif;isolation:isolate}
.mx-story *,.mx-story *::before,.mx-story *::after{box-sizing:border-box}
.mx-story h2,.mx-story h3,.mx-story p{margin:0}
.mx-in{width:min(1080px,calc(100% - 88px));margin:0 auto}
.mx-track{position:relative}
.mx-pinned{display:none}
.mx-smallcap{font:650 11px/1.3 Inter,Arial,sans-serif;letter-spacing:.13em;text-transform:uppercase}
.mx-suptitle{display:flex;align-items:center;gap:10px;color:#f8a187;margin-bottom:11px}
.mx-suptitle::before{content:"";display:block;height:2px;width:23px;background:var(--accent)}
.mx-title,.mx-chapter-title,.mx-reading h3,.mx-question,.mx-score{font-family:Manrope,Inter,Arial,sans-serif}
.mx-title{font-size:clamp(38px,4.7vw,69px);font-weight:800;letter-spacing:-.057em;line-height:1.02;text-wrap:balance}
.mx-chapter-title,.mx-reading h3{font-size:clamp(32px,3.7vw,52px);font-weight:750;letter-spacing:-.055em;line-height:1.05;text-wrap:balance}
.mx-caption{color:#c2c5c9;font-size:clamp(15px,1.35vw,18px);line-height:1.57;max-width:36ch;text-wrap:pretty}
.mx-desk-layout{display:grid;grid-template-columns:minmax(0,.82fr) minmax(0,1.18fr);align-items:center;gap:clamp(38px,6vw,84px)}
.mx-story-copy{max-width:420px}
.mx-story-copy .mx-smallcap,.mx-reading .mx-smallcap{color:#f6a185}
.mx-story-copy h3,.mx-reading h3{margin:13px 0 15px}
.mx-paper{background:#f8f8f6;color:var(--ink);border:1px solid #303235;border-radius:18px;overflow:hidden;box-shadow:0 18px 46px -24px #0009;font-size:14px;min-width:0}
.mx-toolbar{height:47px;display:flex;align-items:center;justify-content:space-between;gap:10px;border-bottom:1px solid #dadcd9;background:#fff;padding:0 clamp(14px,2vw,25px)}
.mx-ws{display:flex;align-items:center;gap:9px;font-weight:710;letter-spacing:-.02em;font-size:14px;min-width:0}
.mx-toolbar small{color:#5e6873;font-size:11px;white-space:nowrap}
.mx-mark{display:inline-block;width:22px;height:18px;color:var(--accent);flex-shrink:0}
.mx-screen{padding:clamp(18px,2.6vw,32px);display:flex;flex-direction:column;justify-content:center;min-height:clamp(238px,31vh,305px);gap:15px;position:relative}
.mx-screen-title{font-size:12px;font-weight:650;color:#59616a;line-height:1.4}
.mx-question{font-size:clamp(22px,2.1vw,33px);line-height:1.13;font-weight:770;letter-spacing:-.045em;max-width:27ch;text-wrap:pretty}
.mx-route{width:100%;height:33px;display:block;overflow:visible;color:#c6cacc}
.mx-route path{fill:none;stroke:currentColor;stroke-width:1.4;vector-effect:non-scaling-stroke}
.mx-route path:last-child{color:#f05a36;stroke-width:2;stroke-dasharray:1;stroke-dashoffset:0}
.mx-engines{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-top:-13px}
.mx-engines span{font-size:12px;text-align:center;padding:8px 2px;background:white;border:1px solid #dadeda;border-radius:7px;font-weight:610}
.mx-answer-rows,.mx-sources{display:grid;gap:7px}
.mx-answer-row,.mx-doc{display:flex;align-items:center;gap:11px;background:white;border:1px solid #d9ddda;border-radius:9px;padding:10px 12px;min-height:49px}
.mx-answer-row small{display:block;color:#56606a;font-size:12px;line-height:1.5}
.mx-answer-row strong,.mx-doc strong{font-size:14px;line-height:1.4}
.mx-answer-row.is-northwind{background:#fff0e8;border-color:#ecaa91;position:relative;overflow:hidden}
.mx-rank{font-family:Manrope,Inter,sans-serif;font-size:17px;font-weight:750;color:#5c6570;min-width:25px}
.is-northwind .mx-rank{color:#994323}
.mx-quote{font-size:19px;line-height:1.35;font-weight:660;letter-spacing:-.028em;max-width:35ch}
.mx-ref{color:#994323;font-family:ui-monospace,monospace;font-size:12px;font-weight:650}
.mx-source-icon{width:19px;height:19px;flex-shrink:0;stroke:#64717b;fill:none;stroke-width:1.5}
.mx-source-name{flex:1}
.mx-visibility{display:grid;grid-template-columns:1fr minmax(95px,.65fr);align-items:center;gap:16px}
.mx-score{font-weight:800;font-size:clamp(62px,6.8vw,99px);letter-spacing:-.08em;line-height:1}
.mx-score-note{color:#59616a;font-size:13px;line-height:1.45;margin-top:8px!important;max-width:25ch}
.mx-dots{display:grid;grid-template-columns:repeat(10,1fr);width:100%;max-width:159px;gap:3px;justify-self:end}
.mx-dot{aspect-ratio:1;border-radius:2px;background:#d8dbd8}
.mx-dot.is-hit{background:var(--accent)}
.mx-tabs{display:grid;grid-template-columns:repeat(4,1fr);gap:15px;margin-top:28px}
.mx-tabs button{position:relative;appearance:none;background:transparent;border:0;border-top:2px solid #454a50;padding:12px 0 8px;display:flex;gap:9px;align-items:baseline;color:#c3c7cd;text-align:left;font:600 14px/1.3 Inter,Arial,sans-serif;cursor:pointer}
.mx-tabs button span{color:#959da5;font:500 12px/1.3 ui-monospace,monospace}
.mx-tabs button[aria-pressed=true]{border-color:#724437;color:#fff}
.mx-tabs button[aria-pressed=true]::after{content:"";position:absolute;top:-2px;left:0;width:100%;height:2px;background:var(--accent);transform-origin:left;transform:scaleX(calc(.08 + .92 * var(--mx-progress,0)))}
.mx-tabs button[aria-pressed=true] span{color:#ff9e80}
.mx-tabs button:hover{color:#fff;border-color:#d88468}
.mx-tabs button:focus-visible{outline:2px solid #ffae94;outline-offset:4px;border-radius:3px}
.mx-linear{padding:clamp(44px,7vw,75px) 0}
.mx-linear header{margin-bottom:30px}
.mx-reading{padding:28px 0;border-top:1px solid #3a3f44;display:grid;grid-template-columns:minmax(0,.83fr) minmax(0,1.17fr);align-items:center;gap:30px}
.mx-reading:last-child{padding-bottom:0}
.mx-reading .mx-caption{font-size:15px}
@media(max-width:680px){
 .mx-in{width:calc(100% - 36px)} .mx-title{font-size:41px} .mx-reading{grid-template-columns:1fr;gap:18px}
 .mx-reading h3{font-size:33px;line-height:1.07;margin:9px 0 11px} .mx-caption{max-width:46ch}
 .mx-screen{min-height:0;padding:17px;gap:13px} .mx-toolbar{height:42px}
 .mx-paper{border-radius:13px} .mx-question{font-size:23px} .mx-quote{font-size:17px}
 .mx-dots{max-width:121px;gap:2px} .mx-linear header{margin-bottom:24px}
}
@media(min-width:900px) and (min-height:690px) and (prefers-reduced-motion:no-preference){
 .mx-track{height:calc(100vh + 1150px)} .mx-linear{display:none}
 .mx-pinned{display:block;position:sticky;top:var(--mx-top);padding:clamp(24px,4.2vh,46px) 0 clamp(20px,3.5vh,36px)}
 .mx-intro{margin-bottom:clamp(23px,3.7vh,38px)}
}

.mx-next-bridge{padding:clamp(22px,4vw,55px) 0 0;background:linear-gradient(to bottom,#171a1f 0%,#171a1f 31%,#313639 48%,#909492 67%,#e0e1df 85%,#f3f4f6 100%)}
.mx-next-card{width:min(950px,calc(100% - 88px));margin:0 auto;padding:clamp(22px,3.3vw,43px);display:grid;grid-template-columns:minmax(0,.85fr) minmax(0,1.15fr);gap:clamp(25px,6vw,78px);align-items:center;border:1px solid #dbddd8;border-radius:18px;background:#faf9f5;color:#222722;box-shadow:0 12px 36px -28px #151b1d70}
.mx-next-card h3{font:500 clamp(29px,3.5vw,48px)/1.07 Georgia,serif;letter-spacing:-.043em;margin:8px 0 0;text-wrap:balance}
.mx-next-card .mx-next-eyebrow{color:#5c6465;font-size:12px;font-weight:650;line-height:1.4}
.mx-next-rail{position:relative;height:10px;border-radius:8px;overflow:hidden;background:#d1d5d2}
.mx-next-rail span{display:block;width:64%;height:100%;background:#e67955;border-radius:8px 0 0 8px;transform-origin:left}
.mx-next-key{display:flex;justify-content:space-between;gap:14px;margin-top:11px;font-size:13px;line-height:1.45;color:#525a59}
.mx-next-key strong{display:block;font:740 26px/1.12 Manrope,Inter,Arial,sans-serif;letter-spacing:-.04em;color:#242927}
.mx-next-key div:last-child{text-align:right}
@media(max-width:680px){.mx-next-card{width:calc(100% - 36px);grid-template-columns:1fr;gap:20px;padding:21px}.mx-next-bridge{padding-top:26px}.mx-next-card h3{font-size:31px}}
@supports(animation-timeline:view()){
 @media(prefers-reduced-motion:no-preference){
  .mx-next-rail span{animation:mx-next-fill 1s linear both;animation-timeline:view();animation-range:entry 0% cover 35%}
  @keyframes mx-next-fill{from{transform:scaleX(.5)}to{transform:scaleX(1)}}
 }
}

@keyframes mx-copy-in{from{opacity:.25;transform:translateY(9px)}to{opacity:1;transform:translateY(0)}}
@keyframes mx-line-draw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
@keyframes mx-card-in{from{transform:translateY(7px);opacity:.35}to{transform:translateY(0);opacity:1}}
@keyframes mx-mention-wipe{from{clip-path:inset(0 100% 0 0);opacity:.7}to{clip-path:inset(0 0 0 0);opacity:1}}
@keyframes mx-dot-in{from{background:#d8dbd8;transform:scale(.78)}to{background:#f05a36;transform:scale(1)}}
@media(prefers-reduced-motion:no-preference){
 .mx-pinned .mx-story-copy{animation:mx-copy-in .4s cubic-bezier(.2,.8,.2,1) both}
 .mx-play .mx-question{animation:mx-card-in .42s ease-out both}
 .mx-play .mx-route path:last-child{animation:mx-line-draw .9s .12s cubic-bezier(.3,.1,.2,1) both}
 .mx-play .is-northwind{animation:mx-mention-wipe .58s cubic-bezier(.2,.65,.2,1) both}
 .mx-play .mx-doc{animation:mx-card-in .46s ease-out both}
 .mx-play .mx-doc:nth-child(2){animation-delay:.12s}
 .mx-play .mx-dot.is-hit{animation:mx-dot-in .28s var(--mx-delay,0ms) ease-out both}
}
`

function Mark() {
    return <svg className="mx-mark" aria-hidden="true" viewBox="0 0 169 136"><path fill="currentColor" d="M0 47 48 0H110V47H70L0 117ZM169 20V88L122 136H56V88H101Z"/></svg>
}
function Diagram({ index }: { index: number }) {
    let picture: React.ReactNode
    switch (index) {
        case 0:
            picture = <><div className="mx-screen-title">Tracked buyer question</div><p className="mx-question">{question}</p><svg className="mx-route" viewBox="0 0 300 33" preserveAspectRatio="none" aria-hidden="true"><path d="M150 0V14H50V32M150 14H250V32"/><path d="M150 0V32" pathLength="1"/></svg><div className="mx-engines"><span>ChatGPT</span><span>Gemini</span><span>Perplexity</span></div></>
            break
        case 1:
            picture = <><div className="mx-screen-title">Brands in this answer</div><div className="mx-answer-rows"><div className="mx-answer-row"><span className="mx-rank">#1</span><div><strong>Pacer Athletics</strong><small>“offers a cushioned ride”</small></div></div><div className="mx-answer-row is-northwind"><span className="mx-rank">#2</span><div><strong>Northwind Running</strong><small>“a strong pick for long training days”</small></div></div></div></>
            break
        case 2:
            picture = <><div className="mx-screen-title">Citations in the same answer</div><p className="mx-quote">Where the answer sends the runner.</p><div className="mx-sources">{["Stride Review","Run Journal"].map((name,i)=><div className="mx-doc" key={name}><svg className="mx-source-icon" aria-hidden="true" viewBox="0 0 20 20"><path d="M4 2.5h8l4 4v11H4zM12 2.5V7h4M7 11h6M7 14h4"/></svg><strong className="mx-source-name">{name}</strong><span className="mx-ref">[{i+1}]</span></div>)}</div></>
            break
        default:
            picture = <><div className="mx-screen-title">Brand visibility across tracked answers</div><div className="mx-visibility"><div><div className="mx-score">64%</div><p className="mx-score-note">64 of 100 answers mention Northwind Running.</p></div><div className="mx-dots" aria-hidden="true">{Array.from({length:100},(_,i)=><i key={i} className={"mx-dot"+(i<64?" is-hit":"")} style={{"--mx-delay":(Math.floor(i/10)*28+i%10*12)+"ms"} as React.CSSProperties}/>)}</div></div></>
    }
    return <div className="mx-paper"><div className="mx-toolbar"><span className="mx-ws"><Mark/>Northwind Running</span><small>Illustrative example</small></div><div className="mx-screen">{picture}</div></div>
}

/** @framerSupportedLayoutWidth any
 * @framerSupportedLayoutHeight auto
 * @framerIntrinsicWidth 1200
 */
export default function AnswerStory({style}:{style?:React.CSSProperties}) {
    const root = React.useRef<HTMLDivElement>(null)
    const track = React.useRef<HTMLDivElement>(null)
    const pinned = React.useRef<HTMLDivElement>(null)
    const linear = React.useRef<HTMLDivElement>(null)
    const chapterNav = React.useRef<HTMLDivElement>(null)
    const chapterId = React.useId()
    const [reading,setReading] = React.useState(0)
    const buttons = React.useRef<(HTMLButtonElement|null)[]>([])
    const [active, setActive] = React.useState(0)
    const [seen, setSeen] = React.useState<number[]>([])
    React.useEffect(()=>{
        const el=track.current, pin=pinned.current
        if(!el||!pin)return
        const mq=window.matchMedia(wideQuery)
        const reduce=window.matchMedia("(prefers-reduced-motion: reduce)")
        let frame=0
        function sync(){
            frame=0
            if(!el||!pin)return
            if(!mq.matches){
                const nav=chapterNav.current,container=linear.current
                if(!nav||!container)return
                const articles=container.querySelectorAll<HTMLElement>(".mx-reading")
                const probe=(parseFloat(getComputedStyle(nav).top)||0)+nav.offsetHeight+24
                let index=0
                for(let i=1;i<articles.length;i++){
                    if(articles[i].getBoundingClientRect().top>probe)break
                    index=i
                }
                setReading(index)
                return
            }
            const start=parseFloat(getComputedStyle(pin).top)||0
            const span=Math.max(1,el.offsetHeight-pin.offsetHeight)
            const fraction=Math.max(0,Math.min(1,(start-el.getBoundingClientRect().top)/span))
            const next=Math.min(chapters.length-1,Math.floor(fraction*chapters.length))
            pin.style.setProperty("--mx-progress",String(Math.min(1,fraction*chapters.length-next)))
            setActive(next)
        }
        function queue(){if(!frame)frame=window.requestAnimationFrame(sync)}
        window.addEventListener("scroll",queue,{passive:true})
        window.addEventListener("resize",queue)
        mq.addEventListener("change",queue)
        reduce.addEventListener("change",queue)
        const resize=typeof ResizeObserver!=="undefined"?new ResizeObserver(queue):null
        resize?.observe(el);resize?.observe(pin)
        const observer=typeof IntersectionObserver!=="undefined"?new IntersectionObserver(entries=>{
            for(const entry of entries)if(entry.isIntersecting){
                const index=Number((entry.target as HTMLElement).dataset.chapter)
                setSeen(prev=>prev.includes(index)?prev:[...prev,index]);observer?.unobserve(entry.target)
            }
        },{threshold:.15}):null
        root.current?.querySelectorAll(".mx-reading").forEach(n=>observer?.observe(n))
        sync()
        return ()=>{window.removeEventListener("scroll",queue);window.removeEventListener("resize",queue);mq.removeEventListener("change",queue);reduce.removeEventListener("change",queue);resize?.disconnect();observer?.disconnect();window.cancelAnimationFrame(frame)}
    },[])
    function jump(index:number){
        const el=track.current,pin=pinned.current
        if(!el||!pin)return
        const offset=parseFloat(getComputedStyle(pin).top)||0
        const span=Math.max(1,el.offsetHeight-pin.offsetHeight)
        const fraction=(index+.18)/chapters.length
        const top=window.scrollY+el.getBoundingClientRect().top-offset+span*fraction
        window.scrollTo({top,behavior:"instant" as ScrollBehavior})
        setActive(index)
    }
    function handleKey(e:React.KeyboardEvent<HTMLButtonElement>,index:number){
        const next=e.key==="Home"?0:e.key==="End"?3:e.key==="ArrowRight"?Math.min(3,index+1):e.key==="ArrowLeft"?Math.max(0,index-1):null
        if(next===null)return
        e.preventDefault();buttons.current[next]?.focus({preventScroll:true});jump(next)
    }
    const heading=<><div className="mx-suptitle mx-smallcap">Inside Northwind’s 64% visibility</div><h2 className="mx-title">Follow one AI answer.</h2></>
    return <div ref={root} className="mx-story" style={{...style,width:"100%",height:"auto",position:"relative"}}>
        <style>{css}</style>
        <div className="mx-trail" aria-hidden="true"/>
        <header className="mx-story-start mx-in">
            <div>{heading}</div>
            <figure className="mx-saved-answer" aria-label="Northwind’s saved AI answer">
                <blockquote>Pacer Athletics offers a cushioned ride. <mark>Northwind Running</mark> is a strong pick for long training days.</blockquote>
                <figcaption><span data-answer-rank="">Position #2</span><span data-answer-sources="">Sources · Stride Review and Run Journal</span></figcaption>
            </figure>
        </header>
        <div ref={track} className="mx-track">
            <div ref={pinned} className="mx-pinned"><div className="mx-in">
                <div className="mx-desk-layout">
                    <div className="mx-story-copy" key={"copy"+active}><div className="mx-smallcap">{chapters[active].step}</div><h3 className="mx-chapter-title">{chapters[active].title}</h3><p className="mx-caption">{chapters[active].copy}</p></div>
                    <div className="mx-play" key={"diagram"+active}><Diagram index={active}/></div>
                </div>
                <div className="mx-tabs" role="group" aria-label="Story chapters">{chapters.map((chapter,index)=><button key={chapter.step} ref={b=>{buttons.current[index]=b}} aria-pressed={active===index} onClick={()=>jump(index)} onKeyDown={e=>handleKey(e,index)}><span>0{index+1}</span>{chapter.step}</button>)}</div>
            </div></div>
            <div ref={linear} className="mx-linear mx-in">
                <div className="mx-chapter-nav" ref={chapterNav}>
                    <nav aria-label="Follow one answer chapters">{chapters.map((c,i)=><a key={c.step} href={"#"+chapterId+"-"+i} aria-current={i===reading?"step":undefined}>{c.step}</a>)}</nav>
                    <ChapterProgress index={reading}/>
                </div>
                {chapters.map((c,i)=><article id={chapterId+"-"+i} tabIndex={-1} className={"mx-reading"+(seen.includes(i)?" mx-play":"")} data-chapter={i} key={c.step}><div><div className="mx-smallcap">{c.step}</div><h3>{c.title}</h3><p className="mx-caption">{c.copy}</p></div><Diagram index={i}/></article>)}</div>
        </div>
        <div className="mx-next-bridge"><div className="mx-next-card">
            <div><p className="mx-next-eyebrow">Northwind Running · Illustrative data</p><h3>What about the other 36 answers?</h3></div>
            <div><div className="mx-next-rail" aria-hidden="true"><span/></div><div className="mx-next-key"><div><strong>64</strong>mention Northwind</div><div><strong>36</strong>leave it out</div></div></div>
        </div></div>
    </div>
}
