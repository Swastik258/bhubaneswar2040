// A decorative city silhouette, separate from the geographic viewport.
function Tower({x,y,w,lit=false}:{x:number,y:number,w:number,lit?:boolean}){
return <g transform={'translate('+x+' '+y+')'}>
<path d={`M0 200V0L${w*.66} -7L${w} 0V200`} fill="url(#tower)" stroke="#aa92ff" strokeWidth=".75"/>
<path d={`M0 200V2L${w*.66} -5V200`} fill="url(#windows)"/>
<path d={`M${w*.66} 200V-7L${w} 0V200`} fill="#211846" opacity=".9"/>
<path d={`M${w*.72} 200V-4 M${w*.86} 180V0 M2 130V0`} stroke={lit?'#c2abff':'#7852c3'} strokeWidth={lit?1.6:1}/>
{lit&&<path d={`M${w/2} -6v-17`} stroke="#dcd3ff"/>}
</g>}
function Temple({x,y,s}:{x:number,y:number,s:number}){
return <g transform={`translate(${x} ${y}) scale(${s})`} stroke="#d49fff" strokeWidth=".9" fill="#261844">
<path d="M-36 138Q-36 24 -12 8H12Q36 24 36 138Z"/>
{Array.from({length:23},(_,i)=>{const w=14+22*(1-Math.exp(-i/6));return <path key={i} d={`M-${w} ${i*5+14}h${2*w}`} stroke="#ac72e1"/>})}
{[-1,-.7,-.42,0,.42,.7,1].map(v=><path key={v} d={`M${v*11} 10 Q${v*36} 24 ${v*35} 131`} fill="none" strokeWidth="2"/>)}
<path d="M-14 8h28l-6-5H-8zM-11 3Q0 -10 11 3Z M0 0V-21l17 4-17 5" fill="#e6c4ff"/>
<path d="M-44 156v-28h88v28M-48 127h96l-8-6h-80zM-26 156v-20h12v20m23 0v-20h13v20"/>
</g>}
export default function Skyline(){
return <svg className="skyline" viewBox="0 0 900 260" aria-hidden="true" preserveAspectRatio="xMaxYMax slice"><defs>
<radialGradient id="sky" cx=".64" cy=".77" r=".7"><stop stopColor="#fc94bd"/><stop offset=".26" stopColor="#9b5ee8"/><stop offset=".62" stopColor="#483396"/><stop offset="1" stopColor="#191932"/></radialGradient>
<linearGradient id="tower" x2="0" y2="1"><stop stopColor="#5a40aa"/><stop offset="1" stopColor="#130f2b"/></linearGradient>
<linearGradient id="sun" x2="0" y2="1"><stop stopColor="#ffe0da"/><stop offset="1" stopColor="#ff9bb7" stopOpacity=".1"/></linearGradient>
<pattern id="windows" width="9" height="13" patternUnits="userSpaceOnUse"><path d="M0 1h8M0 5h7M0 9h8" stroke="#b8a4ff" strokeWidth="1.2" opacity=".45"/><path d="M1 1h3m1 8h3" stroke="#e6ceff"/></pattern>
<pattern id="grid" width="44" height="44" patternUnits="userSpaceOnUse"><path d="M0 44V0H44" fill="none" stroke="#ccb8ff" opacity=".18"/></pattern>
</defs>
<rect width="900" height="260" fill="url(#sky)"/><rect width="900" height="260" fill="url(#grid)"/>
<circle cx="583" cy="144" r="84" fill="url(#sun)"/>
{[101,147,214].map(r=><circle key={r} cx="583" cy="144" r={r} fill="none" stroke="#eee0ff" opacity=".22" strokeDasharray={r===147?'3 5':''}/>)}
{Array.from({length:100},(_,i)=><circle key={i} cx={i*167%900} cy={i*i*17%180} r={i%8===0?1.4:.64} fill="white" opacity=".68"/>)}
{[0,1].map(j=><g key={j} opacity={j?.6:.27}>{Array.from({length:70},(_,i)=><rect key={i} x={i*14} y={125+34*j+Math.sin(23*i+j)*25} width={15+i%5} height="140" fill="#382665"/>)}</g>)}
{[[180,148,59],[248,118,29],[280,136,36],[330,82,44],[370,111,54],[429,151,31],[468,155,43],[656,122,28],[680,90,38],[719,135,44],[765,65,52],[821,101,29],[850,48,55]].map(([x,y,w],i)=><Tower key={x} x={x} y={y} w={w} lit={i%3===0}/>)}
<Temple x={577} y={88} s={.89}/><Temple x={631} y={147} s={.5}/><Temple x={528} y={157} s={.43}/>
<path d="M0 200Q275 186 490 212T900 182V260H0" fill="#14102f"/>
{Array.from({length:97},(_,i)=><g key={i} transform={`translate(${i*10} ${197+Math.sin(i/17)*9+(i*37%13)})`}><path d="M0 4h12v16H0" fill="#211735"/><path d="M0 6h4m2 0h1m1 4h2" stroke="#f7b3a2"/></g>)}
<g fill="none">{Array.from({length:11},(_,i)=><path key={i} d={`M${320+i*25} 277C680 202 807 ${243-i*3} 918 ${157-i*6}`} stroke={['#8958ed','#2e195c','#ffe4da','#ca73ff','#392662'][i%5]} strokeWidth={i%5===4?7:2}/>)}</g></svg>}
