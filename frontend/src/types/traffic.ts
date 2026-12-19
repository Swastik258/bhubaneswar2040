import {z} from 'zod'
export const kinds=['Hatchback','Sedan','SUV','Motorcycle','Scooter','Auto-rickshaw','City bus','Delivery van','Commercial truck','Bicycle'] as const
export type Kind=typeof kinds[number]
export const sizes:Record<Kind,[number,number]>={Hatchback:[3.65,1.65],Sedan:[4.45,1.76],SUV:[4.5,1.86],Motorcycle:[2,.75],Scooter:[1.8,.72],'Auto-rickshaw':[2.65,1.34],'City bus':[9.2,2.38],'Delivery van':[4.6,1.83],'Commercial truck':[5.2,1.96],Bicycle:[1.8,.58]}
export const densities={'Quiet':20,'Normal':50,'Busy':100,'Rush Hour':150}
export const trafficSchema=z.object({budget:z.union([z.literal(20),z.literal(50),z.literal(100),z.literal(150)]).default(150),enabled:z.boolean().default(false),density:z.enum(['Quiet','Normal','Busy','Rush Hour']).default('Normal'),speed:z.union([z.literal(.5),z.literal(1),z.literal(2),z.literal(5)]).default(1),hidden:z.array(z.enum(kinds)).default([]),gap:z.number().min(1).max(6).default(2)})
export type Traffic=z.infer<typeof trafficSchema>
export const trafficDefaults=()=>trafficSchema.parse({})
export type VehicleInfo={id:string,kind:Kind,speed:number,heading:number,road:string,route:string,braking:boolean}
export type Live={time:number,active:number,moving:number,fps:number,paused:boolean,following:boolean,selected?:VehicleInfo,error?:boolean}
export const idle:Live={time:0,active:0,moving:0,fps:0,paused:false,following:false}
