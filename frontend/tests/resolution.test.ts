import { it, expect } from 'vitest'
import { AdaptiveQuality, renderScale } from '@/features/buildings/resolution'

it('preserves physical resolution on laptop screens and bounds large buffers',()=>{
  expect(renderScale(1, 1400, 920, 2)).toBe(1)
  expect(renderScale(.85, 1400, 920, 1.5)).toBe(.85)
  expect(renderScale(1, 3840,2160,2)).toBe(.5)
})

it('detects sustained pressure despite occasional fast frames and idle gaps',()=>{
  const auto=new AdaptiveQuality()
  let changed
  for(let i=0;i<10;i++){
    auto.sample(i*1500,0)
    changed=auto.sample(i*1500+20,i%3===0?14:75)
  }
  expect(changed).toEqual({detail:.65,scale:1})
})

it('cuts distant detail first, ignores idle frames and recovers native resolution first',()=>{
  const auto=new AdaptiveQuality()
  let time=0
  const changes=[]
  for(const [ms,count] of [[2000,50],[50,150],[16,1600]]){
    for(let i=0;i<count;i++){
      const change=auto.sample(time+=ms,ms)
      if(change)changes.push(change)
    }
  }
  expect(changes).toEqual([
    {detail:.65,scale:1},{detail:.65,scale:.92},{detail:.65,scale:.85},
    {detail:.65,scale:.92},{detail:.65,scale:1},{detail:1,scale:1}
  ])
})
