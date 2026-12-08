// Placeholder frames shown when a tree has no photos (upstream data.js defaultPhotos).
import { random } from './random'

const palettes=[
  ['#162c36','#37666b','#badcd3','#f5d7a1'],
  ['#301b39','#77425a','#d99894','#f1c393'],
  ['#102746','#305b7a','#a4c9d5','#dfdafa'],
  ['#15302f','#406553','#96b7a2','#e9ce93'],
]
export function placeholderPhotos() {
  return palettes.concat(palettes).map(([night,dusk,snow,moon],index)=>{
    const canvas=document.createElement('canvas')
    const size=360
    canvas.width=canvas.height=size
    const c=canvas.getContext('2d')
    const r=random(index+891)
    const bg=c.createLinearGradient(0,0,0,size)
    bg.addColorStop(0,night)
    bg.addColorStop(.76,dusk)
    bg.addColorStop(1,snow)
    c.fillStyle=bg
    c.fillRect(0,0,size,size)
    c.fillStyle=moon
    for(let i=0;i<85;i++){
      c.globalAlpha=.12+r()*.64
      c.fillRect(r()*size,r()*210,.6+r()*1.7,.6+r()*1.7)
    }
    c.globalAlpha=1
    c.beginPath()
    c.arc(81+r()*200,83+r()*61,21+r()*22,0,Math.PI*2)
    c.fill()
    for(let j=0;j<3;j++){
      c.fillStyle=j===2?night:j===1?dusk:snow
      c.globalAlpha=.78+j*.08
      c.beginPath()
      c.moveTo(-40,243+j*24)
      for(let x=-35;x<410;x+=28+r()*43){
        c.lineTo(x,215+j*26-r()*(85-j*20))
        c.lineTo(x+30,245+j*20-r()*31)
      }
      c.lineTo(390,360)
      c.lineTo(0,360)
      c.fill()
    }
    c.globalAlpha=1
    c.strokeStyle=moon
    c.lineWidth=1
    c.strokeRect(15,15,330,330)
    c.fillStyle='#fff2d3'
    c.font='11px Georgia'
    c.textAlign='center'
    c.letterSpacing='3px'
    c.fillText('CHRISTMAS '+String(index+1).padStart(2,'0'),180,322)
    return {id:'default-'+(index+1),name:'冬夜 '+(index+1),url:canvas.toDataURL('image/webp',.84),default:true}
  })
}
