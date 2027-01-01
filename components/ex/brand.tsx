import Image from "next/image";
export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <span
      className="inline-flex shrink-0 items-center gap-2"
      aria-label="VAYROX dot online"
    >
      <span className="vx-mark">
        <Image
          src="/vayrox.png"
          alt=""
          width={40}
          height={40}
          loading="eager"
        />
      </span>
      {!compact && (
        <span className="inline-flex items-baseline">
          <strong className="text-2xl font-black tracking-[-.06em]">
            VAYROX
          </strong>
          <small className="ml-1 text-[10px] font-extrabold tracking-normal text-muted-foreground">
            .online
          </small>
        </span>
      )}
    </span>
  );
}
