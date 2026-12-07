import { LOGO_MARK_PATH } from "@/components/brand/logo";

/** The Metrix mark at currentColor, sized by the surrounding CSS. */
export function Mark({ className = "mqh-mark" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 169 136" aria-hidden="true">
      <path fill="currentColor" d={LOGO_MARK_PATH} />
    </svg>
  );
}
