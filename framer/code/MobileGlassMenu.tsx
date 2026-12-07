import * as React from "react"
import NavGlass from "./NavGlass.tsx"

const links=[
 ["Product","/#product"],["How it works","/#how-it-works"],["For agencies","/#agencies"],["FAQ","/#faq"],
 ["Pricing","https://haylow.ai/pricing"],["Log in","https://haylow.ai/login"]
]
const css=`
.mx-mobile-shell,.mx-mobile-shell *{box-sizing:border-box}
.mx-mobile-shell{position:relative;width:100%;height:58px;font-family:Inter,Arial,sans-serif;color:#171a1f}
.mx-mobile-nav{position:absolute;top:0;left:0;width:100%;isolation:isolate;overflow:hidden;border:1px solid #65584b40;border-radius:29px;background:#f7f6f2c7;-webkit-backdrop-filter:blur(28px) saturate(1.2);backdrop-filter:blur(28px) saturate(1.2);box-shadow:inset 0 1px 1px #fffe,0 2px 4px -2px #171a1f38,0 12px 28px -15px #23232e55}
.mx-mobile-nav[data-open=true]{background:#f7f6f2ed}
.mx-mobile-bar{position:relative;display:flex;align-items:center;gap:6px;height:56px;padding:5px 6px 5px 15px}
.mx-mobile-nav a{text-decoration:none;color:inherit}
.mx-mobile-logo{display:inline-flex;align-items:center;gap:6px;position:relative;margin-right:auto;font:800 26px/1 Manrope,Inter,Arial,sans-serif;letter-spacing:-.06em}
.mx-mobile-logo svg{width:25px;height:20px}
.mx-mobile-cta,.mx-mobile-toggle{min-height:44px;border-radius:24px;display:inline-flex;align-items:center;justify-content:center}
.mx-mobile-nav a.mx-mobile-cta{padding:0 13px;background:linear-gradient(164deg,#3d4248,#14171b);color:white;font:650 12px/1 Inter,Arial,sans-serif;box-shadow:inset 0 1px 1px #ffffff55}
.mx-mobile-toggle{position:relative;width:44px;border:1px solid #4c525c2b;background:#ffffff78;box-shadow:inset 0 1px 1px #fffe;cursor:pointer;color:#171a1f}
.mx-mobile-toggle span{position:absolute;width:15px;height:1.5px;border-radius:2px;background:currentColor;transform:translateY(-2.7px)}
.mx-mobile-toggle span+span{transform:translateY(2.7px)}
[data-open=true]>.mx-mobile-bar .mx-mobile-toggle span{transform:rotate(45deg)}
[data-open=true]>.mx-mobile-bar .mx-mobile-toggle span+span{transform:rotate(-45deg)}
.mx-mobile-fold{position:relative;display:grid;grid-template-rows:0fr;visibility:hidden}
[data-open=true]>.mx-mobile-fold{grid-template-rows:1fr;visibility:visible}
.mx-mobile-clip{min-height:0;overflow:hidden}
.mx-mobile-list{max-height:calc(100dvh - 88px);overflow:auto;overscroll-behavior:contain;margin:0 8px 8px;padding:7px 0 1px;border-top:1px solid #37333020}
.mx-mobile-row{position:relative;display:flex;align-items:center;justify-content:space-between;min-height:44px;border-radius:13px;padding:0 15px 0 16px;font:600 15px/1.35 Inter,Arial,sans-serif}
.mx-mobile-row:nth-child(5){margin-top:6px}
.mx-mobile-row:nth-child(n+5){font-size:14px;color:#54575a}
.mx-mobile-row[data-mx-current]::before{content:"";width:3px;height:15px;border-radius:4px;position:absolute;left:5px;background:#a65334}
.mx-mobile-current{display:none;font:550 11px/1.2 Inter,Arial,sans-serif;color:#804129}
.mx-mobile-row[data-mx-current] .mx-mobile-current{display:inline}
.mx-mobile-nav :is(button,a):focus-visible{outline:2px solid #995033;outline-offset:-3px}
@media(prefers-reduced-motion:no-preference){
 .mx-mobile-fold{transition:grid-template-rows 260ms cubic-bezier(.22,.8,.25,1),visibility 0s linear 260ms}
 [data-open=true]>.mx-mobile-fold{transition-delay:0s}
 .mx-mobile-nav{transition:background-color 200ms ease,box-shadow 220ms ease}
 .mx-mobile-toggle span{transition:transform 180ms cubic-bezier(.23,1,.32,1)}
 .mx-mobile-list{opacity:0;transform:translateY(-4px);transition:opacity 140ms ease,transform 180ms ease}
 [data-open=true] .mx-mobile-list{opacity:1;transform:none}
}
@media(prefers-reduced-transparency:reduce){.mx-mobile-nav{background:#f7f6f3;backdrop-filter:none;-webkit-backdrop-filter:none}}
`
/** @framerSupportedLayoutWidth any
 * @framerSupportedLayoutHeight auto */
export default function MobileGlassMenu({style}:{style?:React.CSSProperties}){
 const [open,setOpen]=React.useState(false)
 const nav=React.useRef<HTMLElement>(null)
 const toggle=React.useRef<HTMLButtonElement>(null)
 const fold=React.useRef<HTMLDivElement>(null)
 const id=React.useId()
 React.useLayoutEffect(()=>{if(fold.current)fold.current.inert=!open},[open])
 React.useEffect(()=>{
  if(!open)return
  const outside=(e:PointerEvent)=>{if(e.target instanceof Node&&!nav.current?.contains(e.target))setOpen(false)}
  const escape=(e:KeyboardEvent)=>{if(e.key==="Escape"){e.preventDefault();setOpen(false);toggle.current?.focus({preventScroll:true})}}
  const close=()=>setOpen(false)
  const desktop=matchMedia("(min-width:810px)")
  const element=nav.current
  element?.addEventListener("metrix-section-chosen",close)
  document.addEventListener("pointerdown",outside);document.addEventListener("keydown",escape);desktop.addEventListener("change",close);window.addEventListener("pagehide",close)
  return ()=>{element?.removeEventListener("metrix-section-chosen",close);document.removeEventListener("pointerdown",outside);document.removeEventListener("keydown",escape);desktop.removeEventListener("change",close);window.removeEventListener("pagehide",close)}
 },[open])
 function choose(e:React.MouseEvent<HTMLElement>){
  if(!(e.target instanceof Element))return
  const a=e.target.closest<HTMLAnchorElement>("a[href]")
  if(!a)return
  setOpen(false)
  if(a.hash&&e.detail===0&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){
   const target=document.getElementById(a.hash.slice(1))
   if(target){if(!target.hasAttribute("tabindex"))target.tabIndex=-1;target.focus({preventScroll:true})}
  }
 }
 return <div className="mx-mobile-shell" style={{...style,height:58}}><style>{css}</style>
 <nav ref={nav} aria-label="Mobile navigation" className="mx-mobile-nav" data-open={open} onClickCapture={choose}
 onBlur={e=>{if(e.relatedTarget instanceof Node&&!e.currentTarget.contains(e.relatedTarget))setOpen(false)}}>
 <NavGlass open={open} style={{position:"absolute",inset:0}}/>
 <div className="mx-mobile-bar"><a className="mx-mobile-logo" data-framer-name="Metrix wordmark" href="/" aria-label="Metrix home"><svg viewBox="0 0 169 136" aria-hidden="true"><path fill="currentColor" d="M0 47 48 0H110V47H70L0 117ZM169 20V88L122 136H56V88H101Z"/></svg>metrix</a>
 <a className="mx-mobile-cta" href="https://haylow.ai/signup">Start tracking</a>
 <button type="button" ref={toggle} className="mx-mobile-toggle" aria-expanded={open} aria-controls={id} aria-label={open?"Close navigation menu":"Open navigation menu"} onClick={()=>setOpen(v=>!v)}><span/><span/></button></div>
 <div id={id} ref={fold} className="mx-mobile-fold" aria-hidden={!open}><div className="mx-mobile-clip"><div className="mx-mobile-list">{links.map(([name,href])=><a className="mx-mobile-row" key={name} href={href}>{name}<span aria-hidden="true" className="mx-mobile-current">Current</span></a>)}</div></div></div>
 </nav></div>
}
