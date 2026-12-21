import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

// Base shadcn/ui habillée aux couleurs de la charte (classes cat-*). Libellés à l'infinitif : « Valider le lien ».
const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 rounded-[3px] border border-transparent text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer " +
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cat-blue disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        primary: "bg-cat-blue text-white hover:bg-cat-duck",
        secondary: "bg-white text-cat-blue border-cat-blue hover:bg-cat-light/40",
        ghost: "bg-transparent text-cat-blue hover:bg-cat-light/40",
        // Rouge d'alerte : ocre rouge de la charte (jamais le vert ou l'orange en petit texte).
        danger: "bg-cat-ochre text-white hover:opacity-90",
      },
      size: { md: "h-9 px-4", sm: "h-8 px-3", lg: "h-11 px-6 text-base" },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(({ className, variant, size, asChild = false, ...props }, ref) => {
  const Comp = asChild ? Slot : "button";
  return <Comp ref={ref} className={cn(buttonVariants({ variant, size }), className)} {...props} />;
});
Button.displayName = "Button";
export { buttonVariants };
