import { cn, initials } from "@/lib/utils";

/** Image avatar with initials fallback. Uses <img> because images are served from our media route or https URLs. */
export function Avatar({
  src,
  name,
  color,
  className,
  rounded = "full",
}: {
  src?: string | null;
  name: string;
  color?: string;
  className?: string;
  rounded?: "full" | "lg";
}) {
  const shape = rounded === "full" ? "rounded-full" : "rounded-lg";
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={name} className={cn("size-9 shrink-0 object-cover", shape, className)} loading="lazy" />;
  }
  return (
    <div
      className={cn("grid size-9 shrink-0 place-items-center text-xs font-bold text-white", shape, className)}
      style={{ background: color ?? "linear-gradient(135deg,#334155,#0f172a)" }}
      aria-label={name}
    >
      {initials(name) || "?"}
    </div>
  );
}
