import type { ComponentProps } from 'react'
import { Slot } from '@radix-ui/react-slot'
import {cva,type VariantProps} from 'class-variance-authority'
import {cn} from '@/utils/cn'
const buttonVariants=cva('inline-flex shrink-0 items-center justify-center gap-2 rounded-lg font-medium transition-colors disabled:pointer-events-none disabled:opacity-50',{
variants:{variant:{default:'primary',outline:'outlined',ghost:'ghost',destructive:'danger',secondary:'secondary'},size:{default:'h-10 px-4',sm:'h-8 px-3 text-xs',icon:'size-9'}},defaultVariants:{variant:'default',size:'default'}})
export function Button({className,variant,size,asChild=false,...props}: ComponentProps<'button'> & VariantProps<typeof buttonVariants> & {asChild?:boolean}){
const Comp=asChild?Slot:'button'
return <Comp data-slot="button" className={cn(buttonVariants({variant,size,className}))} {...props}/>
}
