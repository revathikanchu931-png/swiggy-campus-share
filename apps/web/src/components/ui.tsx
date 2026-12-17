import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export const cn = (...values: ClassValue[]): string => twMerge(clsx(values));

const buttonVariants = cva("inline-flex items-center justify-center gap-2 rounded-full text-sm font-bold transition focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50", {
  variants: { variant: { primary: "bg-brand-orange-primary text-brand-charcoal shadow-sm hover:bg-brand-orange-dark hover:text-white", secondary: "bg-white text-brand-charcoal ring-1 ring-stone-200 hover:bg-orange-50", quiet: "text-slate-600 hover:bg-stone-100", danger: "bg-rose-600 text-white hover:bg-rose-700" }, size: { sm: "h-9 px-4", md: "h-11 px-5", lg: "h-12 px-6" } },
  defaultVariants: { variant: "primary", size: "md" },
});

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof buttonVariants> & { asChild?: boolean };
export function Button({ className, variant, size, asChild, ...props }: ButtonProps) {
  const Component = asChild ? Slot : "button";
  return <Component className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-3xl border border-stone-100 bg-white p-5 shadow-card dark:border-slate-700 dark:bg-slate-900", className)} {...props} />;
}

export function FieldLabel({ className, ...props }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={cn("mb-1.5 block text-sm font-bold text-slate-700 dark:text-slate-200", className)} {...props} />;
}

export function TextInput({ className, ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn("h-11 w-full rounded-xl border border-stone-200 bg-white px-3 text-sm text-brand-charcoal placeholder:text-slate-400 focus-visible:border-brand-orange dark:border-slate-700 dark:bg-slate-950 dark:text-white", className)} {...props} />;
}

export function Pill({ className, ...props }: React.HTMLAttributes<HTMLSpanElement>) {
  return <span className={cn("inline-flex items-center rounded-full bg-orange-50 px-3 py-1 text-xs font-bold text-orange-800 dark:bg-orange-950 dark:text-orange-200", className)} {...props} />;
}


