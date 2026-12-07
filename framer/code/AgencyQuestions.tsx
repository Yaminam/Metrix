import * as React from "react"
import { addPropertyControls, ControlType } from "framer"

interface Item { question: string; answer: string }
interface Props { items?: Item[]; style?: React.CSSProperties }
const rules = `
.mtx-faq-list {width:100%;color:#171A1F;font-family:Inter,Arial,sans-serif}
.mtx-faq-list details {border-top:1px solid #D7DCE0}
.mtx-faq-list details:last-child {border-bottom:1px solid #D7DCE0}
.mtx-faq-list summary {list-style:none;cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:20px;padding:19px 2px;font:700 18px/1.4 Manrope,Inter,Arial,sans-serif}
.mtx-faq-list summary::-webkit-details-marker {display:none}
.mtx-faq-list summary:focus-visible {outline:2px solid #A53D20;outline-offset:2px;border-radius:4px}
.mtx-faq-list p {margin:0;padding:0 30px 20px 2px;color:#46515C;font:400 16px/1.55 Inter,Arial,sans-serif}
.mtx-faq-list i {position:relative;display:block;flex:none;width:14px;height:14px;color:#934329}
.mtx-faq-list i::before,.mtx-faq-list i::after {content:"";position:absolute;inset:6px 0 auto;height:2px;background:currentColor;border-radius:1px}
.mtx-faq-list i::after {transform:rotate(90deg)}
.mtx-faq-list details[open] i::after {transform:rotate(0)}
@media(prefers-reduced-motion:no-preference) {
 .mtx-faq-list i::after {transition:transform 180ms cubic-bezier(.23,1,.32,1)}
 .mtx-faq-list details[open] p {animation:mtx-faq-read 220ms cubic-bezier(.23,1,.32,1)}
 @keyframes mtx-faq-read {from{opacity:.65;transform:translateY(-3px)}to{opacity:1;transform:translateY(0)}}
}
@media(max-width:600px){.mtx-faq-list summary{font-size:16px;padding:16px 2px}.mtx-faq-list p{font-size:15px}}
`
/** @framerSupportedLayoutWidth any
 * @framerSupportedLayoutHeight auto */
export default function AgencyQuestions({items=[],style}:Props) {
 return <div className="mtx-faq-list" style={style}><style>{rules}</style>{items.map((item,index)=><details key={item.question} open={index===0 ? true : undefined}><summary>{item.question}<i aria-hidden="true"/></summary><p>{item.answer}</p></details>)}</div>
}
addPropertyControls(AgencyQuestions,{items:{type:ControlType.Array,title:"Questions",control:{type:ControlType.Object,controls:{question:{type:ControlType.String,title:"Question"},answer:{type:ControlType.String,title:"Answer",displayTextArea:true}}}}})
