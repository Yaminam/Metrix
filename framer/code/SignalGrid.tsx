import * as React from "react"
import { addPropertyControls, ControlType } from "framer"

interface Props {
    style?: React.CSSProperties
    accent?: string
    cell?: number
    animated?: boolean
}

/** @framerSupportedLayoutWidth any
 * @framerSupportedLayoutHeight any
 * @framerIntrinsicWidth 1200
 * @framerIntrinsicHeight 720
 */
export default function SignalGrid({ style, accent = "#F05A36", cell = 42, animated = true }: Props) {
    const uid = React.useId().replace(/[^a-zA-Z0-9_-]/g, "")
    const pitch = Math.max(20, Math.min(cell, 80))
    const sides = ["left", "right"] as const
    return <div aria-hidden="true" style={{ ...style, pointerEvents: "none", overflow: "hidden" }}>
        <div style={{ position: "absolute", inset: 0, background: "radial-gradient(ellipse at 50% 82%, rgba(240,90,54,.17), rgba(248,167,128,.07) 32%, transparent 66%)" }} />
        <style>{`
            @keyframes metrix-trace-grid {
                0% { stroke-dashoffset: 15; opacity: 0; }
                12% { opacity: .85; }
                72% { opacity: .8; }
                92%,100% { stroke-dashoffset: -103; opacity: 0; }
            }
            @media (prefers-reduced-motion: reduce) {
                .metrix-grid-trace { animation: none !important; opacity: 0 !important; }
            }
        `}</style>
        {sides.map((side, index) => {
            const pattern = "metrix-grid-" + uid + "-" + side
            const x = (v: number) => v * pitch + .5
            const paths = index === 0 ? [
                `M ${x(0)} ${x(4)} H ${x(2)} V ${x(6)} H ${x(6)}`,
                `M ${x(0)} ${x(13)} H ${x(3)} V ${x(10)} H ${x(6)}`
            ] : [
                `M ${x(0)} ${x(7)} H ${x(3)} V ${x(4)} H ${x(6)}`,
                `M ${x(0)} ${x(15)} H ${x(2)} V ${x(12)} H ${x(7)}`
            ]
            return <svg key={side} width="50%" height="100%" focusable="false" style={{
                position: "absolute", top: 0, [side]: 0,
                transform: index === 1 ? "scaleX(-1)" : undefined,
                maskImage: "linear-gradient(to right, #000 3%, rgba(0,0,0,.82) 32%, rgba(0,0,0,.3) 65%, transparent 100%)",
                WebkitMaskImage: "linear-gradient(to right, #000 3%, rgba(0,0,0,.82) 32%, rgba(0,0,0,.3) 65%, transparent 100%)"
            }}>
                <defs><pattern id={pattern} width={pitch} height={pitch} patternUnits="userSpaceOnUse">
                    <path d={`M ${pitch + .5} .5 H .5 V ${pitch + .5}`} fill="none" stroke="#68717D" strokeOpacity=".16" strokeWidth="1" />
                </pattern></defs>
                <rect width="100%" height="100%" fill={`url(#${pattern})`}/>
                {paths.map((path, i) => <g key={path} fill="none" stroke={accent}>
                    <path d={path} strokeOpacity=".19" strokeWidth="1"/>
                    {animated && <path className="metrix-grid-trace" d={path} pathLength={100} strokeDasharray="11 110" strokeWidth="1.8" strokeLinecap="round"
                        style={{ animation: `metrix-trace-grid ${7 + i * 2}s linear ${-(index * 2.7 + i * 4.5)}s infinite` }} />}
                </g>)}
            </svg>
        })}
        <div style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, #fff, rgba(255,255,255,.40) 10%, transparent 32%, transparent 91%, rgba(255,255,255,.78))" }} />
    </div>
}

addPropertyControls(SignalGrid, {
    accent: { type: ControlType.Color, title: "Signal", defaultValue: "#F05A36" },
    cell: { type: ControlType.Number, title: "Grid size", min: 20, max: 80, step: 1, unit: "px", defaultValue: 42 },
    animated: { type: ControlType.Boolean, title: "Animate", defaultValue: true }
})
