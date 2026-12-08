import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

// Brand buttons (lymardermoesthetic.fr): square, uppercase, wide tracking.
const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center border border-transparent bg-clip-padding text-xs font-medium uppercase tracking-widest whitespace-nowrap transition-colors outline-none select-none focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:ring-offset-1 disabled:pointer-events-none disabled:opacity-40 aria-invalid:border-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "border-black bg-black text-white hover:bg-zinc-800",
        outline: "border-black bg-white text-black hover:bg-black hover:text-white aria-expanded:bg-black aria-expanded:text-white",
        secondary: "border-zinc-200 bg-white text-zinc-700 hover:border-black hover:text-black",
        ghost: "normal-case tracking-normal text-sm text-zinc-600 hover:bg-zinc-50 hover:text-black aria-expanded:bg-zinc-50",
        destructive: "border-red-200 bg-white text-red-700 hover:border-red-700 hover:bg-red-50",
        warm: "border-warm bg-warm text-black hover:border-black",
        link: "h-auto! border-0 px-0! normal-case tracking-normal text-sm text-black underline-offset-4 hover:underline",
      },
      size: {
        default: "h-10 gap-2 px-5",
        xs: "h-7 gap-1 px-2 text-[10px] [&_svg:not([class*='size-'])]:size-3",
        sm: "h-8 gap-1.5 px-3 text-[11px] [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-12 gap-2 px-6",
        icon: "size-10",
        "icon-xs": "size-7 [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-8",
        "icon-lg": "size-12",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
