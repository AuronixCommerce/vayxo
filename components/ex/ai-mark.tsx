import Image from "next/image";
import "./ai-mark.css";

export function AiMark({
  className = "size-5",
  hero = false,
}: {
  className?: string;
  hero?: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      className={`vy-ai-mark ${hero ? "vy-ai-hero" : ""} ${className}`}
    >
      <Image
        src="/vayrox-ai.webp"
        width={hero ? 96 : 40}
        height={hero ? 96 : 40}
        alt=""
        unoptimized
        loading="eager"
      />
    </span>
  );
}
